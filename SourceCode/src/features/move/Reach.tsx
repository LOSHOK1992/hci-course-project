import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, Camera, CameraOff, Leaf, Minus, Plus, ShieldCheck } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy } from '../../domain/selectors'
import { elapsed, timerText } from '../../domain/time'
import type { ReachView, Side } from '../../domain/reach'
import type { PoseCounterPort } from '../../ports'
import { useLaunch } from '../../ui/useLaunch'
import { CampusHeader } from '../../ui/Campus'
import { BeforeFeeling } from '../../ui/Feedback'
import campus from '../../ui/Campus.module.css'
import cards from './Explore.module.css'
import styles from './Reach.module.css'

type Session = { counter: PoseCounterPort; controller: AbortController }
function instruction(view: ReachView, side: Side) {
  const hand = side === 'left' ? '左手' : '右手'
  if (view.lost) return '暂时看不清，请让双肩、双手回到框内'
  switch (view.stage) {
    case 'lower':
      return '双手放到肩下，稍停一下'
    case 'raise':
      return '试抬' + hand + '至肩膀上方，停半秒'
    case 'ready':
      return '校准完成，放下双手后点「准备好了」'
    case 'countdown':
      return '即将开始 · ' + view.remaining
    case 'base':
      return '放下' + hand + '，回到起始位'
    case 'lift':
      return '抬起' + hand + '，触达叶子高度'
    case 'return':
      return '已触达，放回原位才计次'
  }
}

