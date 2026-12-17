import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Target, Minus, Plus, ChevronDown } from 'lucide-react'
import { useApp } from '../../app/state'
import { dayKey, timerText } from '../../domain/time'
import type { Goal } from '../../domain/model'
import { goalsAt, dayMs, weeklyMovement } from '../../domain/selectors/progress'
import { labels } from '../../ui/common'
import styles from './WeeklyGoal.module.css'

function GoalEditor({ goal, close }: { goal?: Goal; close: () => void }) {
  const { send } = useApp()
  const [unit, setUnit] = useState(goal?.unit ?? 'count')
  const [value, setValue] = useState(String(goal?.target ?? 3))
  const [nextWeek, setNext] = useState(false)
  const count = unit === 'count'
  const max = count ? 1000 : 10080
  const label = count ? '次' : '分钟'
  const target = Number(value)
  const valid = Number.isInteger(target) && target > 0 && target <= max
  const step = (by: number) => setValue(String(Math.min(max, Math.max(1, Math.trunc(target) + by))))
  return (
    <form
      className={styles.edit}
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        send({ type: 'setGoal', goal: { unit, target }, nextWeek })
        close()
      }}
    >
      <div className={styles.switches} role="group" aria-label="目标类型">
        {(['count', 'minutes'] as const).map((u) => (
          <button
            type="button"
            key={u}
            aria-pressed={u === unit}
            onClick={() => {
              if (u !== unit) {
                setUnit(u)
                setValue(String(u === goal?.unit ? goal.target : u === 'count' ? 3 : 60))
              }
            }}
          >
            {u === 'count' ? '运动次数' : '累计时长'}
          </button>
        ))}
      </div>
      <div className={styles.stepper}>
        <button type="button" aria-label="减少目标" disabled={target <= 1} onClick={() => step(-1)}>
          <Minus size={17} />
        </button>
        <input
          type="number"
          aria-label={'每周目标（' + label + '）'}
          min={1}
          max={max}
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button
          type="button"
          aria-label="增加目标"
          disabled={target >= max}
          onClick={() => step(1)}
        >
          <Plus size={17} />
        </button>
      </div>
      {goal && (
        <label>
          生效时间
          <select
            value={nextWeek ? 'next' : 'now'}
            onChange={(e) => setNext(e.target.value === 'next')}
          >
            <option value="now">本周生效</option>
            <option value="next">下周生效</option>
          </select>
        </label>
      )}
      <p role="status">
        {valid
          ? (nextWeek ? '下周一' : '本周') + '起，每周运动 ' + target + ' ' + label
          : '请输入 1–' + max + ' 的整数'}
      </p>
      <div className="row">
        <button disabled={!valid}>确认目标</button>
        <button type="button" className="secondary" onClick={close}>
          取消
        </button>
      </div>
    </form>
  )
}

export function WeeklyGoal({ now }: { now: number }) {
  const { state, send } = useApp()
  const fromGoal = useLocation().state?.panel === 'goal'
  const [edit, setEdit] = useState(false)
  const [open, setOpen] = useState(!!fromGoal)
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (fromGoal) card.current?.scrollIntoView({ block: 'center' })
  }, [fromGoal])
  const goals = goalsAt(state, now)
  const goal = goals?.current
  const { start, rows, count, seconds } = weeklyMovement(state, now)
  const progress = goal?.unit === 'minutes' ? seconds / 60 : count
  const display = goal?.unit === 'minutes' ? Math.floor(progress) : count
  const done = goal && progress >= goal.target
  const paused = goals?.paused
  return (
    <section className={styles.goal} ref={card} aria-label="本周运动目标">
      <div className={styles.bar}>
        <h2>
          <Target size={20} />
          本周目标
        </h2>
        {!edit && (
          <button className="secondary" onClick={() => setEdit(true)}>
            {goal ? '修改目标' : '设置目标'}
          </button>
        )}
      </div>
      {edit ? (
        <GoalEditor goal={goal} close={() => setEdit(false)} />
      ) : (
        goal && (
          <>
            <button className={styles.progress} aria-expanded={open} onClick={() => setOpen(!open)}>
              <span className={styles.bar}>
                <b>
                  {display} / {goal.target} {goal.unit === 'minutes' ? '分钟' : '次'}
                </b>
                <span>
                  {paused ? '目标已暂停' : done ? '已达成 · 回顾本周' : '查看明细'}{' '}
                  <ChevronDown size={16} />
                </span>
              </span>
              <progress
                aria-label="目标进度"
                max={goal.target}
                value={Math.min(progress, goal.target)}
              />
            </button>
            {open && (
              <div className={styles.list}>
                <p>
                  {dayKey(start)} 至 {dayKey(start + 6 * dayMs)} · 按结束日统计
                </p>
                {rows.length === 0 && <p>本周还没有已确认的运动。</p>}
                {rows.map((a) => (
                  <Link key={a.id} state={{ panel: 'goal' }} to={'/move/records/' + a.id}>
                    {dayKey(a.endedAt ?? a.createdAt).slice(5)} · {a.name || labels[a.kind]} ·{' '}
                    {a.actualSec === null ? '待补时长' : timerText(a.actualSec)}
                  </Link>
                ))}
                <p>
                  已确认 {count} 次，共 {timerText(seconds)}。待补时长的记录只计次数。
                </p>
              </div>
            )}
            <div className={styles.bar}>
              <small>{paused ? '仍会记录运动，恢复后按本周记录计算。' : '每周一重新统计'}</small>
              <button
                className="secondary"
                onClick={() => send({ type: 'pauseGoal', paused: !paused })}
              >
                {paused ? '恢复目标' : '暂停目标'}
              </button>
            </div>
          </>
        )
      )}
      {goals?.next && (
        <div className={styles.bar}>
          <p>
            {dayKey(goals.next.startsOn)} 起 · 每周 {goals.next.target}{' '}
            {goals.next.unit === 'count' ? '次' : '分钟'}
          </p>
          <button className="secondary" onClick={() => send({ type: 'cancelNextGoal' })}>
            取消下周调整
          </button>
        </div>
      )}
    </section>
  )
}
