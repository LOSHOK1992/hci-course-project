import { useEffect, useState, useRef } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Pause, Play, Square } from 'lucide-react'
import { routeLabel } from '../../domain/selectors/routes'
import { Lake, MoveProgress } from './Lake'
import styles from './Move.module.css'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy, isMove } from '../../domain/selectors'
import { elapsed, timeOf, timerText } from '../../domain/time'
import { Page, Missing, labels } from '../../ui/common'
import { RestScene } from '../../ui/RestScene'
import restStyles from '../../ui/RestScene.module.css'
import { restRemaining, enableChime } from '../../ui/Session'
import { BreakTimer } from '../../ui/BreakTimer'
import {
  ExerciseRecognition,
  recognitionMode,
  type RecognitionSource,
} from './ExerciseRecognition'

export { Move } from './Move'

function CountField({ activityId }: { activityId: string }) {
  const { services } = useApp()
  const [value, setValue] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState<'manual' | 'pose'>('manual')
  const counter = useRef<ReturnType<typeof services.counter> | null>(null)
  useEffect(() => {
    const adapter = services.counter()
    counter.current = adapter
    const controller = new AbortController()
    const stop = () => {
      controller.abort()
      adapter.stop()
    }
    const hide = () => {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', hide)
    adapter
      .start(
        activityId,
        (event) => {
          if (controller.signal.aborted) return
          if (event.type === 'sample') {
            setSource(event.source)
            setValue(String(event.count))
          } else if (event.type === 'status') setStatus(event.state)
        },
        controller.signal,
      )
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable')
      })
    return () => {
      stop()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [activityId, services])
  return (
    <label>
      动作次数（选填）
      <input type="hidden" name="countSource" value={source} />
      <input
        name="count"
        value={value}
        onChange={(e) => {
          const raw = e.target.value
          setSource('manual')
          setValue(raw)
          counter.current?.input?.(raw === '' ? NaN : Number(raw))
        }}
        min="0"
        max="999999"
        type="number"
        placeholder="手动填写"
      />
      {status && status !== 'ready' && <small>可手动填写次数</small>}
    </label>
  )
}

function RecognitionCount({
  count,
  source,
}: {
  count?: number
  source?: RecognitionSource
}) {
  if (count === undefined || !source)
    return <p>未开启动作识别，本次只记录运动时长，不生成动作次数。</p>
  return (
    <div>
      <p>
        自动识别次数：<b>{count}</b>
      </p>
      <input type="hidden" name="count" value={count} />
      <input type="hidden" name="countSource" value={source} />
    </div>
  )
}

export function ActivityPage({ mode }: { mode: 'move' | 'nap' | 'break' }) {
  const { id } = useParams()
  const { state, send, restoredId, services } = useApp()
  const origin = useLocation().state
  const navigate = useNavigate()
  const now = useNow()
  const activity = currentActivity(state)
  const study = currentStudy(state)
  const [recognizedCount, setRecognizedCount] = useState<number>()
  const [recognizedSource, setRecognizedSource] = useState<RecognitionSource>()
  useEffect(() => {
    setRecognizedCount(undefined)
    setRecognizedSource(undefined)
  }, [id])
  const [settle, setSettle] = useState(() =>
    Boolean(activity?.deadline && activity.status === 'paused'),
  )
  const [returned, setReturned] = useState(
    () =>
      (restoredId === id || origin?.startedId !== id) &&
      (mode === 'break' || (mode === 'nap' && !!activity && restRemaining(activity, now) <= 0)),
  )
  useEffect(() => {
    if (mode === 'move' || !activity) return
    const check = () => {
      if (!document.hidden)
        setReturned(mode === 'break' || restRemaining(activity, services.clock.now()) <= 0)
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) check()
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', restore)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', restore)
    }
  }, [mode, activity, services])
  if (activity?.kind === 'reach') return <Navigate replace to="/move/reach" />
  if (!activity || activity.id !== id || (isMove(activity) ? 'move' : activity.kind) !== mode)
    return <Missing to={mode === 'nap' ? '/rest' : '/today'} />
  const nap = mode === 'nap'
  const moving = isMove(activity)
  const trackingMode = moving ? recognitionMode(activity) : undefined
  const seconds = elapsed(activity.runningSpans, now)
  const remaining = restRemaining(activity, now)
  const breakDone = mode === 'break' && remaining <= 0
  const active = activity.status === 'active'
  const back = study ? '/study/' + study.id : '/today'
  const buttons = moving ? styles.buttons : nap ? restStyles.buttons : 'row'
  const reviewNow = () => {
    if (active) send({ type: 'pauseActivity', activityId: activity.id })
    setSettle(true)
    setReturned(false)
  }
  const recover = returned && !settle && !moving && (!nap || remaining <= 0) && (
    <div role="status">
      <p>
        {nap ? '午休已到点，实际休息了多久？' : '刚才的短休完成了吗？'}{' '}
        离开页面的时间可能包含其他活动，请核对后保存。
      </p>
      <div className={buttons}>
        <button onClick={reviewNow}>核对实际时长</button>
        <button
          className="secondary"
          onClick={() => {
            setReturned(false)
            if (activity.chime) enableChime()
          }}
        >
          {remaining <= 0 ? '查看计时选项' : '返回倒计时'}
        </button>
      </div>
    </div>
  )
  const controls = !settle && !recover && (
    <div className={buttons}>
      {breakDone
        ? (activity.plannedSec ?? 0) <= 86400 - 60 && (
            <button
              className="secondary"
              onClick={() => {
                setReturned(false)
                send({ type: 'extendBreak', activityId: id })
              }}
            >
              再休息 1 分钟
            </button>
          )
        : !activity.deadline && (
            <button
              className={moving ? '' : 'secondary'}
              onClick={() =>
                send({ type: active ? 'pauseActivity' : 'resumeActivity', activityId: id })
              }
            >
              {moving && (active ? <Pause size={18} /> : <Play size={18} />)}
              {active ? '暂停' : '继续'}
            </button>
          )}
      <button className={moving ? 'secondary' : ''} onClick={reviewNow}>
        {moving && <Square size={16} />}
        {moving ? '结束运动' : '结束休息'}
      </button>
    </div>
  )
  const review = settle && (
    <form
      className={moving ? styles.card : nap ? restStyles.card : 'panel'}
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const rawCount = data.get('count')
        const hasCount = typeof rawCount === 'string' && rawCount !== ''
        const countSource = data.get('countSource')
        const actual = Number(data.get('seconds'))
        send({
          type: 'confirmActivity',
          activityId: id,
          seconds: actual,
          count: hasCount ? Number(rawCount) : null,
          corrected: actual !== seconds,
          source: 'timer',
          countSource:
            hasCount &&
            (countSource === 'pose' || countSource === 'sensor' || countSource === 'manual')
              ? countSource
              : undefined,
        })
        navigate(back, { replace: true, state: { feedbackId: id } })
      }}
    >
      <h2>{nap ? '核对午休记录' : '核对记录'}</h2>
      {nap && <p>计划午休 {timerText(activity.plannedSec ?? 0)}，请按实际休息时长修改。</p>}
      {moving && <MoveProgress activity={activity} seconds={seconds} review />}
      <div className={moving ? styles.fields : undefined}>
        <label>
          实际时长（秒）
          <input
            type="number"
            name="seconds"
            min="0"
            max="86400"
            required
            defaultValue={
              nap && seconds > (activity.plannedSec ?? 0) + 60 ? '' : Math.min(seconds, 86400)
            }
          />
        </label>
        {moving &&
          (trackingMode ? (
            <RecognitionCount count={recognizedCount} source={recognizedSource} />
          ) : (
            <CountField activityId={id} />
          ))}
      </div>
      <div className={buttons}>
        <button>保存记录</button>
        <button
          className="secondary"
          type="button"
          onClick={() => {
            if (activity.deadline && activity.status === 'paused')
              send({ type: 'resumeActivity', activityId: activity.id })
            setSettle(false)
          }}
        >
          返回计时
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            send({ type: 'discardActivity', activityId: id })
            navigate(back, { replace: true })
          }}
        >
          放弃记录
        </button>
      </div>
    </form>
  )
  const links = (
    <>
      {study?.note && <p className={styles.note}>进度便签 · {study.note}</p>}
      <Link to="/today">返回今天</Link>
    </>
  )
  if (moving)
    return (
      <Lake now={now} activity={activity} seconds={seconds}>
        {activity.route ? (
          <section className={styles.card} aria-label="校园步行进度">
            <div>
              <h2>{activity.route.checkedOn ? '校园步行' : '校园步行 · 内部演示'}</h2>
              <p>
                原计划 · {routeLabel(activity.route)}
                {activity.route.roundTrip ? ' · 原路返回' : ''}
              </p>
              {activity.route.turnSec !== undefined ? (
                <p role="status">
                  已于计时 {timerText(activity.route.turnSec)} 折返，沿原路回到
                  {activity.route.stops[0]}。
                </p>
              ) : (
                activity.route.roundTrip && (
                  <p role="status">
                    {seconds >= activity.route.minutes * 60
                      ? '已到预计折返时间，可原路返回。'
                      : '距预计折返还有 ' + timerText(activity.route.minutes * 60 - seconds)}
                  </p>
                )
              )}
            </div>
            {!settle && activity.route.turnSec === undefined && (
              <button onClick={() => send({ type: 'turnBack', activityId: activity.id })}>
                现在折返
              </button>
            )}
            {settle && <p>预计 {activity.plannedSec! / 60} 分钟，仅按下方确认的实际时长统计。</p>}
          </section>
        ) : (
          activity.name && <p className={styles.note}>{activity.name}</p>
        )}
        {trackingMode && !review && (
          <ExerciseRecognition
            mode={trackingMode}
            active={active && !settle}
            count={recognizedCount}
            onCount={setRecognizedCount}
            onStart={(source) => {
              setRecognizedCount(0)
              setRecognizedSource(source)
            }}
          />
        )}
        {review || (
          <section className={styles.card}>
            <MoveProgress activity={activity} seconds={seconds} />
            {controls}
          </section>
        )}
        {links}
      </Lake>
    )
  if (nap) {
    const done = remaining <= 0
    const planned = activity.plannedSec ?? 0
    const heading = settle
      ? '本次已计时'
      : done
        ? '时间到了，慢慢起身'
        : active
          ? '午休中'
          : '已暂停'
    return (
      <RestScene
        napping={!settle}
        now={now}
        title="午休"
        heading={heading}
        seconds={settle ? seconds : Math.max(0, remaining)}
      >
        {review || (
          <section className={restStyles.dark}>
            {recover}
            <div className={restStyles.line}>
              <strong>已计时 {timerText(seconds)}</strong>
              {active && !done && (
                <span>
                  {activity.deadline
                    ? '最晚起身 ' + timeOf(activity.deadline)
                    : '预计 ' + timeOf(now + remaining * 1000) + ' 结束'}
                </span>
              )}
            </div>
            <progress max={planned || 1} value={Math.min(planned, seconds)} aria-label="午休进度" />
            {controls}
            {!activity.deadline && Math.max(planned, seconds) <= 175 * 60 && (
              <button
                className={restStyles.extend}
                onClick={() => {
                  setReturned(false)
                  send({ type: 'extendNap', activityId: id })
                }}
              >
                再休息 5 分钟
              </button>
            )}
          </section>
        )}
        {links}
      </RestScene>
    )
  }
  return (
    <Page title={labels[activity.kind]}>
      <BreakTimer
        far={activity.name === '远眺'}
        title={breakDone ? '计时已结束' : '剩余时间'}
        seconds={Math.max(remaining, 0)}
      >
        <p>
          计划 {Number(activity.plannedSec) / 60} 分钟 ·{' '}
          {breakDone ? '已到点' : active ? '计时中' : '已暂停'}
        </p>
        {recover}
        {controls}
      </BreakTimer>
      {review}
      {links}
    </Page>
  )
}
