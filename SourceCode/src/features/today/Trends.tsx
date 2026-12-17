import { useEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChartNoAxesColumn, List, ChevronLeft, ChevronRight } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { trendDays, dayMs } from '../../domain/selectors/progress'
import { currentActivity } from '../../domain/selectors'
import { dayKey, campusTime, timeOf, timerText } from '../../domain/time'
import { CampusHeader } from '../../ui/Campus'
import { labels } from '../../ui/common'
import { FeedbackPrompt } from '../../ui/Feedback'
import { morningText } from '../../ui/Morning'
import { UnverifiedBreaks } from './Overview'
import { activitySource } from '../../ui/RecordActions'
import campus from '../../ui/Campus.module.css'
import styles from './Trends.module.css'

const keys = ['breaks', 'move', 'sleep'] as const
type Metric = (typeof keys)[number]
const titles = { breaks: '学习间歇', move: '运动', sleep: '睡眠' }
const units = { breaks: '次', move: '分钟', sleep: '小时' }
function format(key: Metric, value: number | null) {
  if (value === null) return '—'
  if (key === 'breaks') return String(value)
  const n = value / (key === 'move' ? 60 : 3600)
  return n > 0 && n < 0.1 ? '<0.1' : String(Math.round(n * 10) / 10)
}
type Day = ReturnType<typeof trendDays>[number]
function metricText(day: Day, key: Metric) {
  const value = day.values[key]
  const suffix = key === 'breaks' && day.summary.unverified.length ? '（有未核实区间）' : ''
  return (value === null ? '未记录' : format(key, value) + units[key]) + suffix
}
function Sources({ day, visible, search }: { day: Day; visible: Metric[]; search: string }) {
  const { state } = useApp()
  const { date, summary, values } = day
  const origin = { panel: 'trends', search, date }
  const hasBreak = visible.includes('breaks')
  const hasMove = visible.includes('move')
  const hasSleep = visible.includes('sleep')
  const checks = state.checkIns.filter((c) => c.phase !== 'daily' && dayKey(c.recordedAt) === date)
  const rows = summary.activities.filter((a) => hasMove && summary.movement.includes(a))
  const linked = hasBreak
    ? state.activities.filter(
        (a) => a.status === 'confirmed' && summary.breaks.some((b) => b.id === a.breakId),
      )
    : []
  const records = [...new Set([...rows, ...linked])]
  return (
    <section className={styles.card} aria-label="当日来源">
      <h2>{date} · 记录来源</h2>
      {hasBreak && (
        <div>
          <b>学习间歇 · {values.breaks === null ? '未记录' : values.breaks + ' 次'}</b>
          {summary.breaks.map((b) => (
            <p key={b.id}>
              {timeOf(b.windowStart)} · {state.studies.find((s) => s.id === b.studyId)?.title} ·{' '}
              {b.mode === 'backfill' ? '本人核实' : '暂停学习'}
            </p>
          ))}
          <UnverifiedBreaks intervals={summary.unverified} />
          {values.breaks === 0 && !summary.unverified.length && (
            <p>当天已结束学习，没有确认的间歇。</p>
          )}
          {values.breaks === null && (
            <p>
              只统计本人确认的间歇。<Link to="/study">前往学习</Link>
            </p>
          )}
        </div>
      )}
      {hasMove && (
        <div>
          <b>运动 · {values.move === null ? '暂无时长' : timerText(values.move)}</b>
          {rows.some((a) => a.actualSec === null) && <p>待补时长的运动未计入总时长。</p>}
          {!currentActivity(state) && (
            <Link to="/move" state={origin}>
              补记步行
            </Link>
          )}
        </div>
      )}
      {records.map((a) => (
        <Link className={styles.row} key={a.id} to={'/records/' + a.id} state={origin}>
          {timeOf(a.endedAt ?? a.createdAt)} · {a.name || labels[a.kind]} ·{' '}
          {a.actualSec === null ? '待补时长' : timerText(a.actualSec)} · {activitySource(a)}
        </Link>
      ))}
      {hasSleep && (
        <div>
          <b>睡眠 · {values.sleep === null ? '未记录' : timerText(values.sleep)}</b>
          {summary.morning && <p>{morningText(summary.morning)}</p>}
          <Link to={'/rest/rhythm?end=' + date}>查看作息规律</Link>{' '}
          <Link to="/sleep" state={origin}>
            补记睡眠
          </Link>
          {summary.sleep.map((row) => (
            <Link className={styles.row} state={origin} key={row.id} to={'/sleep?id=' + row.id}>
              {dayKey(row.asleepAt).slice(5)} {timeOf(row.asleepAt)} →{' '}
              {dayKey(row.awakeAt).slice(5)} {timeOf(row.awakeAt)} · 本人填写
            </Link>
          ))}
        </div>
      )}
      <div>
        <b>当天感受 · {summary.feedback?.answer ?? '未填写'}</b>
        {checks.map((c) => {
          const a = state.activities.find((a) => a.id === c.activityId)
          return (
            <p key={c.id}>
              {timeOf(c.recordedAt)} ·{' '}
              {c.phase === 'study'
                ? '学习自评'
                : (a?.name || (a && labels[a.kind]) || '活动') +
                  (c.phase === 'before' ? '前' : '后')}{' '}
              · {c.answer}
            </p>
          )
        })}
      </div>
    </section>
  )
}

