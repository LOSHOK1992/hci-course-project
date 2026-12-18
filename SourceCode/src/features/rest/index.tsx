import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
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
import { overlappingSleep, validSleepPoint } from '../../domain/rules/rest'
import { relaxAnswers, type SleepRecord } from '../../domain/model'
import { Missing, Ongoing } from '../../ui/common'
import { RestSound } from '../../ui/Session'
import { useLaunch } from '../../ui/useLaunch'
import { BeforeFeeling } from '../../ui/Feedback'
import { DeleteRecord, useRecordReturn } from '../../ui/RecordActions'
import { SoundEntry } from './SoundPlayer'
import { MorningCard } from '../../ui/Morning'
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
  const [fixed, setFixed] = useState(false)
  const [wake, setWake] = useState(() => timeOf(now + 20 * 60000))
  const deadline = nextTime(now, wake)
  const valid = fixed
    ? deadline > now && deadline - now <= 180 * 60000
    : Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 180
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        if (valid)
          launch(
            'nap',
            fixed ? Math.ceil((deadline - now) / 60000) : Number(minutes),
            before,
            fixed ? { deadline } : undefined,
          )
      }}
    >
      <div className={styles.switches}>
        <button type="button" aria-pressed={!fixed} onClick={() => setFixed(false)}>
          按时长
        </button>
        <button type="button" aria-pressed={fixed} onClick={() => setFixed(true)}>
          按起身时间
        </button>
      </div>
      {fixed ? (
        <>
          <label>
            最晚起身时间
            <input type="time" required value={wake} onChange={(e) => setWake(e.target.value)} />
          </label>
          {valid ? (
            <p className={styles.note}>{when(now, deadline)} 到点，不暂停或延长。</p>
          ) : (
            <p role="alert">请选择未来 3 小时内的起身时间。</p>
          )}
        </>
      ) : (
        <>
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
        </>
      )}
      <RestSound />
      <BeforeFeeling value={before} onChange={setBefore} />
      <div className={styles.bottom}>
        <p>仅在页面前台提示，锁屏请另设系统闹钟。</p>
        <button className={styles.primary} disabled={!valid}>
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

