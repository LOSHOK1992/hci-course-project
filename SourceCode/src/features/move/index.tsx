import { useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Pause, Play, Square } from 'lucide-react'
import { Lake, MoveProgress } from './Lake'
import styles from './Move.module.css'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy, isMove } from '../../domain/selectors'
import { elapsed, timeOf, timerText } from '../../domain/time'
import { Page, Missing, labels } from '../../ui/common'
import { RestScene } from '../../ui/RestScene'
import restStyles from '../../ui/RestScene.module.css'
import { BreakTimer } from '../../ui/BreakTimer'

export { Move } from './Move'

function CountField({ activityId }: { activityId: string }) {
  const { services } = useApp()
  const [value, setValue] = useState('')
  const [status, setStatus] = useState('')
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
          if (event.type === 'sample') setValue(String(event.count))
          else setStatus(event.state)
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
      <input
        name="count"
        value={value}
        onChange={(e) => {
          const raw = e.target.value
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

export function ActivityPage({ mode }: { mode: 'move' | 'nap' | 'break' }) {
  const { id } = useParams()
  const { state, send } = useApp()
  const navigate = useNavigate()
  const now = useNow()
  const activity = currentActivity(state)
  const study = currentStudy(state)
  const [settle, setSettle] = useState(false)
  if (!activity || activity.id !== id || (isMove(activity) ? 'move' : activity.kind) !== mode)
    return <Missing to={mode === 'nap' ? '/rest' : '/today'} />
  const nap = mode === 'nap'
  const moving = isMove(activity)
  const seconds = elapsed(activity.runningSpans, now)
  const remaining = (activity.plannedSec ?? 0) - seconds
  const breakDone = mode === 'break' && remaining <= 0
  const active = activity.status === 'active'
  const back = study ? '/study/' + study.id : '/today'
  const buttons = moving ? styles.buttons : nap ? restStyles.buttons : 'row'
  const controls = !settle && (
    <div className={buttons}>
      {breakDone ? (
        (activity.plannedSec ?? 0) <= 86400 - 60 && (
          <button
            className="secondary"
            onClick={() => send({ type: 'extendBreak', activityId: id })}
          >
            再休息 1 分钟
          </button>
        )
      ) : (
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
      <button
        className={moving ? 'secondary' : ''}
        onClick={() => {
          if (active) send({ type: 'pauseActivity', activityId: id })
          setSettle(true)
        }}
      >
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
        const count = data.get('count')
        const actual = Number(data.get('seconds'))
        send({
          type: 'confirmActivity',
          activityId: id,
          seconds: actual,
          count: count ? Number(count) : null,
          corrected: actual !== seconds,
          source: count ? 'manual' : 'timer',
        })
        navigate(back, { replace: true, state: { feedbackId: id } })
      }}
    >
      <h2>{nap ? '核对午休记录' : '核对记录'}</h2>
      {nap && <p>计划午休 {Number(activity.plannedSec) / 60} 分钟，可按实际休息时长修改。</p>}
      {moving && <MoveProgress activity={activity} seconds={seconds} review />}
      <div className={moving ? styles.fields : undefined}>
        <label>
          实际时长（秒）
          <input type="number" name="seconds" min="0" max="86400" required defaultValue={seconds} />
        </label>
        {moving && <CountField activityId={id} />}
      </div>
      <div className={buttons}>
        <button>保存记录</button>
        <button className="secondary" type="button" onClick={() => setSettle(false)}>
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
      ? '本次已休息'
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
            <div className={restStyles.line}>
              <strong>已休息 {timerText(seconds)}</strong>
              {active && !done && <span>预计 {timeOf(now + remaining * 1000)} 结束</span>}
            </div>
            <progress max={planned || 1} value={Math.min(planned, seconds)} aria-label="午休进度" />
            {controls}
            {Math.max(planned, seconds) <= 175 * 60 && (
              <button
                className={restStyles.extend}
                onClick={() => send({ type: 'extendNap', activityId: id })}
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
      <BreakTimer title={breakDone ? '计时已结束' : '剩余时间'} seconds={Math.max(remaining, 0)}>
        <p>
          计划 {Number(activity.plannedSec) / 60} 分钟 ·{' '}
          {breakDone ? '已到点' : active ? '计时中' : '已暂停'}
        </p>
        {controls}
      </BreakTimer>
      {review}
      {links}
    </Page>
  )
}
