import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlarmClock,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Clock3,
  MoonStar,
  PencilLine,
  Play,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy, dailySummary } from '../../domain/selectors'
import { campusTime, dayKey, localInput, timeOf, timerText } from '../../domain/time'
import { overlappingSleep } from '../../domain/rules/rest'
import type { SleepRecord } from '../../domain/model'
import { Missing, Ongoing } from '../../ui/common'
import { useLaunch } from '../../ui/useLaunch'
import { BeforeFeeling } from '../../ui/Feedback'
import { DeleteRecord, useRecordReturn } from '../../ui/RecordActions'
import { RestScene } from '../../ui/RestScene'
import styles from '../../ui/RestScene.module.css'
import lamp from './lamp.svg'
import sun from './sun.svg'

const day = 86400000
function when(now: number, at: number) {
  return (dayKey(at) === dayKey(now) ? '今天 ' : '明天 ') + timeOf(at)
}

function NapSetup({ now }: { now: number }) {
  const launch = useLaunch()
  const [before, setBefore] = useState<string>()
  const [minutes, setMinutes] = useState('20')
  const [custom, setCustom] = useState(false)
  const valid = Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 180
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) launch('nap', Number(minutes), before)
      }}
    >
      <div className={styles.line}>
        <label htmlFor="minutes">
          <AlarmClock size={19} />
          午休时长（分钟）
        </label>
        <small>
          {valid
            ? '预计 ' + when(now, now + Number(minutes) * 60000) + ' 结束'
            : '请输入 1–180 分钟'}
        </small>
      </div>
      <div className={styles.presets}>
        {[15, 20, 30].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={!custom && minutes === String(n)}
            onClick={() => {
              setMinutes(String(n))
              setCustom(false)
            }}
          >
            {n}
          </button>
        ))}
        <input
          type="number"
          name="minutes"
          id="minutes"
          min="1"
          max="180"
          inputMode="numeric"
          placeholder="自定义"
          required={custom}
          value={custom ? minutes : ''}
          onChange={(e) => {
            setCustom(true)
            setMinutes(e.target.value)
          }}
        />
      </div>
      <BeforeFeeling value={before} onChange={setBefore} />
      <div className={styles.bottom}>
        <p>仅在页面前台提示，锁屏请另设系统闹钟。</p>
        <button className={styles.primary}>
          <Play size={17} fill="currentColor" />
          开始午休
        </button>
      </div>
    </form>
  )
}

function QuietStatus({ now }: { now: number }) {
  const { state, send } = useApp()
  const last = state.windDowns[0]
  if (!last || last.quietUntil <= now) return null
  return (
    <section className={styles.quiet}>
      <span>
        <BellOff size={17} />
        已静音至{when(now, last.quietUntil)}
      </span>
      <button onClick={() => send({ type: 'endQuiet', windDownId: last.id })}>恢复提醒</button>
    </section>
  )
}

export function Rest() {
  const { state } = useApp()
  const now = useNow()
  const activity = currentActivity(state)
  const last = state.windDowns[0]
  const quiet = last && last.quietUntil > now
  const summary = dailySummary(state, now)
  const naps = summary.activities.filter((a) => a.kind === 'nap')
  const hour = Number(timeOf(now).slice(0, 2))
  const title = quiet ? '好好休息吧' : hour >= 20 || hour < 6 ? '准备睡了吗？' : '歇一会儿吧'
  if (activity?.kind === 'nap') return <Navigate replace to={'/nap/' + activity.id} />
  return (
    <RestScene now={now} title="休息" heading={title}>
      <QuietStatus now={now} />
      <Ongoing />
      {!activity && <NapSetup now={now} />}
      <div className={styles.links}>
        <Link to="/wind-down">
          <img alt="" src={lamp} />
          <span>
            <b>睡前收尾</b>
            <small>留便签，暂停提醒</small>
          </span>
          <ChevronRight size={18} />
        </Link>
        <Link to="/sleep">
          <img alt="" src={sun} />
          <span>
            <b>记录睡眠</b>
            <small>核对入睡和醒来时间</small>
          </span>
          <ChevronRight size={18} />
        </Link>
      </div>
      {(naps.length > 0 || state.sleep.length > 0) && (
        <section className={styles.card}>
          <h2>休息记录</h2>
          {naps.map((a) => (
            <Link key={a.id} className={styles.entry} to={'/records/' + a.id}>
              <span>今天 · 午休</span>
              <b>{timerText(a.actualSec ?? 0)}</b>
              <ChevronRight size={17} />
            </Link>
          ))}
          {state.sleep
            .slice()
            .sort((a, b) => b.awakeAt - a.awakeAt)
            .slice(0, 5)
            .map((s) => (
              <Link className={styles.entry} key={s.id} to={'/sleep?id=' + s.id}>
                <span>{dayKey(s.awakeAt).slice(5)} · 夜间睡眠</span>
                <b>{timerText((s.awakeAt - s.asleepAt) / 1000)}</b>
                <ChevronRight size={17} />
              </Link>
            ))}
        </section>
      )}
    </RestScene>
  )
}

function Back() {
  return (
    <Link to="/rest" className={styles.back}>
      <ArrowLeft size={17} />
      返回休息
    </Link>
  )
}

