import { useEffect, useRef } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, ChartColumn, CalendarDays } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { campusTime, dayKey, timeOf, timerText } from '../../domain/time'
import { dayMs, startOfWeek } from '../../domain/selectors/progress'
import { movementReview, projects } from '../../domain/selectors/movement'
import { activitySource } from '../../ui/RecordActions'
import { labels } from '../../ui/common'
import { CampusHeader } from '../../ui/Campus'
import campus from '../../ui/Campus.module.css'
import styles from './Explore.module.css'

export default function Review() {
  const { state } = useApp()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const origin = useRef(useLocation().state)
  const detail = useRef<HTMLElement>(null)
  const period = params.get('scope') === 'month' ? 'month' : 'week'
  const week = period === 'week'
  const project = projects.find((k) => k === params.get('sport')) ?? 'all'
  const duration = params.get('chart') === 'time'
  const input = campusTime(params.get('day') + 'T00:00')
  const anchor = Number.isFinite(input) && input <= now && input > dayMs * 7 ? input : now
  const result = movementReview(state, now, anchor, period, project)
  const { start, end, days, count, seconds, missing, actions, valid, outcomes } = result
  const selected = days.find((d) => d.date === dayKey(anchor))!
  const query = (changes: Record<string, string>) => ({
    scope: period,
    sport: project,
    day: selected.date,
    chart: duration ? 'time' : 'count',
    ...changes,
  })
  function update(changes: Record<string, string>) {
    setParams(query(changes), { replace: true })
  }
  useEffect(() => {
    if (origin.current?.panel === 'movementReview')
      detail.current?.scrollIntoView({ block: 'center' })
    else window.scrollTo(0, 0)
  }, [])
  const peak = Math.max(1, ...days.map((d) => (duration ? (d.seconds ?? 0) : d.count)))
  const unit = week ? '周' : '月'
  return (
    <div className={campus.page}>
      <CampusHeader now={now} title="运动回顾" />
      <Link className={styles.back} to="/move">
        <ArrowLeft size={16} />
        返回运动
      </Link>
      <section className={styles.card} aria-label="运动汇总">
        <div className={styles.line}>
          <h2>
            <ChartColumn size={20} />
            运动数据分析
          </h2>
          <div className={styles.tabs} role="group" aria-label="回顾范围">
            <button aria-pressed={week} onClick={() => update({ scope: 'week' })}>
              周
            </button>
            <button aria-pressed={!week} onClick={() => update({ scope: 'month' })}>
              月
            </button>
          </div>
        </div>
        <div className={styles.filters} role="group" aria-label="运动项目">
          {projects.map((k) => (
            <button key={k} aria-pressed={k === project} onClick={() => update({ sport: k })}>
              {k === 'all' ? '全部' : labels[k]}
            </button>
          ))}
        </div>
        <div className={styles.range}>
          <button
            className="secondary"
            aria-label={'上一' + unit}
            disabled={start <= dayMs * 8}
            onClick={() => update({ day: dayKey(start - dayMs) })}
          >
            <ChevronLeft />
          </button>
          <button className={styles.date} onClick={() => update({ day: dayKey(now) })}>
            {week
              ? dayKey(start).slice(5) + ' 至 ' + dayKey(end - dayMs).slice(5)
              : dayKey(start).slice(0, 7)}
            <small>
              {week ? dayKey(start).slice(0, 4) + ' 年 · ' : ''}回到本{unit}
            </small>
          </button>
          <button
            className="secondary"
            aria-label={'下一' + unit}
            disabled={end > now}
            onClick={() => update({ day: dayKey(Math.min(end, now)) })}
          >
            <ChevronRight />
          </button>
        </div>
        <div className={styles.totals}>
          <div>
            活动次数<strong>{count} 次</strong>
          </div>
          <div>
            实际时长
            <strong>{seconds === null ? (count ? '待补' : '暂无') : timerText(seconds)}</strong>
          </div>
          <div>
            动作次数<strong>{actions === null ? '未填' : actions + ' 次'}</strong>
          </div>
          <div>
            有效反馈<strong>{valid} 条</strong>
          </div>
        </div>
        {missing > 0 && <p>{missing} 次活动时长待补，仅合计已知时长。</p>}
        <div>
          {outcomes.length > 0 && (
            <p className={styles.answers}>
              {outcomes.map((o) => (
                <span key={o.answer}>
                  {o.answer} · {o.count} 次
                </span>
              ))}
            </p>
          )}
          <small>有效反馈按活动后的明确回答统计，未填和「不确定」不计入。</small>
        </div>
      </section>
      <section className={styles.card} aria-label="运动日历">
        <div className={styles.line}>
          <h2>
            <CalendarDays size={19} />
            每日记录
          </h2>
          <div className={styles.tabs} role="group" aria-label="图表指标">
            <button aria-pressed={!duration} onClick={() => update({ chart: 'count' })}>
              活动次数
            </button>
            <button aria-pressed={duration} onClick={() => update({ chart: 'time' })}>
              时长
            </button>
          </div>
        </div>
        <div className={styles.calendar}>
          {[...'一二三四五六日'].map((label) => (
            <small key={label}>{label}</small>
          ))}
          {days.map((day, i) => {
            const value = duration ? day.seconds : day.count
            const caption = !day.count
              ? '—'
              : duration
                ? value === null
                  ? '待补'
                  : value < 60
                    ? value + '秒'
                    : Math.floor(value / 60) + '分'
                : value + '次'
            return (
              <button
                key={day.date}
                aria-label={
                  day.date +
                  ' · ' +
                  day.count +
                  ' 次活动 · ' +
                  (day.seconds === null
                    ? day.count
                      ? '时长待补'
                      : '无记录'
                    : timerText(day.seconds))
                }
                disabled={day.at > now}
                aria-pressed={day === selected}
                style={{
                  gridColumn: i === 0 ? 1 + (start - startOfWeek(start)) / dayMs : undefined,
                }}
                onClick={() => {
                  update({ day: day.date })
                  detail.current?.scrollIntoView({ block: 'nearest' })
                }}
              >
                <span>{Number(day.date.slice(-2))}</span>
                <i
                  style={{
                    height: (value ? Math.max(3, (value / peak) * (week ? 58 : 24)) : 0) + 'px',
                  }}
                />
                <b>{caption}</b>
              </button>
            )
          })}
        </div>
        <p>
          {count
            ? '点日期查看原始记录和感受，横线表示没有记录。'
            : '这段时间没有符合条件的运动记录。'}
        </p>
      </section>
      <section className={styles.card} aria-label="当日运动明细" ref={detail}>
        <h2>
          {selected.date} · {selected.count} 次活动
        </h2>
        {!selected.count && <p>这一天没有该项目的记录。</p>}
        {selected.records.map(({ activity: a, at, feedback }) => (
          <Link
            className={styles.record}
            key={a.id}
            to={'/move/records/' + a.id}
            state={{ panel: 'movementReview', search: '?' + new URLSearchParams(query({})) }}
          >
            <div className={styles.line}>
              <b>
                {timeOf(at)} · {labels[a.kind]}
                {a.name && ' · ' + a.name}
              </b>
              <ChevronRight size={17} />
            </div>
            <strong>
              {a.actualSec === null ? '时长待补' : timerText(a.actualSec)}
              {a.count !== null && ' · 动作 ' + a.count + ' 次'}
            </strong>
            <small>{activitySource(a)}</small>
            <span>活动后 · {feedback ?? '未填'}</span>
          </Link>
        ))}
      </section>
    </div>
  )
}
