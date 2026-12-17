import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ChartNoAxesGantt,
  List,
  MoonStar,
  Sun,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { dayKey, campusTime, timeOf, timerText } from '../../domain/time'
import { dayMs } from '../../domain/selectors/progress'
import { rhythmWeek } from '../../domain/selectors/rhythm'
import { MorningCard, morningText } from '../../ui/Morning'
import { RestScene } from '../../ui/RestScene'
import rest from '../../ui/RestScene.module.css'
import styles from './Rhythm.module.css'

function Target() {
  const { state, send } = useApp()
  const goal = state.preferences.sleepTarget
  const [bed, setBed] = useState(goal?.bed ?? '23:00')
  const [wake, setWake] = useState(goal?.wake ?? '07:00')
  const [open, setOpen] = useState(false)
  return (
    <div className={styles.goal}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <Clock3 size={16} />
        {goal ? '目标 ' + goal.bed + ' – ' + goal.wake : '设置作息目标'}
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (bed === wake) return
            send({ type: 'preferences', patch: { sleepTarget: { bed, wake } } })
            setOpen(false)
          }}
        >
          <label>
            目标入睡
            <input type="time" required value={bed} onChange={(e) => setBed(e.target.value)} />
          </label>
          <label>
            目标醒来
            <input type="time" required value={wake} onChange={(e) => setWake(e.target.value)} />
          </label>
          <button disabled={!bed || !wake || bed === wake}>保存目标</button>
          {goal && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                send({ type: 'preferences', patch: { sleepTarget: undefined } })
                setOpen(false)
              }}
            >
              移除目标
            </button>
          )}
          <p>
            {bed === wake
              ? '请选择不同的入睡和醒来时间。'
              : '目标线仅供对照，不会设置闹钟或修改实际记录。'}
          </p>
        </form>
      )}
    </div>
  )
}

