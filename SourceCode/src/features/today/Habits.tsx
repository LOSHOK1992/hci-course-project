import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Award, Check, Footprints, Sprout } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { habitKinds, places, type HabitConfig, type Habit } from '../../domain/model'
import { canAdjustCycle, habitProgress } from '../../domain/selectors/growth'
import { goalsAt, weeklyMovement } from '../../domain/selectors/progress'
import { dayKey, timeOf } from '../../domain/time'
import { CampusHeader } from '../../ui/Campus'
import { labels, placeNames } from '../../ui/common'
import campus from '../../ui/Campus.module.css'
import css from './Growth.module.css'

const scope = (h: HabitConfig) => (h.place ? placeNames[h.place] : '不限场景')
function Setup({ current, close }: { current?: Habit; close: (saved: boolean) => void }) {
  const { send, state } = useApp()
  const now = Math.max(useNow(), state.savedAt)
  const [defer, setDefer] = useState(false)
  const [config, set] = useState<HabitConfig>(
    current
      ? {
          behavior: current.behavior,
          days: current.days,
          target: current.target,
          place: current.place,
        }
      : { behavior: habitKinds[0], days: 7, target: 3 },
  )
  const running = current && current.start <= now && now < current.end
  const same = running && current.behavior === config.behavior
  const adjustable = same && canAdjustCycle(current, config, now)
  const tomorrow = adjustable ? defer : same || current?.start === now
  return (
    <form
      className={css.card}
      onSubmit={(e) => {
        e.preventDefault()
        send({ type: 'setHabit', config, tomorrow })
        close(true)
      }}
    >
      <h2>
        <Sprout /> {current ? '更换习惯' : '从一件小事开始'}
      </h2>
      <label>
        想培养的习惯
        <select
          value={config.behavior}
          onChange={(e) => set({ ...config, behavior: e.target.value as HabitConfig['behavior'] })}
        >
          {habitKinds.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        适用场景
        <select
          value={config.place ?? ''}
          onChange={(e) =>
            set({ ...config, place: (e.target.value || undefined) as HabitConfig['place'] })
          }
        >
          <option value="">不限场景</option>
          {places.map((p) => (
            <option key={p} value={p}>
              {placeNames[p]}
            </option>
          ))}
        </select>
      </label>
      <div className={css.pair}>
        <label>
          周期
          <select
            value={config.days}
            onChange={(e) => {
              const days = Number(e.target.value) as HabitConfig['days']
              set({ ...config, days, target: Math.min(days, config.target) })
            }}
          >
            {[3, 7, 14].map((n) => (
              <option key={n} value={n}>
                {n} 天
              </option>
            ))}
          </select>
        </label>
        <label>
          目标天数
          <select
            value={config.target}
            onChange={(e) => set({ ...config, target: Number(e.target.value) })}
          >
            {Array.from({ length: config.days }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} 天
              </option>
            ))}
          </select>
        </label>
      </div>
      {adjustable && (
        <label>
          生效方式
          <select
            value={defer ? 'tomorrow' : 'current'}
            onChange={(e) => setDefer(e.target.value === 'tomorrow')}
          >
            <option value="current">修改当前周期</option>
            <option value="tomorrow">明天开始新周期</option>
          </select>
        </label>
      )}
      <p>
        {current && current.start > now
          ? '将更新明天开始的周期。'
          : tomorrow
            ? '原周期保留到今天结束，明天从零开始新周期。'
            : adjustable
              ? '保留原开始日期、补记和暂停记录，只更新本轮目标与周期长度。'
              : running
                ? '更换后保留历史，新习惯从更换时开始计入。'
                : '从今天算起。'}
        每天最多点亮一次，无需连续打卡。
        {config.behavior === habitKinds[0]
          ? '学习中确认的休息才会自动点亮。'
          : '确认记录后自动点亮。'}
      </p>
      <div className="row">
        <button>{current ? '确认更换' : '开始培养'}</button>
        {current && (
          <button type="button" className="secondary" onClick={() => close(false)}>
            取消
          </button>
        )}
      </div>
    </form>
  )
}
function Movement({ now }: { now: number }) {
  const { state } = useApp()
  const goals = goalsAt(state, now)
  const goal = goals?.current
  const { count, seconds } = weeklyMovement(state, now)
  return (
    <Link className={css.entry} to="/move" state={{ panel: 'goal' }}>
      <Footprints />
      <span>
        本周运动目标{goals?.paused ? ' · 已暂停' : ''}
        <small>
          {goal
            ? goal.unit === 'count'
              ? count + ' / ' + goal.target + ' 次'
              : Math.floor(seconds / 60) + ' / ' + goal.target + ' 分钟'
            : '去运动页设定目标'}
        </small>
      </span>
    </Link>
  )
}