export default function Reach() {
  const { state, send, place, services, reachDraft } = useApp()
  const navigate = useNavigate()
  const launch = useLaunch()
  const now = useNow()
  const activity = currentActivity(state)
  const study = currentStudy(state)
  const [side, setSide] = useState<Side>('right')
  const [before, setBefore] = useState<string>()
  const [view, setView] = useState<ReachView>()
  const [camera, setCamera] = useState(false)
  const [message, setMessage] = useState('')
  const [count, setCount] = useState(() =>
    activity && reachDraft.current?.id === activity.id ? reachDraft.current.count : 0,
  )
  const [review, setReview] = useState(false)
  const [answer, setAnswer] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const session = useRef<Session | null>(null)
  const running = useRef<string | null>(null)
  // The scene can change in the header while calibration is in progress.
  const currentPlace = useRef(place)
  useEffect(() => {
    currentPlace.current = place
  }, [place])
  const stop = useCallback(() => {
    const current = session.current
    session.current = null
    current?.controller.abort()
    current?.counter.stop()
    setView(undefined)
    setCamera(false)
  }, [])
  const pause = useCallback(() => {
    stop()
    if (running.current) {
      send({ type: 'pauseActivity', activityId: running.current })
      running.current = null
    }
  }, [send, stop])
  useEffect(() => {
    window.scrollTo(0, 0)
    function hide() {
      if (!session.current && !running.current) return
      pause()
      setMessage('已暂停并关闭摄像头，返回后可重新开启。')
    }
    const visibility = () => {
      if (document.hidden) hide()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', hide)
      pause()
    }
  }, [pause])

  if (activity && activity.kind !== 'reach') return <Navigate to="/move" replace />
  const active = activity?.status === 'active'
  const seconds = activity ? elapsed(activity.runningSpans, Math.max(now, state.savedAt)) : 0
  const back = study ? '/study/' + study.id : '/today'
  function start(recognizing = true) {
    if (activity) {
      send({ type: 'resumeActivity', activityId: activity.id })
      running.current = activity.id
    } else {
      const id = send({
        type: 'startActivity',
        kind: 'reach',
        plannedSec: null,
        place: currentPlace.current,
        before,
      })
      running.current = 'a-' + id
    }
    if (recognizing) reachDraft.current = { id: running.current, count }
  }
  function enable() {
    if (!video.current || session.current || document.hidden) return
    setMessage('')
    setCamera(true)
    const counter = services.poseCounter(video.current, side)
    const controller = new AbortController()
    session.current = { counter, controller }
    const fail = (denied: boolean) => {
      if (controller.signal.aborted) return
      pause()
      setMessage(
        denied
          ? '未获得摄像头权限，可以仅计时。'
          : '相机或模型不可用。请检查安全连接和设备占用，或改用仅计时。',
      )
    }
    let started = false
    void counter
      .start(
        activity?.id ?? 'preview',
        (event) => {
          if (controller.signal.aborted) return
          if (event.type === 'frame') {
            setView(event.view)
            if (!started && event.view.stage === 'base') {
              started = true
              start()
            }
          } else if (event.type === 'sample' && started && running.current) {
            const total = count + event.count
            reachDraft.current = { id: running.current, count: total }
            setCount(total)
          } else if (
            event.type === 'status' &&
            (event.state === 'denied' || event.state === 'unavailable')
          ) {
            fail(event.state === 'denied')
          }
        },
        controller.signal,
      )
      .catch(() => fail(false))
  }
  function onlyTimer() {
    stop()
    setMessage('')
    if (!activity) launch('other', 3, before, { name: '抬手触达 · 仅计时' })
    else if (!active) start(false)
  }
  function finish() {
    pause()
    setAnswer(
      reachDraft.current?.id === activity?.id && reachDraft.current
        ? String(reachDraft.current.count)
        : '',
    )
    setMessage('')
    setReview(true)
  }
  function exit() {
    reachDraft.current = null
    navigate(back, { replace: true })
  }
  const prompt = view ? instruction(view, side) : '正在准备摄像头和本地模型…'
  const lit = view?.stage === 'return' || !!view?.completed
  const hand = side === 'left' ? '左手' : '右手'
  const hasCount = !!activity && reachDraft.current?.id === activity.id
  return (
    <div className={campus.page}>
      <CampusHeader title="抬手触达" now={now} />
      {!activity && (
        <Link to="/move" className={cards.back}>
          <ArrowLeft size={18} />
          返回运动
        </Link>
      )}
      <div className={styles.layout}>
        <section className={styles.viewer} aria-label="体感取景" data-camera={camera}>
          <div className={styles.viewport}>
            <video ref={video} playsInline muted className={styles.video} aria-label="镜像预览" />
            {camera ? (
              <>
                <div className={styles.guide} />
                {view?.target !== undefined && (
                  <div
                    className={styles.target}
                    data-lit={lit}
                    style={{ top: Math.max(4, Math.min(96, view.target * 100)) + '%' }}
                  >
                    <Leaf size={32} fill="currentColor" />
                  </div>
                )}
                {view?.wrist && (
                  <span
                    className={styles.wrist}
                    style={{ left: view.wrist.x * 100 + '%', top: view.wrist.y * 100 + '%' }}
                  />
                )}
                {view?.stage === 'countdown' && (
                  <b className={styles.countdown}>{view.remaining}</b>
                )}
              </>
            ) : (
              <div className={styles.cover}>
                <div className={styles.badge}>
                  {activity ? <CameraOff size={32} /> : <Leaf size={32} />}
                </div>
                <small>南理工 · 水杉林</small>
                <h2>
                  {review
                    ? '核对本次运动'
                    : activity
                      ? active
                        ? '仅计时中'
                        : '运动已暂停'
                      : '抬手接一片叶子'}
                </h2>
                <p>{activity ? '摄像头已关闭' : '坐姿或站姿均可，留出一臂空间。'}</p>
              </div>
            )}
          </div>
          {camera && (
            <strong className={styles.prompt} role="status">
              {view?.completed ? '已完成 ' + count + ' 次 · ' : ''}
              {prompt}
            </strong>
          )}
          {activity && (
            <div className={styles.stats}>
              <span>
                已计时 <b role="timer">{timerText(seconds)}</b>
              </span>
              <span>
                已完成 <b>{hasCount ? count + ' 次' : '待核对'}</b>
              </span>
            </div>
          )}
        </section>
        <section className={cards.card}>
          {review && activity ? (
            <form
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault()
                const actual = Number(new FormData(e.currentTarget).get('seconds'))
                const total = answer === '' ? null : Number(answer)
                send({
                  type: 'confirmActivity',
                  activityId: activity.id,
                  seconds: actual,
                  count: total,
                  source: 'timer',
                  corrected: actual !== seconds,
                  countSource: hasCount ? 'pose' : 'manual',
                  countCorrected: hasCount && total !== count,
                })
                reachDraft.current = null
                navigate(back, { replace: true, state: { feedbackId: activity.id } })
              }}
            >
              <h2>核对记录</h2>
              <label>
                实际时长（秒）
                <input
                  name="seconds"
                  required
                  type="number"
                  min="0"
                  max="86400"
                  defaultValue={Math.min(86400, seconds)}
                />
              </label>
              <label htmlFor="reach-count">动作次数</label>
              <div className={styles.stepper}>
                <button
                  aria-label="减少一次"
                  type="button"
                  className="secondary"
                  disabled={Number(answer) <= 0}
                  onClick={() => setAnswer(String(Number(answer) - 1))}
                >
                  <Minus />
                </button>
                <input
                  id="reach-count"
                  type="number"
                  min="0"
                  max="999999"
                  required={hasCount}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                />
                <button
                  aria-label="增加一次"
                  type="button"
                  className="secondary"
                  disabled={Number(answer) >= 999999}
                  onClick={() => setAnswer(String(Number(answer) + 1))}
                >
                  <Plus />
                </button>
              </div>
              <p>
                {hasCount
                  ? '相机识别 ' +
                    count +
                    ' 次' +
                    (Number(answer) !== count ? ' · 本人修正' : '，请核对后保存。')
                  : '没有可恢复的识别次数，可手动填写或留空。'}
              </p>
              <button>保存记录</button>
              <div className="row">
                <button type="button" className="secondary" onClick={() => setReview(false)}>
                  返回计时
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    send({ type: 'discardActivity', activityId: activity.id })
                    exit()
                  }}
                >
                  放弃记录
                </button>
              </div>
            </form>
          ) : (
            <>
              {message && <p role="status">{message}</p>}
              {!camera && !active && (
                <>
                  <h2>
                    <Camera size={22} /> {activity ? '继续抬手触达' : '准备取景'}
                  </h2>
                  <p>
                    手机靠稳，正对镜头，让双肩、双肘和双手都入框。用选定的手试抬一次校准，正式开始后每次触达再放下计
                    1 次。
                  </p>
                  <div className={cards.filters} role="group" aria-label="计数侧">
                    {(['left', 'right'] as const).map((k) => (
                      <button key={k} aria-pressed={side === k} onClick={() => setSide(k)}>
                        {k === 'left' ? '左手' : '右手'}
                      </button>
                    ))}
                  </div>
                  {!activity && <BeforeFeeling value={before} onChange={setBefore} />}
                  <small className={styles.privacy}>
                    <ShieldCheck size={19} />
                    仅在本机识别，不录音、不保存画面。切后台或离开会关闭相机，刷新会清除未确认次数。
                  </small>
                  <button onClick={enable}>
                    <Camera size={19} />
                    开启体感
                  </button>
                </>
              )}
              {camera && (
                <>
                  <h2>
                    <Leaf size={22} />
                    {hand} · {active ? '动作计数' : '取景与校准'}
                  </h2>
                  <p>
                    {view?.lost
                      ? active
                        ? '识别已暂停，计时继续。已完成次数保留，回框后请先放下手。'
                        : '请后退一点，双手放在画面内，光线充足时更容易识别。'
                      : active
                        ? '到达叶子高度后稍停，再放回起点。保持举手不会重复计数。'
                        : '双手保持在虚线框内。先自然放下，再将选定的手抬至肩上。校准不计次。'}
                  </p>
                  {!active && (
                    <button
                      disabled={!view || view.lost || view.stage !== 'ready'}
                      onClick={() => session.current?.counter.begin()}
                    >
                      准备好了
                    </button>
                  )}
                  <button
                    className="secondary"
                    onClick={() => {
                      pause()
                      setMessage('已关闭摄像头。')
                    }}
                  >
                    <CameraOff size={19} />
                    关闭摄像头
                  </button>
                </>
              )}
              {active && <button onClick={pause}>暂停</button>}
              {(!active || camera) && (
                <button className="secondary" onClick={onlyTimer}>
                  {activity ? '继续仅计时' : '仅计时'}
                </button>
              )}
              {activity && (
                <button className="secondary" onClick={finish}>
                  结束运动
                </button>
              )}
              {study && <p>运动期间暂停学习，保存或放弃后可返回原任务。</p>}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