function stamp(at: number) {
  return dayKey(at).slice(5) + ' ' + timeOf(at)
}
function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分钟'
}
function tick(hour: number) {
  const days = Math.floor(hour / 24)
  const h = hour - days * 24
  return (days === -1 ? '昨' : days < -1 ? -days + '天前' : days > 0 ? '次' : '') + h + '时'
}
export function Rhythm() {
  const { state } = useApp()
  const now = useNow()
  const { state: origin } = useLocation()
  const details = useRef<HTMLElement>(null)
  const returning = useRef(origin?.panel === 'rhythm')
  useEffect(() => {
    if (returning.current) details.current?.scrollIntoView({ block: 'nearest' })
    else window.scrollTo(0, 0)
  }, [])
  const [params, setParams] = useSearchParams()
  const today = campusTime(dayKey(now) + 'T00:00')
  const requested = campusTime(params.get('end') + 'T00:00')
  const end =
    Number.isFinite(requested) && requested >= dayMs * 7 && requested <= today ? requested : today
  const { days, start, finish, targetHours, complete } = useMemo(
    () => rhythmWeek(state, end),
    [state, end],
  )
  const active = days.find((d) => d.date === params.get('day')) ?? days[6]!
  const list = params.get('view') === 'list'
  const view = list ? 'list' : 'chart'
  const search = '?' + new URLSearchParams({ end: dayKey(end), day: active.date, view })
  const back = { panel: 'rhythm', date: active.date, search }
  function change(day: string, last = end, mode = view) {
    setParams({ end: dayKey(last), day, view: mode }, { replace: true })
  }
  function shift(delta: number) {
    const next = Math.min(today, end + delta * dayMs)
    change(dayKey(campusTime(active.date + 'T00:00') + next - end), next)
  }
  const pos = (hour: number) => (100 * (hour - start)) / (finish - start) + '%'
  const ticks = start < -24 ? [start, 0, finish] : [start, 0, Math.round(finish / 2), finish]
  return (
    <RestScene title="作息规律" heading="这一周，几点入睡？" now={now} morning>
      <Link className={rest.back} to="/rest">
        <ArrowLeft size={16} />
        返回休息
      </Link>
      <section className={styles.board} aria-label="每周作息">
        <div className={styles.header}>
          <div>
            <h2>
              {days[0]!.date.slice(5)} 至 {days[6]!.date.slice(5)}
            </h2>
            <p>完整记录 {complete} / 7 晚 · 按醒来日</p>
          </div>
          <button
            className={styles.switcher}
            onClick={() => change(active.date, end, list ? 'chart' : 'list')}
          >
            {list ? <ChartNoAxesGantt size={17} /> : <List size={17} />}
            {list ? '切到图表' : '文字列表'}
          </button>
        </div>
        <div className={styles.navigation}>
          <button disabled={end < dayMs * 14} onClick={() => shift(-7)}>
            <ChevronLeft size={16} />
            上周
          </button>
          <button onClick={() => change(dayKey(today), today)}>回到今天</button>
          <button disabled={end === today} onClick={() => shift(7)}>
            下周
            <ChevronRight size={16} />
          </button>
        </div>
        <Target
          key={state.preferences.sleepTarget?.bed + '-' + state.preferences.sleepTarget?.wake}
        />
        {!list && (
          <>
            <div className={styles.legend}>
              <span>
                <MoonStar size={15} />
                自报睡眠
              </span>
              <span>
                <Sun size={16} />
                午休
              </span>
              {targetHours.length > 0 && <span>┊ 个人目标</span>}
            </div>
            <div className={styles.scale}>
              {ticks.map((h) => (
                <small key={h} style={{ left: pos(h) }}>
                  {tick(h)}
                </small>
              ))}
            </div>
          </>
        )}
        <div className={styles.rows}>
          {days.map((d) => {
            const ranges = d.sleep
              .map((s) => stamp(s.asleepAt) + ' – ' + stamp(s.awakeAt))
              .join('、')
            const napText = d.naps.map((n) => '午休 ' + timerText(n.actualSec ?? 0)).join('、')
            return (
              <button
                key={d.date}
                aria-pressed={d === active}
                aria-label={[
                  d.date,
                  ranges || '未记录',
                  napText,
                  d.morning && morningText(d.morning),
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  change(d.date)
                  details.current?.scrollIntoView({ block: 'nearest' })
                }}
                className={list ? styles.list : styles.day}
              >
                <b>{d.date.slice(5)}</b>
                {list ? (
                  <span>
                    {ranges || '未记录睡眠'}
                    {d.sleep.length > 0 && <small>{duration(d.seconds)}</small>}
                    {napText && <small>{napText}</small>}
                    {d.morning && <small>{morningText(d.morning)}</small>}
                  </span>
                ) : (
                  <span className={styles.track}>
                    {ticks.slice(1, -1).map((h) => (
                      <i key={h} className={styles.guide} style={{ left: pos(h) }} />
                    ))}
                    {!d.sleep.length && <span className={styles.missing}>—</span>}
                    {d.bars.map((b) => (
                      <span
                        className={b.nap ? styles.nap : styles.sleep}
                        key={b.id}
                        style={{
                          left: pos(b.from),
                          width: (100 * (b.to - b.from)) / (finish - start) + '%',
                        }}
                      />
                    ))}
                    {targetHours.map((h) => (
                      <i key={h} className={styles.target} style={{ left: pos(h) }} />
                    ))}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <p>
          点日期查看或补记。{!list && '横线表示缺少睡眠记录，午休按结束时刻和确认时长标出。'}
          午休不计入完整晚数。
        </p>
      </section>
      <section ref={details} className={rest.card} aria-label="所选日期作息" aria-live="polite">
        <div className={rest.line}>
          <h2>{active.date}</h2>
          <Link state={back} to="/sleep">
            补记睡眠
          </Link>
        </div>
        {origin?.panel === 'rhythm' &&
          origin.action === 'updated' &&
          state.sleep.some(
            (s) => s.id === origin.recordId && dayKey(s.awakeAt) !== active.date,
          ) && <p role="status">醒来日期已更改，记录已归入新的醒来日。</p>}
        {!active.sleep.length ? (
          <p>这天还没有完整的睡眠记录。</p>
        ) : (
          <strong>睡眠合计 {duration(active.seconds)}</strong>
        )}
        {active.sleep.map((s) => (
          <Link className={styles.entry} key={s.id} state={back} to={'/sleep?id=' + s.id}>
            <span>
              {stamp(s.asleepAt)} – {stamp(s.awakeAt)}
              <small>本人填写 · {timerText((s.awakeAt - s.asleepAt) / 1000)}</small>
            </span>
            <b>修改</b>
          </Link>
        ))}
        {active.naps.map((n) => (
          <Link key={n.id} className={styles.entry} to={'/records/' + n.id} state={back}>
            午休 · {timeOf(n.endedAt!)} 结束 · {timerText(n.actualSec ?? 0)}
            <ChevronRight size={16} />
          </Link>
        ))}
      </section>
      <MorningCard date={active.date} />
    </RestScene>
  )
}