export default function Habits() {
  const { state, send } = useApp()
  const now = Math.max(useNow(), state.savedAt)
  const [query, change] = useSearchParams()
  const [editing, edit] = useState(false)
  const current = state.habits[0]
  const h = state.habits.find((item) => item.id === query.get('cycle')) ?? current
  function reset(saved: boolean) {
    if (saved) change({}, { replace: true })
    edit(false)
  }
  const stats = h && habitProgress(state, h, now)
  const today = dayKey(now)
  const day =
    stats?.dates.find((d) => d.date === query.get('date')) ??
    stats?.dates.find((d) => d.date === today) ??
    (stats?.ended ? stats.dates.at(-1) : stats?.dates[0])
  const active = h === current
  return (
    <div className={campus.page}>
      <CampusHeader title="健康习惯" now={now} />
      <Link to="/today">返回今天</Link>
      <div className={css.layout}>
        <div className={css.stack}>
          {editing || !h ? (
            <Setup current={current} close={reset} />
          ) : (
            stats &&
            day && (
              <>
                {state.habits.length > 1 && (
                  <label>
                    查看周期
                    <select
                      value={h.id}
                      onChange={(e) => change({ cycle: e.target.value }, { replace: true })}
                    >
                      {state.habits.map((item, i) => (
                        <option key={item.id} value={item.id}>
                          {i === 0 ? '当前 · ' : ''}
                          {dayKey(item.start)} · {item.behavior}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <section className={css.hero}>
                  <h2>
                    {stats.achieved ? <Award /> : <Sprout />}
                    {h.behavior}
                  </h2>
                  <p>
                    {scope(h)} · {dayKey(h.start)} 至 {dayKey(h.end - 1)}
                  </p>
                  <strong role="status">
                    已点亮 {stats.count} / {h.target} 天{stats.achieved ? ' · 达成目标' : ''}
                  </strong>
                  <div className={css.days}>
                    {stats.dates.map((d) => (
                      <button
                        key={d.date}
                        aria-label={
                          d.date + (d.lit ? ' · 已点亮' : d.skipped ? ' · 已暂停' : ' · 未点亮')
                        }
                        aria-pressed={d === day}
                        className={d.lit ? css.lit : undefined}
                        onClick={() => change({ cycle: h.id, date: d.date }, { replace: true })}
                      >
                        {d.lit ? <Check size={17} /> : d.at > now ? '·' : d.skipped ? '休' : '○'}
                        <span>{d.date.slice(-2)}</span>
                      </button>
                    ))}
                  </div>
                  <p>
                    {!active || stats.ended
                      ? '本周期已结束，可回看每天的记录。'
                      : now < h.start
                        ? '新周期明天开始。'
                        : stats.paused
                          ? '已暂停，暂停期间的活动不计入，结束日期不变。'
                          : '选一天查看记录或补记。暂停不会延长周期。'}
                  </p>
                  {active && (
                    <div className="row">
                      {(stats.ended || stats.achieved) && (
                        <button
                          onClick={() => {
                            send({ type: 'nextHabit', id: h.id })
                            reset(true)
                          }}
                        >
                          {stats.ended ? '再来一轮' : '明天开始下一轮'}
                        </button>
                      )}
                      {!stats.ended && now >= h.start && (
                        <button
                          className="secondary"
                          onClick={() =>
                            send({ type: stats.paused ? 'resumeHabit' : 'pauseHabit', id: h.id })
                          }
                        >
                          {stats.paused ? '恢复习惯' : '暂停习惯'}
                        </button>
                      )}
                      <button className="secondary" onClick={() => edit(true)}>
                        更换习惯
                      </button>
                    </div>
                  )}
                </section>
                <section className={css.card} aria-label="点亮来源">
                  <h2>
                    {day.date} · {day.lit ? '已点亮' : '未点亮'}
                  </h2>
                  {day.activities.map((a) => (
                    <Link
                      className={css.entry}
                      key={a.id}
                      to={'/records/' + a.id}
                      state={{
                        panel: 'habits',
                        search: '?' + new URLSearchParams({ cycle: h.id, date: day.date }),
                      }}
                    >
                      {timeOf(a.endedAt ?? a.createdAt)} · {labels[a.kind]} ·{' '}
                      {a.place ? placeNames[a.place] : '未选场景'} ›
                    </Link>
                  ))}
                  {day.manual && (
                    <p>手动补记{day.activities.length ? ' · 和自动记录合计一天' : ''}</p>
                  )}
                  {!day.lit && (
                    <p>
                      {day.at > now
                        ? '这一天还没到。'
                        : day.skipped
                          ? '当天已暂停。'
                          : '没有符合条件的记录。'}
                    </p>
                  )}
                  {((active && day.canMark) || day.manual) && (
                    <>
                      <small>补记只点亮日历，不会生成活动记录。</small>
                      <button
                        className="secondary"
                        onClick={() =>
                          send({
                            type: 'markHabit',
                            id: h.id,
                            date: day.date,
                            checked: !day.manual,
                          })
                        }
                      >
                        {day.manual ? '撤销补记' : '补记这一天'}
                      </button>
                    </>
                  )}
                </section>
              </>
            )
          )}
        </div>
        <aside className={css.stack}>
          <Movement now={now} />
          <Link className={css.entry} to="/today/weekly">
            每周健康回顾 ›
          </Link>
        </aside>
      </div>
    </div>
  )
}
