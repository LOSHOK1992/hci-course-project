import { useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Footprints } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy, isMove } from '../../domain/selectors'
import { elapsed } from '../../domain/time'
import { Page, Missing, TimerCard, labels, Ongoing, placeNames } from '../../ui/common'
import { BreakTimer } from '../../ui/BreakTimer'
import { useLaunch } from '../../ui/useLaunch'
import type { Activity } from '../../domain/model'

export function Move() {
  const { state, place } = useApp()
  const launch = useLaunch()
  const [kind, setKind] = useState<Activity['kind']>(place === 'dorm' ? 'other' : 'walk')
  return (
    <Page title="运动">
      <Ongoing />
      {!currentActivity(state) && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            launch(kind, Number(new FormData(e.currentTarget).get('minutes')))
          }}
        >
          <h2>
            <Footprints /> 动一动
          </h2>
          <p>{place ? placeNames[place] + ' · ' : ''}选一项适合现在的活动，结束时确认实际时长。</p>
          <div className="row">
            {(['walk', 'run', 'ball', 'other'] as const).map((v) => (
              <button
                type="button"
                key={v}
                className={v === kind ? '' : 'secondary'}
                aria-pressed={v === kind}
                onClick={() => setKind(v)}
              >
                {labels[v]}
              </button>
            ))}
          </div>
          <label>
            计划时长（分钟）
            <input required type="number" min="1" max="360" name="minutes" defaultValue="5" />
          </label>
          <button>开始运动</button>
        </form>
      )}
    </Page>
  )
}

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
  const Timer = mode === 'break' ? BreakTimer : TimerCard
  const moving = isMove(activity)
  const seconds = elapsed(activity.runningSpans, now)
  const remaining = (activity.plannedSec ?? 0) - seconds
  const active = activity.status === 'active'
  const back = study ? '/study/' + study.id : '/today'
  return (
    <Page title={labels[activity.kind]}>
      <Timer
        title={moving ? '已运动' : remaining <= 0 ? '计时已结束' : '剩余时间'}
        seconds={moving ? seconds : Math.max(remaining, 0)}
      >
        <p>
          计划 {Number(activity.plannedSec) / 60} 分钟 · {active ? '计时中' : '已暂停'}
        </p>
        {!settle && (
          <div className="row">
            <button
              className="secondary"
              onClick={() =>
                send({ type: active ? 'pauseActivity' : 'resumeActivity', activityId: id })
              }
            >
              {active ? '暂停' : '继续'}
            </button>
            <button
              onClick={() => {
                if (active) send({ type: 'pauseActivity', activityId: id })
                setSettle(true)
              }}
            >
              {moving ? '结束运动' : '结束休息'}
            </button>
          </div>
        )}
      </Timer>
      {settle && (
        <form
          className="panel"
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
            navigate(back, { replace: true })
          }}
        >
          <h2>核对记录</h2>
          <label>
            实际时长（秒）
            <input
              type="number"
              name="seconds"
              min="0"
              max="86400"
              required
              defaultValue={seconds}
            />
          </label>
          {moving && <CountField activityId={id} />}
          <div className="row">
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
      )}
      {study?.note && <p>进度便签 · {study.note}</p>}
      <Link to="/today">返回今天</Link>
    </Page>
  )
}
