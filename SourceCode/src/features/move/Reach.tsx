import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Camera, CameraOff, Leaf, ShieldCheck } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy } from '../../domain/selectors'
import { elapsed, timerText } from '../../domain/time'
import type { ReachView, Side } from '../../domain/reach'
import type { PhoneMotionPort, PoseCounterPort } from '../../ports'
import { useLaunch } from '../../ui/useLaunch'
import { CampusHeader } from '../../ui/Campus'
import { ReachReview } from './ReachReview'
import { ReachGuide } from './ReachGuide'
import { ChallengeSetup, Leaves } from './Challenge'
import type { ChallengePlan } from '../../domain/model'
import { BeforeFeeling } from '../../ui/Feedback'
import campus from '../../ui/Campus.module.css'
import cards from './Explore.module.css'
import styles from './Reach.module.css'

type Session = { counter: PoseCounterPort; controller: AbortController }
function instruction(view: ReachView, challenge: boolean, lesson: boolean) {
  const hand = view.side === 'left' ? '左手' : '右手'
  if (view.lost) return '暂时看不清 · 手部出框或被遮挡，请让双肩、双手回到框内'
  switch (view.stage) {
    case 'lower':
      return '双手放到肩下，稍停一下'
    case 'raise':
      return '试抬' + (challenge ? '双手' : hand) + '至肩膀上方，停半秒'
    case 'ready':
      return lesson ? '校准完成，放下双手后点「开始试做」' : '校准完成，放下双手后点「准备好了」'
    case 'practiced':
      return '试做成功 · 正式计数从 0 开始'
    case 'rest':
      return '点亮一片 · 休息 ' + view.remaining + ' 秒'
    case 'countdown':
      return '即将开始 · ' + view.remaining
    case 'base':
      return '放下' + (challenge ? '双手' : hand) + '，回到起始位'
    case 'lift':
      if (view.correction === 'otherHand')
        return '请放下' + (view.side === 'left' ? '右手' : '左手') + '，只抬起' + hand
      if (view.correction === 'crossed')
        return '请把' + hand + '移回画面' + (view.side === 'left' ? '左侧' : '右侧')
      return (
        '抬起' +
        hand +
        (challenge ? '，触达' + (view.side === 'left' ? '左' : '右') + '侧叶子' : '，触达叶子高度')
      )
    case 'return':
      return view.practicing ? '已触达 · 还未回位，请回到起始位' : '已触达，放回原位才计次'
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
  const [sensor, setSensor] = useState(false)
  const [recognition, setRecognition] = useState<'camera' | 'sensor'>('camera')
  const [message, setMessage] = useState('')
  const [count, setCount] = useState(() =>
    activity && reachDraft.current?.id === activity.id ? reachDraft.current.count : 0,
  )
  const [review, setReview] = useState(
    () => !!activity?.challenge && count >= activity.challenge.target,
  )
  const [lesson, setLesson] = useState(false)
  const [params] = useSearchParams()
  const [setup, setSetup] = useState<ChallengePlan>({ target: 6, pauseSec: 1 })
  const plan = activity
    ? activity.challenge
    : params.get('mode') === 'challenge'
      ? setup
      : undefined
  const sensorMode = activity ? activity.countSource === 'sensor' : recognition === 'sensor'
  const video = useRef<HTMLVideoElement>(null)
  const viewer = useRef<HTMLElement>(null)
  useEffect(() => {
    if (camera && window.matchMedia('(max-width: 960px)').matches)
      viewer.current?.scrollIntoView({ block: 'start' })
  }, [camera, view?.practicing])
  const session = useRef<Session | null>(null)
  const motionSession = useRef<PhoneMotionPort | null>(null)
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
    const motion = motionSession.current
    motionSession.current = null
    motion?.stop()
    setView(undefined)
    setCamera(false)
    setSensor(false)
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
      if (!session.current && !motionSession.current && !running.current) return
      pause()
      setMessage('已暂停并关闭识别，返回后可重新开启。')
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
  function start(recognizing = true, countSource?: 'pose' | 'sensor') {
    if (activity) {
      send({ type: 'resumeActivity', activityId: activity.id })
      running.current = activity.id
    } else {
      const id = send({
        type: 'startActivity',
        kind: 'reach',
        countSource,
        name: plan ? '体感挑战 · 水杉林' : undefined,
        challenge: plan,
        plannedSec: null,
        place: currentPlace.current,
        before,
      })
      running.current = 'a-' + id
    }
    if (recognizing) reachDraft.current = { id: running.current, count }
  }
  function enable() {
    if (!video.current || session.current || motionSession.current || document.hidden) return
    setMessage('')
    setCamera(true)
    const counter = services.poseCounter(
      video.current,
      side,
      plan && { pauseSec: plan.pauseSec, offset: count },
    )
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
            if (
              !started &&
              !event.view.practicing &&
              !event.view.lost &&
              event.view.stage === 'base'
            ) {
              started = true
              start()
            }
          } else if (event.type === 'sample' && started && running.current) {
            const total = count + event.count
            reachDraft.current = { id: running.current, count: total }
            setCount(total)
            if (plan && total >= plan.target) finish()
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
  async function enableSensor() {
    if (motionSession.current || document.hidden) return
    const motion = services.phoneMotion()
    motionSession.current = motion
    const offset = count
    const result = await motion.start((detected) => {
      const total = offset + detected
      if (running.current) reachDraft.current = { id: running.current, count: total }
      setCount(total)
      if (plan && total >= plan.target) finish()
    })
    if (motionSession.current !== motion) return
    if (result !== 'started') {
      motionSession.current = null
      motion.stop()
      setMessage(
        result === 'insecure'
          ? '手机传感器需要在 HTTPS 或本机安全连接中使用。'
          : result === 'unsupported'
            ? '当前浏览器不支持手机运动传感器，请改用摄像头或仅计时。'
            : result === 'denied'
              ? '未获得手机传感器权限，可以改用摄像头或仅计时。'
              : '',
      )
      return
    }
    setSensor(true)
    setMessage('抬起再放下手机完成一次动作；传感器只估算手机运动，请在结束时核对次数。')
    start(true, 'sensor')
  }
  function onlyTimer() {
    stop()
    setMessage('')
    if (!activity) launch('other', 3, before, { name: '抬手触达 · 仅计时' })
    else if (!active) start(false)
  }
  function finish() {
    pause()
    setMessage('')
    setReview(true)
    window.scrollTo(0, 0)
  }
  function exit(saved: boolean) {
    reachDraft.current = null
    navigate(back, {
      replace: true,
      state: saved && !plan ? { feedbackId: activity?.id } : undefined,
    })
  }
  function again() {
    if (!plan) return
    reachDraft.current = null
    setSetup(plan)
    setBefore(undefined)
    setCount(0)
    setReview(false)
    setMessage('上一轮已保存。准备好后再开启体感。')
    navigate('/move/reach?mode=challenge', { replace: true })
    window.scrollTo(0, 0)
  }
  const prompt = view ? instruction(view, !!plan, lesson && !activity) : '正在准备摄像头和本地模型…'
  const lit = view?.stage === 'return' || !!view?.completed
  const hand = side === 'left' ? '左手' : '右手'
  const hasCount = !!activity && reachDraft.current?.id === activity.id
  return (
    <div className={campus.page}>
      <CampusHeader title={plan ? '体感挑战' : '抬手触达'} now={now} />
      {!activity && (
        <Link to="/move" className={cards.back}>
          <ArrowLeft size={18} />
          返回运动
        </Link>
      )}
      <div className={styles.layout}>
        <section ref={viewer} className={styles.viewer} aria-label="体感取景" data-camera={camera}>
          <div className={styles.viewport}>
            <video ref={video} playsInline muted className={styles.video} aria-label="镜像预览" />
            {camera ? (
              <>
                <div className={styles.guide} />
                {view?.target !== undefined && (
                  <div
                    className={styles.target}
                    data-lit={lit}
                    data-side={plan ? view.side : undefined}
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
                        ? sensor
                          ? '手机体感计数中'
                          : '仅计时中'
                        : '运动已暂停'
                      : plan
                        ? '左右交替，点亮水杉林'
                        : lesson
                          ? '跟着示范试一次'
                          : '抬手接一片叶子'}
                </h2>
                <p>
                  {activity
                    ? active
                      ? sensor
                        ? '手机运动传感器计数中'
                        : '识别已关闭，计时仍可继续'
                      : sensorMode
                        ? '手机运动传感器已停止'
                        : '摄像头已关闭'
                    : sensorMode
                      ? '手持手机完成抬起和放下'
                      : '坐姿或站姿均可，留出一臂空间。'}
                </p>
              </div>
            )}
          </div>
          {camera && (
            <strong className={styles.prompt} role="status">
              {view?.completed ? '已完成 ' + count + ' 次 · ' : ''}
              {prompt}
            </strong>
          )}
          {sensor && (
            <strong className={styles.prompt} role="status">
              手机体感 · 已识别 {count} 次 · 抬起并放下手机完成一组动作
            </strong>
          )}
          {plan && <Leaves plan={plan} count={count} />}
          {activity && (
            <div className={styles.stats}>
              <span>
                已计时 <b role="timer">{timerText(seconds)}</b>
              </span>
              <span>
                {review ? '识别次数' : '已完成'} <b>{hasCount ? count + ' 次' : '待核对'}</b>
              </span>
            </div>
          )}
        </section>
        <section className={cards.card}>
          {review && activity ? (
            <ReachReview
              activity={activity}
              count={hasCount ? count : undefined}
              seconds={seconds}
              onExit={exit}
              onReturn={() => setReview(false)}
              onAgain={again}
            />
          ) : (
            <>
              {message && <p role="status">{message}</p>}
              {lesson && !activity && !plan && (
                <ReachGuide key={side} side={side} reduced={state.preferences.reducedMotion} />
              )}
              {!camera && !active && (
                <>
                  {plan ? (
                    activity ? (
                      <h2>继续挑战 · 双手重新校准</h2>
                    ) : (
                      <ChallengeSetup plan={plan} change={setSetup} />
                    )
                  ) : (
                    <>
                      {!activity && !plan && (
                        <div className={cards.filters} role="group" aria-label="动作识别方式">
                          <button
                            aria-pressed={!sensorMode}
                            onClick={() => {
                              setRecognition('camera')
                              setLesson(false)
                            }}
                          >
                            摄像头识别
                          </button>
                          <button
                            aria-pressed={sensorMode}
                            onClick={() => {
                              setRecognition('sensor')
                              setLesson(false)
                            }}
                          >
                            手机传感器
                          </button>
                        </div>
                      )}
                      {sensorMode ? (
                        <>
                          <h2>手机体感 · 抬起再放下</h2>
                          <p>
                            手持手机像抬手一样上举并放下。手机加速度与角速度会配对估算动作次数，不会识别手臂高度或动作姿势。
                          </p>
                        </>
                      ) : (
                        <>
                          <h2>
                            <Camera size={22} /> {activity ? '继续抬手触达' : '准备取景'}
                          </h2>
                          <p>
                            手机靠稳，正对镜头，让双肩、双肘和双手都入框。跟随提示校准后，每次触达再放下计
                            1 次。
                          </p>
                          <div className={cards.filters} role="group" aria-label="计数侧">
                            {(['left', 'right'] as const).map((k) => (
                              <button key={k} aria-pressed={side === k} onClick={() => setSide(k)}>
                                {k === 'left' ? '左手' : '右手'}
                              </button>
                            ))}
                          </div>
                          {!activity && !plan && (
                            <button className="secondary" onClick={() => setLesson(!lesson)}>
                              {lesson ? '返回自由计数' : '先试一次'}
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                  {!activity && <BeforeFeeling value={before} onChange={setBefore} />}
                  <small className={styles.privacy}>
                    <ShieldCheck size={19} />
                    {sensorMode
                      ? '仅在本机读取手机运动信号，不读取定位、摄像头或音视频。切后台会暂停，刷新会清除未确认次数。'
                      : '仅在本机识别，不录音、不保存画面。切后台或离开会关闭相机，刷新会清除未确认次数。'}
                  </small>
                  {sensorMode ? (
                    <button onClick={() => void enableSensor()}>
                      {activity ? '继续手机体感' : '开启手机体感计数'}
                    </button>
                  ) : (
                    <button onClick={enable}>
                      <Camera size={19} />
                      {lesson && !activity ? '开启体感跟练' : '开启体感'}
                    </button>
                  )}
                </>
              )}
              {camera && (
                <>
                  <h2>
                    <Leaf size={22} />
                    {plan ? '左右交替' : hand} ·{' '}
                    {active ? '动作计数' : view?.practicing ? '跟随练习' : '取景与校准'}
                  </h2>
                  <p>
                    {view?.lost
                      ? active
                        ? '识别已暂停，计时继续。已完成次数保留，回框后请先放下手。'
                        : '请后退一点，双手放在画面内，光线充足时更容易识别。'
                      : active
                        ? '到达叶子高度后稍停，再放回起点。保持举手不会重复计数。'
                        : plan
                          ? '双手一起放下，再同时抬到肩上，分别停半秒。校准不计次。'
                          : view?.practicing
                            ? '跟随取景提示做一次完整动作。试做不开始计时。'
                            : '双手保持在虚线框内。先自然放下，再将选定的手抬至肩上。校准不计次。'}
                  </p>
                  {!active &&
                    (view?.stage === 'practiced' ? (
                      <>
                        <button
                          disabled={view.lost}
                          onClick={() => session.current?.counter.begin()}
                        >
                          开始正式计数
                        </button>
                        <button
                          disabled={view.lost}
                          className="secondary"
                          onClick={() => session.current?.counter.begin(true)}
                        >
                          再试一次
                        </button>
                      </>
                    ) : (
                      !view?.practicing && (
                        <button
                          disabled={!view || view.lost || view.stage !== 'ready'}
                          onClick={() => session.current?.counter.begin(lesson && !activity)}
                        >
                          {lesson && !activity ? '开始试做' : '准备好了'}
                        </button>
                      )
                    ))}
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
              {activity && plan && plan.pauseSec === 1 && (!active || camera) && (
                <button
                  className="secondary"
                  onClick={() => {
                    session.current?.counter.slow()
                    send({ type: 'slowChallenge', activityId: activity.id })
                  }}
                >
                  降低节奏 · 休息 3 秒
                </button>
              )}
              {active && <button onClick={pause}>暂停</button>}
              {(!active || camera) && (
                <button className="secondary" onClick={onlyTimer}>
                  {activity ? '继续仅计时' : '仅计时'}
                </button>
              )}
              {activity && (
                <button className="secondary" onClick={finish}>
                  {plan ? '提前结束' : '结束运动'}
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