function nextTime(now: number, time: string) {
  const at = campusTime(dayKey(now) + 'T' + time)
  return at <= now ? at + day : at
}

export function WindDown() {
  const { state, send, services } = useApp()
  const now = useNow()
  const navigate = useNavigate()
  const study = currentStudy(state)
  const last = state.windDowns[0]
  const quiet = last && last.quietUntil > now
  const [time, setTime] = useState('07:00')
  const until = nextTime(now, time)
  return (
    <RestScene title="睡前收尾" heading={quiet ? '夜间静音中' : '给明天留句话'} now={now}>
      <QuietStatus now={now} />
      {currentActivity(state) ? (
        <>
          <p>请先结束当前活动，再进行睡前收尾。</p>
          <Ongoing />
        </>
      ) : quiet ? (
        <div className={styles.card}>
          {last.note && <p className={styles.note}>明天继续 · {last.note}</p>}
          <p>醒来后，别忘了记录实际睡眠时间。</p>
          <Link className={styles.primary} to="/sleep">
            记录睡眠
          </Link>
        </div>
      ) : (
        <form
          className={styles.card}
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            send({
              type: 'closeDay',
              note: String(data.get('note')),
              quietUntil: nextTime(services.clock.now(), time),
            })
            navigate('/today')
          }}
        >
          <div className={styles.fields}>
            <label>
              <span>
                <PencilLine size={18} />
                留一句给明天
              </span>
              <input
                name="note"
                maxLength={200}
                defaultValue={study?.note}
                placeholder="选填，例如，接着核对图 3"
              />
            </label>
            <label>
              <span>
                <Bell size={18} />
                恢复提醒时间
              </span>
              <input
                type="time"
                name="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
          </div>
          {Number.isFinite(until) && (
            <p className={styles.note}>应用提醒将静音至{when(now, until)}，可在休息页提前恢复。</p>
          )}
          <div className={styles.bottom}>
            <p>{study ? '收尾会结束当前学习。' : ''}实际睡眠时间请在醒来后补记。</p>
            <button className={styles.primary}>
              <MoonStar size={18} />
              结束今天
            </button>
          </div>
        </form>
      )}
      <Back />
    </RestScene>
  )
}

export function Sleep() {
  const { state } = useApp()
  const [params] = useSearchParams()
  const id = params.get('id')
  const record = state.sleep.find((s) => s.id === id)
  if (id && !record) return <Missing to="/rest" />
  return <SleepForm key={id} record={record} />
}

function SleepForm({ record }: { record?: SleepRecord }) {
  const { state, send } = useApp()
  const now = useNow()
  const back = useRecordReturn()
  const [from, setFrom] = useState(() =>
    record ? localInput(record.asleepAt) : dayKey(now - day) + 'T23:00',
  )
  const [to, setTo] = useState(() => (record ? localInput(record.awakeAt) : dayKey(now) + 'T07:00'))
  const start = campusTime(from)
  const end = campusTime(to)
  const mins = (end - start) / 60000
  const overlap = mins > 0 ? overlappingSleep(state, start, end, record?.id) : undefined
  const error = !(mins > 0)
    ? '请核对日期，醒来时间需要晚于入睡时间。'
    : overlap
      ? '与已有作息重叠，请核对时间。'
      : ''
  return (
    <RestScene
      now={now}
      title="记录睡眠"
      morning
      heading={record ? '核对这次睡眠' : '昨晚睡得怎么样？'}
    >
      <form
        className={styles.card}
        onSubmit={(e) => {
          e.preventDefault()
          if (error) return
          const id = send({
            type: 'saveSleep',
            asleepAt: start,
            awakeAt: end,
            recordId: record?.id,
          })
          back(record?.id ?? 'sleep-' + id, 'updated')
        }}
      >
        <div className={styles.fields}>
          <label>
            <span>
              <MoonStar size={18} />
              入睡时间
            </span>
            <input
              type="datetime-local"
              required
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            <span>
              <AlarmClock size={18} />
              醒来时间
            </span>
            <input
              type="datetime-local"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        {error ? (
          <div role="alert">
            {error}
            {overlap && (
              <Link className={styles.entry} to={'/sleep?id=' + overlap.id}>
                修改 {dayKey(overlap.asleepAt).slice(5)} {timeOf(overlap.asleepAt)} –{' '}
                {dayKey(overlap.awakeAt).slice(5)} {timeOf(overlap.awakeAt)}
                <ChevronRight size={17} />
              </Link>
            )}
          </div>
        ) : (
          <div className={styles.summary} role="status">
            <Clock3 size={20} />
            <b>
              共 {Math.floor(mins / 60)} 小时 {mins % 60} 分钟
            </b>
            <span>计入 {dayKey(end)}</span>
          </div>
        )}
        <div className={styles.bottom}>
          <p>请按实际作息核对日期和时间，午休单独记录。</p>
          <button className={styles.primary} disabled={!!error}>
            <Check size={18} />
            保存作息
          </button>
        </div>
      </form>
      {record && <DeleteRecord record={record} />}
      <Back />
    </RestScene>
  )
}