export function Trends() {
  const { state } = useApp()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const size = Number(params.get('size'))
  const length = [3, 7, 14, 30].includes(size) ? size : 7
  const rangeName = length === 7 ? '七天' : length + '天'
  const plot = useRef<HTMLDivElement>(null)
  const today = dayKey(now)
  const last = campusTime(today + 'T00:00')
  const requested = campusTime(params.get('end') + 'T00:00')
  const end =
    Number.isFinite(requested) && requested <= last && requested >= dayMs * 7 ? requested : last
  const days = useMemo(() => trendDays(state, end, length), [state, end, length])
  const chosen = days.find((d) => d.date === params.get('day')) ?? days[length - 1]!
  const visible = keys.filter((k) => params.get(k) !== 'off')
  const shown = visible.length ? visible : [...keys]
  const list = params.get('view') === 'list'
  useEffect(() => {
    const selected = plot.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
    if (selected && plot.current)
      plot.current.scrollLeft =
        selected.offsetLeft - (plot.current.clientWidth - selected.offsetWidth) / 2
  }, [length, list, end])
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) next.set(key, value)
    setParams(next, { replace: true })
  }
  function changeEnd(at: number) {
    if (!Number.isFinite(at) || at > last || at < 7 * dayMs) return
    update({ end: dayKey(at), day: dayKey(at) })
  }
  const returnParams = new URLSearchParams(params)
  returnParams.set('day', chosen.date)
  returnParams.set('end', dayKey(end))
  return (
    <div className={campus.page}>
      <CampusHeader now={now} title="健康趋势" />
      <Link to="/today">
        <ArrowLeft size={15} /> 返回今天
      </Link>
      <section className={styles.card}>
        <div className={styles.bar}>
          <h2>
            {days[0]!.date.slice(5)} 至 {dayKey(end).slice(5)}
          </h2>
          <button className="secondary" onClick={() => update({ view: list ? 'chart' : 'list' })}>
            {list ? <ChartNoAxesColumn size={17} /> : <List size={17} />}
            {list ? '切到图表' : '文字列表'}
          </button>
        </div>
        <div className={styles.intervals} role="group" aria-label="日期范围">
          {[3, 7, 14, 30].map((n) => (
            <button key={n} aria-pressed={length === n} onClick={() => update({ size: String(n) })}>
              {n} 天
            </button>
          ))}
        </div>
        <div className={styles.range}>
          <button aria-label={'前' + rangeName} onClick={() => changeEnd(end - length * dayMs)}>
            <ChevronLeft />
          </button>
          <input
            type="date"
            aria-label="区间结束日期"
            min="1970-01-09"
            max={today}
            value={dayKey(end)}
            onChange={(e) => changeEnd(campusTime(e.target.value + 'T00:00'))}
          />
          <button
            aria-label={'后' + rangeName}
            disabled={end === last}
            onClick={() => changeEnd(Math.min(last, end + length * dayMs))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className={styles.picks}>
          {keys.map((key) => (
            <label key={key} data-metric={key}>
              <input
                type="checkbox"
                checked={shown.includes(key)}
                disabled={shown.length === 1 && shown.includes(key)}
                onChange={(e) => update({ [key]: e.target.checked ? 'on' : 'off' })}
              />
              {titles[key]}
            </label>
          ))}
        </div>
        {list && (
          <div className={styles.legend}>
            {shown.map((key) => (
              <span key={key} data-metric={key}>
                {titles[key]}（{units[key]}）· {days.filter((d) => d.values[key] !== null).length}/
                {length}天
              </span>
            ))}
          </div>
        )}
        {list ? (
          <div className={styles.list}>
            {days.map((d) => (
              <button
                key={d.date}
                aria-pressed={chosen === d}
                onClick={() => update({ day: d.date })}
              >
                {d.date.slice(5)} ·{' '}
                {shown.map((k) => titles[k] + ' ' + metricText(d, k)).join(' / ')}
              </button>
            ))}
          </div>
        ) : (
          <div
            className={styles.plot}
            ref={plot}
            style={{
              gridTemplateColumns:
                'clamp(52px,10vw,86px) repeat(' +
                length +
                ',minmax(' +
                (length > 7 ? '50px' : '0') +
                ',1fr))',
            }}
            role="group"
            aria-label="按日期查看"
          >
            <div className={styles.axis}>
              <b>日期</b>
              {shown.map((key) => (
                <span data-metric={key} key={key}>
                  {titles[key]}
                  <small>{units[key]}</small>
                  <small>
                    {days.filter((d) => d.values[key] !== null).length}/{length} 天
                  </small>
                </span>
              ))}
            </div>
            {days.map((d) => (
              <button
                key={d.date}
                aria-pressed={chosen === d}
                aria-label={d.date + ' ' + shown.map((k) => titles[k] + metricText(d, k)).join(' ')}
                onClick={() => update({ day: d.date })}
              >
                <b>{length > 7 ? d.date.slice(5).replace('-', '/') : d.date.slice(-2) + ' 日'}</b>
                {shown.map((key) => {
                  const value = d.values[key]
                  const max = Math.max(1, ...days.map((row) => row.values[key] ?? 0))
                  return (
                    <span data-metric={key} key={key} className={styles.point}>
                      {format(key, value)}
                      {key === 'breaks' && d.summary.unverified.length > 0 && '*'}
                      <span className={styles.track}>
                        {value !== null && (
                          <i
                            style={{ height: Math.max(3, Math.round((value / max) * 100)) + '%' }}
                          />
                        )}
                      </span>
                    </span>
                  )
                })}
              </button>
            ))}
          </div>
        )}
        <p>
          {length > 7 && !list ? '可横向滑动。' : ''}
          {!list &&
            shown.includes('breaks') &&
            days.some((d) => d.summary.unverified.length) &&
            '星号 * 表示有未核实区间，数字仅含已确认间歇。'}
          点日期查看来源。各行独立缩放，横线表示缺少记录。睡眠按醒来日统计，图中变化仅供对照。
        </p>
      </section>
      <FeedbackPrompt />
      <Sources day={chosen} visible={shown} search={'?' + returnParams.toString()} />
    </div>
  )
}
