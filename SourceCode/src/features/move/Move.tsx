import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Check, ChevronRight, Clock3, History, Play, RefreshCw, Timer, Undo2 } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import {
  currentActivity,
  currentStudy,
  dailySummary,
  isMove,
  pendingSwitch,
  prefersQuiet,
  walkIssue,
} from '../../domain/selectors'
import { campusTime, localInput, timeOf, timerText } from '../../domain/time'
import { labels, Ongoing, placeNames } from '../../ui/common'
import { useLaunch } from '../../ui/useLaunch'
import { Lake } from './Lake'
import styles from './Move.module.css'
import { SportIcon } from './SportIcon'
import { BeforeFeeling, SwitchNote } from '../../ui/Feedback'

const kinds = ['walk', 'run', 'ball', 'other'] as const
export type Sport = (typeof kinds)[number]
const ideas = {
  walk: ['顺路走一段', '去接杯水再回来', '沿林荫道走一走'],
  run: ['去操场慢跑', '绕跑道轻松跑一段'],
  ball: ['约同学打会儿球', '找块空场地练练运球'],
  other: ['在桌旁舒展一下', '坐着活动一下手腕', '站起来伸个懒腰'],
}

function Setup({ onWalk, quiet }: { onWalk: () => void; quiet: boolean }) {
  const { place, state } = useApp()
  const launch = useLaunch()
  const [picked, setPicked] = useState<Sport>()
  const location = useLocation()
  const [before, setBefore] = useState<string | undefined>(location.state?.before)
  const next = pendingSwitch(state, place)
  const [index, setIndex] = useState(0)
  const suggested = location.state?.place === place ? location.state : undefined
  const [minutes, setMinutes] = useState(String(suggested?.minutes ?? 5))
  const [custom, setCustom] = useState(![3, 5, 10].includes(Number(minutes)))
  const kind: Sport =
    picked ??
    suggested?.suggestedKind ??
    (next && next.kind !== 'break' ? next.kind : quiet ? 'other' : 'walk')
  const indoor = place && place !== 'outdoor'
  const tip =
    kind === 'other'
      ? '不用器材，留出一臂空间即可。'
      : kind === 'walk'
        ? indoor
          ? '轻声走到室外，按自己的节奏走。'
          : '选条熟悉的小路，按自己的节奏走。'
        : kind === 'run'
          ? '到室外跑道再开始计时。'
          : '去球场活动，记得带上球。'
  const suggestions =
    kind === 'walk'
      ? indoor
        ? ideas.walk.slice(0, 2)
        : [...ideas.walk, '去紫霞湖边散散步']
      : ideas[kind]
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        launch(kind, Number(minutes), before)
      }}
    >
      {next && !suggested?.override && <SwitchNote place={place} />}
      <div className={styles.fields}>
        <div className={styles.field} role="group" aria-label="运动类型">
          <b>运动类型</b>
          <div className={styles.sports}>
            {kinds.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  setPicked(k)
                  setIndex(0)
                }}
              >
                <SportIcon kind={k} />
                {labels[k]}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="minutes">
            <Timer size={18} />
            计划时长（分钟）
          </label>
          <div className={styles.duration}>
            {[3, 5, 10].map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={!custom && Number(minutes) === m}
                onClick={() => {
                  setCustom(false)
                  setMinutes(String(m))
                }}
              >
                {m}
              </button>
            ))}
            <input
              id="minutes"
              name="minutes"
              type="number"
              inputMode="numeric"
              min="1"
              max="360"
              placeholder="自定义"
              required={custom}
              value={custom ? minutes : ''}
              onChange={(e) => {
                setCustom(true)
                setMinutes(e.target.value)
              }}
            />
          </div>
        </div>
      </div>
      <div className={styles.idea}>
        <div aria-live="polite">
          <b>{suggestions[index % suggestions.length]}</b>
          <p>
            {place && placeNames[place] + ' · '}
            {tip}
          </p>
        </div>
        <button type="button" onClick={() => setIndex(index + 1)}>
          <RefreshCw size={15} />
          换一个
        </button>
      </div>
      <BeforeFeeling value={before} onChange={setBefore} />
      <div className={styles.bottom}>
        <button type="button" className={styles.link} onClick={onWalk}>
          <History size={17} />
          刚刚走过
        </button>
        <button className={styles.start}>
          <Play size={18} fill="currentColor" />
          开始运动
        </button>
      </div>
      {currentStudy(state) && <p>运动期间不计学习时长，结束后回到原任务。</p>}
    </form>
  )
}

function WalkForm({ now, back }: { now: number; back: () => void }) {
  const { state, send, place } = useApp()
  const navigate = useNavigate()
  const [from, setFrom] = useState(() => localInput(now - 300000))
  const [to, setTo] = useState(() => localInput(now))
  const start = campusTime(from)
  const end = campusTime(to)
  const issue = walkIssue(state, start, end, now)
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        if (issue) return
        const id = send({ type: 'logWalk', start, end, place })
        navigate('/today', { state: { feedbackId: 'a-' + id } })
      }}
    >
      <div className={styles.fields}>
        <label>
          开始时间
          <input
            type="datetime-local"
            required
            max={localInput(now)}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          结束时间
          <input
            type="datetime-local"
            required
            max={localInput(now)}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      {issue ? (
        <p role="alert">{issue}</p>
      ) : (
        <p role="status">步行 {(end - start) / 60000} 分钟，将计入结束当天的运动时长。</p>
      )}
      <div className={styles.bottom}>
        <button className={styles.link} type="button" onClick={back}>
          <Undo2 size={16} />
          返回计时设置
        </button>
        <button className={styles.start} disabled={!!issue}>
          <Check size={18} />
          保存步行
        </button>
      </div>
    </form>
  )
}

function TodayMoves({ now }: { now: number }) {
  const { state } = useApp()
  const { movement, moveSec } = dailySummary(state, now)
  movement.sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt))
  if (!movement.length) return null
  return (
    <section className={styles.card}>
      <div className={styles.line}>
        <h2>
          <Clock3 size={18} />
          今日运动
        </h2>
        <b>{movement.some((a) => a.actualSec !== null) ? timerText(moveSec) : '时长待补'}</b>
      </div>
      {movement.map((a) => (
        <Link key={a.id} className={styles.line} to={'/records/' + a.id}>
          <span>
            {timeOf(a.endedAt ?? a.createdAt)} · {labels[a.kind]}
          </span>
          <span>
            {a.actualSec === null ? '补时长' : timerText(a.actualSec)} <ChevronRight size={16} />
          </span>
        </Link>
      ))}
    </section>
  )
}

export function Move() {
  const { state, place } = useApp()
  const now = useNow()
  const [log, setLog] = useState(false)
  const active = currentActivity(state)
  if (active && isMove(active)) return <Navigate replace to={'/move/' + active.id} />
  const quiet = place === 'dorm' || prefersQuiet(state, place)
  const heading = active
    ? '先回到当前活动'
    : log
      ? '补记刚才的步行'
      : quiet
        ? '安静地动一动'
        : '出发，动一动！'
  return (
    <Lake now={now} heading={heading}>
      {active ? (
        <Ongoing />
      ) : (
        <>
          {log ? (
            <WalkForm now={now} back={() => setLog(false)} />
          ) : (
            <Setup quiet={quiet} onWalk={() => setLog(true)} />
          )}
          <Ongoing />
          <TodayMoves now={now} />
        </>
      )}
    </Lake>
  )
}
