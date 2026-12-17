import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlarmClock, Moon, Sunrise } from 'lucide-react'
import { useState } from 'react'
import { useApp } from '../../app/state'
import { currentActivity, currentStudy } from '../../domain/selectors'
import { campusTime, dayKey, localInput } from '../../domain/time'
import { overlapsSleep } from '../../domain/rules/rest'
import { Jump, Ongoing, Page } from '../../ui/common'
import { useLaunch } from '../../ui/useLaunch'

export function Rest() {
  const { state } = useApp()
  const launch = useLaunch()
  return (
    <Page title="休息">
      <Ongoing />
      {!currentActivity(state) && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            launch('nap', Number(new FormData(e.currentTarget).get('minutes')))
          }}
        >
          <h2>
            <AlarmClock /> 午休
          </h2>
          <label>
            午休时长（分钟）
            <input required type="number" name="minutes" min="1" max="180" defaultValue="20" />
          </label>
          <p>仅在页面前台提示，锁屏午休请另设系统闹钟。</p>
          <button>开始午休</button>
        </form>
      )}
      <div className="grid">
        <Jump
          to="/wind-down"
          icon={Moon}
          title="睡前收尾"
          detail="留一句给明天，暂停提醒"
          tone="lavender"
        />
        <Jump
          to="/sleep"
          icon={Sunrise}
          title="记录睡眠"
          detail="核对实际入睡和醒来时间"
          tone="peach"
        />
      </div>
    </Page>
  )
}
export function WindDown() {
  const { state, send, services } = useApp()
  const navigate = useNavigate()
  const study = currentStudy(state)
  if (currentActivity(state))
    return (
      <Page title="请先结束当前活动">
        <Ongoing />
      </Page>
    )
  return (
    <Page title="睡前收尾">
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const now = services.clock.now()
          let until = campusTime(dayKey(now) + 'T' + data.get('time'))
          if (until <= now) until += 86400000
          send({ type: 'closeDay', note: String(data.get('note')), quietUntil: until })
          navigate('/today')
        }}
      >
        <label>
          留一句给明天
          <input maxLength={200} name="note" defaultValue={study?.note} />
        </label>
        <label>
          恢复提醒时间
          <input type="time" name="time" required defaultValue="07:00" />
        </label>
        <p>收尾时结束当前学习，实际作息可在醒来后补记。</p>
        <button>结束今天</button>
      </form>
      <Link to="/rest">返回休息</Link>
    </Page>
  )
}
export function Sleep() {
  const { state, send, services } = useApp()
  const [params] = useSearchParams()
  const record = state.sleep.find((r) => r.id === params.get('id'))
  const now = services.clock.now()
  const [from, setFrom] = useState(() => localInput(record?.asleepAt ?? now - 8 * 3600000))
  const [to, setTo] = useState(() => localInput(record?.awakeAt ?? now))
  const start = campusTime(from),
    end = campusTime(to)
  const mins = (end - start) / 60000
  const navigate = useNavigate()
  const error = !(mins > 0)
    ? '请核对入睡与醒来日期'
    : overlapsSleep(state, start, end, record?.id)
      ? '与已有作息重叠，请核对时间'
      : ''
  return (
    <Page title="记录睡眠">
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault()
          if (error) return
          send({ type: 'saveSleep', asleepAt: start, awakeAt: end, recordId: record?.id })
          navigate('/today')
        }}
      >
        <label>
          入睡时间
          <input
            type="datetime-local"
            required
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          醒来时间
          <input
            type="datetime-local"
            required
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <p aria-live="polite">
          {error ||
            '共 ' + Math.floor(mins / 60) + ' 小时 ' + (mins % 60) + ' 分钟，计入 ' + dayKey(end)}
        </p>
        <button disabled={!!error}>保存作息</button>
      </form>
      <Link to="/rest">返回休息</Link>
    </Page>
  )
}