function SleepWeek({ now }: { now: number }) {
  const { state } = useApp()
  const [offset, setOffset] = useState(0)
  const end = now - offset * 7 * day
  const dates = Array.from({ length: 7 }, (_, i) => dayKey(end - (6 - i) * day))
  return (
    <section className={styles.card} aria-label="睡眠周视图">
      <div className={styles.line}>
        <h2>睡眠周视图</h2>
        <Link className={styles.back} to={'/rest/rhythm?end=' + dayKey(end)}>
          作息规律 <ChevronRight size={17} />
        </Link>
        <small>
          {dates[0]} 至 {dates[6]}
        </small>
      </div>
      <div className={styles.week}>
        {dates.map((date) => {
          const rows = state.sleep.filter((r) => dayKey(r.awakeAt) === date)
          const minutes = rows.reduce((sum, r) => sum + (r.awakeAt - r.asleepAt) / 60000, 0)
          return (
            <div key={date}>
              <b>
                {rows.length
                  ? Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0')
                  : '—'}
              </b>
              <div className={styles.rail}>
                <span style={{ height: Math.min(100, (minutes / 720) * 100) + '%' }} />
              </div>
              <small>{date.slice(5).replace('-', '/')}</small>
            </div>
          )
        })}
      </div>
      <div className={styles.line}>
        <button className="secondary" onClick={() => setOffset(offset + 1)}>
          前七天
        </button>
        <button className="secondary" disabled={!offset} onClick={() => setOffset(offset - 1)}>
          后七天
        </button>
      </div>
      <p>按醒来日汇总，单位为小时和分钟。横线表示没有记录，不含午休。</p>
    </section>
  )
}
function CloseSchedule() {
  const { state, send } = useApp()
  const time = state.preferences.closeTime
  return (
    <details className={styles.card}>
      <summary>睡前收尾提醒 · {time || '未设置'}</summary>
      <div className={styles.line}>
        <label>
          每日收尾时间
          <input
            type="time"
            value={time ?? ''}
            onChange={(e) =>
              send({ type: 'preferences', patch: { closeTime: e.target.value || undefined } })
            }
          />
        </label>
        {time && (
          <button
            className="secondary"
            onClick={() => send({ type: 'preferences', patch: { closeTime: undefined } })}
          >
            关闭收尾提醒
          </button>
        )}
      </div>
      <p>到点在应用内提示，收尾后当日不再提示。</p>
    </details>
  )
}
function RelaxHistory() {
  const { state, send } = useApp()
  if (!state.relaxations.length) return null
  return (
    <details className={styles.card}>
      <summary>睡前放松感受 · {state.relaxations.length} 次</summary>
      <p>可在醒来后补填。这里只记录放松体验，实际睡眠另行填写。</p>
      {state.relaxations.map((r) => (
        <div key={r.id}>
          <p>
            {dayKey(r.createdAt)} {timeOf(r.createdAt)} · {r.routine} · {r.answer ?? '未填写'}
          </p>
          <div className="row" role="group" aria-label="放松后的感受">
            {relaxAnswers.map((a) => (
              <button
                className={r.answer === a ? styles.primary : 'secondary'}
                key={a}
                aria-pressed={r.answer === a}
                onClick={() => send({ type: 'relaxFeedback', id: r.id, answer: a })}
              >
                {a}
              </button>
            ))}
            {r.answer && (
              <button
                className="secondary"
                onClick={() => send({ type: 'relaxFeedback', id: r.id })}
              >
                清除感受
              </button>
            )}
          </div>
        </div>
      ))}
    </details>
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
            <small>{state.sleepDraft ? '继续填写睡眠草稿' : '核对入睡和醒来时间'}</small>
          </span>
          <ChevronRight size={18} />
        </Link>
      </div>
      {!activity && (
        <Link className={styles.breathe} to="/rest/breathe">
          <span>呼吸引导</span>
          <small>{currentStudy(state) ? '练完可确认间歇' : '先试一个周期'}</small>
          <ChevronRight size={18} />
        </Link>
      )}
      <SoundEntry />
      <CloseSchedule />
      <MorningCard date={dayKey(now)} />
      <RelaxHistory />
      <SleepWeek now={now} />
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
  const origin = useLocation().state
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
          {last.note && !last.archived && <p className={styles.note}>明天继续 · {last.note}</p>}
          {origin?.relaxed && <p role="status">放松已完成，可在休息页补填感受。</p>}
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
              suggestionId: origin?.suggestionId,
              note: String(data.get('note')),
              quietUntil: nextTime(services.clock.now(), time),
            })
            navigate(
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'relax'
                ? '/rest/relax'
                : '/today',
            )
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
            <button value="relax" className="secondary">
              收尾并放松
            </button>
          </div>
        </form>
      )}
      {quiet && !currentActivity(state) && !study && (
        <Link className={styles.breathe} to="/rest/relax">
          <span>安静放松</span>
          <small>简短引导、呼吸或环境音</small>
          <ChevronRight size={18} />
        </Link>
      )}
      {quiet && <SoundEntry />}
      {quiet && !currentActivity(state) && (
        <Link className={styles.breathe} to="/rest/breathe" state={{ windDown: true }}>
          呼吸引导 · 静音放松
          <ChevronRight size={18} />
        </Link>
      )}
      <Back />
    </RestScene>
  )
}

export function Sleep() {
  const { state } = useApp()
  const [params] = useSearchParams()
  const id = params.get('id')
  const origin = useLocation().state
  const record = state.sleep.find((s) => s.id === id)
  if (id && !record) return <Missing to="/rest" />
  return <SleepForm key={id ?? origin?.date ?? 'new'} record={record} />
}

function SleepForm({ record }: { record?: SleepRecord }) {
  const { state, send } = useApp()
  const now = useNow()
  const back = useRecordReturn()
  const navigate = useNavigate()
  const origin = useLocation().state
  const requested = campusTime(origin?.date + 'T07:00')
  const dated =
    (origin?.panel === 'trends' || origin?.panel === 'rhythm') && Number.isFinite(requested)
  const initialDay = dated ? requested : now
  const draft = !record && !dated ? state.sleepDraft : undefined
  const [from, setFrom] = useState(() =>
    record
      ? localInput(record.asleepAt)
      : draft
        ? draft.asleepAt !== undefined
          ? localInput(draft.asleepAt)
          : ''
        : dayKey(initialDay - day) + 'T23:00',
  )
  const [to, setTo] = useState(() =>
    record
      ? localInput(record.awakeAt)
      : draft
        ? draft.awakeAt !== undefined
          ? localInput(draft.awakeAt)
          : ''
        : dayKey(initialDay) + 'T07:00',
  )
  const start = campusTime(from)
  const end = campusTime(to)
  const mins = (end - start) / 60000
  const validStart = validSleepPoint(start, now)
  const validEnd = validSleepPoint(end, now)
  const overlap =
    mins > 0 && validStart && validEnd ? overlappingSleep(state, start, end, record?.id) : undefined
  const error =
    (from && !validStart) || (to && !validEnd)
      ? '入睡和醒来时间不能晚于现在，请核对日期和时间。'
      : !from || !to
        ? record || state.sleepDraft
          ? '请补全入睡和醒来时间。'
          : '请补全入睡和醒来时间，或先暂存一个时间点。'
        : !(mins > 0)
          ? '请核对日期，醒来时间需要晚于入睡时间。'
          : overlap
            ? '与已有作息重叠，请核对时间。'
            : ''
  return (
    <RestScene
      now={now}
      title="记录睡眠"
      morning
      heading={
        record
          ? '核对这次睡眠'
          : dated
            ? '补记 ' + dayKey(initialDay).slice(5) + ' 醒来的睡眠'
            : draft
              ? '继续填写睡眠草稿'
              : '昨晚睡得怎么样？'
      }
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
        <div className={styles.switches}>
          <button
            type="button"
            onClick={() => setFrom(dayKey(now - day) + 'T' + (from.slice(11) || '23:00'))}
          >
            昨晚入睡
          </button>
          <button
            type="button"
            onClick={() => setTo(dayKey(now) + 'T' + (to.slice(11) || '07:00'))}
          >
            今天醒来
          </button>
        </div>
        {dated && !record && state.sleepDraft && (
          <div className={styles.line}>
            <p>正在补记所选日期。另有一份睡眠草稿，补记其他时段不会清除它。</p>
            <Link to="/sleep">继续填写睡眠草稿</Link>
          </div>
        )}
        {draft && (
          <div className={styles.line}>
            已载入草稿，尚未计入睡眠
            <button
              type="button"
              className="secondary"
              onClick={() => {
                send({ type: 'saveDraft' })
                setFrom(dayKey(now - day) + 'T23:00')
                setTo(dayKey(now) + 'T07:00')
              }}
            >
              清除草稿
            </button>
          </div>
        )}
        <div className={styles.fields}>
          <label>
            <span>
              <MoonStar size={18} />
              入睡时间
            </span>
            <input
              type="datetime-local"
              required
              max={localInput(now)}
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
              max={localInput(now)}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        {!record && !state.sleepDraft && (
          <div className={styles.switches}>
            <button
              type="button"
              disabled={!validStart}
              onClick={() => {
                send({ type: 'saveDraft', asleepAt: start })
                navigate('/rest')
              }}
            >
              只暂存入睡时间
            </button>
            <button
              type="button"
              disabled={!validEnd}
              onClick={() => {
                send({ type: 'saveDraft', awakeAt: end })
                navigate('/rest')
              }}
            >
              只暂存醒来时间
            </button>
          </div>
        )}
        {error ? (
          <div role="alert">
            {error}
            {overlap && (
              <Link className={styles.entry} state={origin} to={'/sleep?id=' + overlap.id}>
                修改 {dayKey(overlap.asleepAt).slice(5)} {timeOf(overlap.asleepAt)} –{' '}
                {dayKey(overlap.awakeAt).slice(5)} {timeOf(overlap.awakeAt)}
                <ChevronRight size={17} />
              </Link>
            )}
          </div>
        ) : (
          <div className={styles.summary} role="status">
            <small>
              {dayKey(start)} {timeOf(start)} → {dayKey(end)} {timeOf(end)}
            </small>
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
      {origin?.panel === 'rhythm' ? (
        <Link to={'/rest/rhythm' + origin.search}>返回作息规律</Link>
      ) : origin?.panel === 'trends' ? (
        <Link to={'/today/trends' + origin.search}>返回健康趋势</Link>
      ) : (
        <Back />
      )}
    </RestScene>
  )
}
