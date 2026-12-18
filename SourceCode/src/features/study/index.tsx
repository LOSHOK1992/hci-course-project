import { StudyTools } from './StudyTools'
import { timeConflict, conflictMessage } from '../../domain/selectors/conflicts'
import { ConflictLink } from '../../ui/ConflictLink'
import { Fatigue } from './Fatigue'
import { FatigueHistory } from '../../ui/Feedback'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Armchair,
  ScanFace,
  Bell,
  BellOff,
  BookOpen,
  Check,
  Clock3,
  Coffee,
  Footprints,
  Moon,
  Pause,
  PencilLine,
  Play,
  Square,
  Undo2,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import {
  currentActivity,
  currentReminder,
  currentStudy,
  prefersQuiet,
  selectAvatarView,
  studySeconds,
} from '../../domain/selectors'
import { elapsed, timeOf, timerText } from '../../domain/time'
import type { StudyCommand } from '../../domain/commands'
import type { StudyBreak, StudySession as Session } from '../../domain/model'
import { RestSound } from '../../ui/Session'
import { labels, Missing, Ongoing, ConfirmButton } from '../../ui/common'
import { CampusHeader, Companion } from '../../ui/Campus'
import { useLaunch } from '../../ui/useLaunch'
import { BeforeFeeling, FeedbackPrompt, SwitchNote } from '../../ui/Feedback'
import campus from '../../ui/Campus.module.css'
import styles from './Study.module.css'

const Posture = lazy(() => import('./Posture'))

function PostureEntry() {
  const [open, setOpen] = useState(false)
  if (open)
    return (
      <Suspense fallback={<p role="status">正在打开坐姿提示…</p>}>
        <Posture close={() => setOpen(false)} />
      </Suspense>
    )
  return (
    <button className={styles.posture} onClick={() => setOpen(true)} aria-label="坐姿提示">
      <ScanFace size={20} />
      坐姿提示 <small>可选 · 开启前先了解相机用途</small>
    </button>
  )
}

function Desk({ now, children, session }: { now: number; children: ReactNode; session?: Session }) {
  const { place, state } = useApp()
  const running = state.runtime.activeRef?.kind === 'study'
  const quiet = prefersQuiet(state, place, now)
  return (
    <div className={campus.page}>
      <CampusHeader title="学习" now={now} />
      <section className={campus.hero} data-scene="desk">
        <div className={campus.copy}>
          <span className={campus.chip}>
            <BookOpen size={16} />
            {session
              ? running
                ? '本次学习'
                : '已暂停'
              : place === 'library'
                ? '南理工 · 图书馆'
                : '南理工 · 图书馆窗景'}
            {quiet && ' · 安静'}
          </span>
          {session ? (
            <>
              <strong className={campus.time} role="timer">
                {timerText(studySeconds(state, session, now))}
              </strong>
              <h2 className={styles.task} title={session.title}>
                {session.title}
              </h2>
            </>
          ) : (
            <>
              <h2>开始一段学习</h2>
              <p>{quiet ? '安静自习，书签会提醒你休息。' : '专注一会儿，记得抬头看看窗外。'}</p>
            </>
          )}
        </div>
        <Companion pose="study" />
      </section>
      {children}
    </div>
  )
}

export function Study() {
  const { state } = useApp()
  const { id } = useParams()
  const now = useNow()
  const study = currentStudy(state)
  if (id && (!study || study.id !== id)) return <Missing to="/study" />
  if (currentActivity(state))
    return (
      <Desk now={now}>
        <Ongoing />
      </Desk>
    )
  return (
    <Desk now={now} session={study}>
      {(!study || state.runtime.activeRef?.kind === 'study') && <PostureEntry />}
      {!study ? (
        <StudyStart />
      ) : id ? (
        <StudySession study={study} now={now} />
      ) : (
        <Navigate replace to={'/study/' + study.id} />
      )}
    </Desk>
  )
}

function StudyStart() {
  const { state, send } = useApp()
  const navigate = useNavigate()
  const [minutes, setMinutes] = useState(String(state.preferences.intervalSec / 60))
  const [custom, setCustom] = useState(![25, 45, 50].includes(Number(minutes)))
  return (
    <>
      <form
        className={styles.card}
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const id = send({
            type: 'startStudy',
            title: String(data.get('title')),
            intervalSec: Number(minutes) * 60,
            seated: data.has('seated'),
          })
          navigate('/study/s-' + id)
        }}
      >
        <div className={styles.pair}>
          <label>
            <span className={styles.label}>
              <PencilLine size={19} />
              学习任务<small>选填</small>
            </span>
            <input
              aria-label="学习任务"
              name="title"
              maxLength={80}
              placeholder="例如，复习数据结构的图论部分"
            />
          </label>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="interval">
              <Bell size={19} />
              休息提醒间隔（分钟）
            </label>
            <div className={styles.presets}>
              {[25, 45, 50].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={!custom && Number(minutes) === n}
                  onClick={() => {
                    setCustom(false)
                    setMinutes(String(n))
                  }}
                >
                  {n}
                </button>
              ))}
              <input
                id="interval"
                name="interval"

                type="number"
                min="1"
                max="180"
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
        <div className={styles.bottom}>
          <label className={styles.seat}>
            <input name="seated" type="checkbox" />
            <span>
              我正坐着<small>同时记录这段久坐时间</small>
            </span>
          </label>
          <button className={styles.start}>
            <Play size={18} fill="currentColor" />
            开始学习
          </button>
        </div>
      </form>
      <StudyTools />
      <FatigueHistory />
    </>
  )
}

function Backfill({ entry }: { entry: StudyBreak }) {
  const { state, send } = useApp()
  const pending = state.runtime.pendingUndo
  const edited = state.activities.find(
    (a) => a.id === pending?.activityId && a.revision !== pending?.activityRevision,
  )
  const limit = Math.floor(((entry.windowEnd ?? entry.windowStart) - entry.windowStart) / 60000)
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        send({
          type: 'backfillWalk',
          breakId: entry.id,
          seconds: Number(new FormData(e.currentTarget).get('minutes')) * 60,
        })
      }}
    >
      <h2 role="status">
        <Check size={20} />
        已记 1 次间歇{entry.deductSec !== null && ' · 步行 ' + timerText(entry.deductSec)}
      </h2>
      {!edited && limit > 0 && (
        <>
          <label>
            实际步行分钟数
            <input
              name="minutes"
              type="number"
              aria-describedby="walk-window"
              min="0"
              max={limit}
              placeholder={'最多 ' + limit + ' 分钟'}
              required
            />
          </label>
          <small id="walk-window">
            离开时段 {timeOf(entry.windowStart)} – {timeOf(entry.windowEnd ?? entry.windowStart)} ·
            最多补记 {limit} 分钟
          </small>
        </>
      )}
      <div className={styles.actions}>
        {!edited && limit > 0 && <button>补时长</button>}
        {edited ? (
          <ConfirmButton
            label="撤销间歇"
            message={
              '将同时撤销 ' +
              timeOf(entry.windowStart) +
              ' – ' +
              timeOf(entry.windowEnd ?? entry.windowStart) +
              ' 的步行记录' +
              (edited.name ? '「' + edited.name + '」' : '') +
              ' ' +
              timerText(edited.actualSec ?? 0) +
              '、关联感受和 1 次学习间歇，恢复学习计时与原提醒。'
            }
            confirm={() =>
              send({ type: 'undoBreak', breakId: entry.id, confirmedRevision: edited.revision })
            }
          />
        ) : (
          <button
            type="button"
            className="secondary"
            onClick={() => send({ type: 'undoBreak', breakId: entry.id })}
          >
            <Undo2 size={17} />
            撤销间歇
          </button>
        )}
      </div>
    </form>
  )
}

type Choice = Extract<StudyCommand, { type: 'respondReminder' }>['choice']
function Reminder({ open }: { open: () => void }) {
  const { state, send, place } = useApp()
  const now = useNow()
  const reminder = currentReminder(state)
  const [expanded, setExpanded] = useState(false)
  if (!reminder) return null
  const conflict =
    reminder.hiddenAt !== undefined
      ? timeConflict(
          state,
          reminder.hiddenAt,
          reminder.returnedAt ?? reminder.dueAt,
          Math.max(state.savedAt, now),
        )
      : undefined
  const respond = (choice: Choice) =>
    send({ type: 'respondReminder', reminderId: reminder.id, choice, place })
  if (reminder.state === 'deferred')
    return (
      <div className={styles.folded}>
        <span>书签已夹好</span>
        <button onClick={open}>这题做完了</button>
      </div>
    )
  if (!expanded && reminder.hiddenAt === undefined)
    return (
      <div className={styles.folded}>
        <span>
          <Bell size={15} /> 有空时歇一会
        </span>
        <button onClick={() => setExpanded(true)}>查看选择</button>
      </div>
    )
  return (
    <section className={styles.card} data-bookmark>
      {reminder.hiddenAt !== undefined ? (
        <>
          <h2 role="status">刚才休息过吗？</h2>
          <p>看纸质资料也算学习，离屏时间由你确认。</p>
          <div className={styles.actions}>
            {conflict && (
              <div role="alert">
                {conflictMessage(conflict)}
                <ConflictLink conflict={conflict} />
              </div>
            )}
            <button disabled={!!conflict} onClick={() => respond('walked')}>
              起身走了走
            </button>
            <button
              className="secondary"
              onClick={() => {
                setExpanded(false)
                respond('studying')
              }}
            >
              还在学习
            </button>
            <button className={styles.text} onClick={() => respond('skip')}>
              跳过
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 role="status">到休息时间啦</h2>
          <button className={styles.text} onClick={() => setExpanded(false)}>
            收起提醒
          </button>
          <p>抬头看看远处，回来接着做这题。</p>
          <div className={styles.actions}>
            <button onClick={open}>现在休息</button>
            <button className="secondary" onClick={() => respond('defer')}>
              做完这题
            </button>
            <button className={styles.text} onClick={() => respond('later')}>
              <Clock3 size={16} />5 分钟后
            </button>
            <button className={styles.text} onClick={() => respond('mute')}>
              <BellOff size={16} />
              本次静音
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function Note({
  study,
  choosing,
  onContinue,
  marked,
}: {
  study: Session
  choosing: boolean
  marked: boolean
  onContinue: () => void
}) {
  const { send, place } = useApp()
  const location = useLocation()
  const launch = useLaunch()
  const [before, setBefore] = useState<string>()
  const [minutes, setMinutes] = useState(3)
  const [far, setFar] = useState(false)
  return (
    <section className={styles.card} data-bookmark={marked}>
      {choosing && <h2>想怎么休息？</h2>}
      <label>
        <span className={styles.label}>
          <PencilLine size={18} />
          进度便签
        </span>
        <input
          value={study.note}
          maxLength={200}
          onChange={(e) => send({ type: 'saveNote', studyId: study.id, note: e.target.value })}
          placeholder="回来后从哪里继续？"
        />
      </label>
      <details className={styles.options} open={choosing}>
        <summary>
          短休设置 · {far ? '远眺' : '闭眼短休'} · {minutes} 分钟
        </summary>
        <div className={styles.presets} role="group" aria-label="休息方式">
          <button aria-pressed={!far} onClick={() => setFar(false)}>
            闭眼短休
          </button>
          <button aria-pressed={far} onClick={() => setFar(true)}>
            远眺
          </button>
        </div>
        <div className={styles.presets} role="group" aria-label="短休时长">
          {[1, 3, 5].map((n) => (
            <button key={n} aria-pressed={minutes === n} onClick={() => setMinutes(n)}>
              {n} 分钟
            </button>
          ))}
        </div>
        <RestSound />
      </details>
      {!location.state?.feedbackId && <SwitchNote place={place} />}
      <BeforeFeeling value={before} onChange={setBefore} />
      <div className={styles.actions}>
        <button
          className={choosing ? '' : 'secondary'}
          onClick={() => launch('break', minutes, before, { name: far ? '远眺' : '闭眼短休' })}
        >
          <Coffee size={18} />
          {far ? '远眺' : '离屏短休'} {minutes} 分钟
        </button>
        <Link className="button secondary" to="/move" state={{ before }}>
          <Footprints size={18} />
          走一走
        </Link>
      </div>
      <div className={styles.links}>
        <Link to="/move/routes" state={{ before }}>
          <Footprints size={16} />
          校园步行
        </Link>
        <Link to="/wind-down">
          <Moon size={16} />
          明天继续
        </Link>
        {choosing && (
          <button className={styles.text} onClick={onContinue}>
            继续学习
          </button>
        )}
      </div>
    </section>
  )
}

function StudySession({ study, now }: { study: Session; now: number }) {
  const id = study.id
  const location = useLocation()
  const { state, send } = useApp()
  const navigate = useNavigate()
  const reminder = currentReminder(state)
  const [openId, setOpenId] = useState<string>()
  const entry = state.breaks.find((b) => b.id === state.runtime.pendingUndo?.breakId)
  const seated = study.seatedSpans.at(-1)
  const running = state.runtime.activeRef?.kind === 'study'
  const view = selectAvatarView(state, now)
  const due = !!reminder && running && !view.muted && view.reminder !== 'none'
  const choosing = due && openId === reminder.id
  const breaks = new Set(state.breaks.filter((b) => b.studyId === study.id).map((b) => b.id))
  const history = state.activities.filter(
    (a) => a.status === 'confirmed' && a.breakId && breaks.has(a.breakId),
  )
  const note = (
    <Note
      key={study.id}
      study={study}
      choosing={choosing}
      marked={choosing || !due || reminder.state === 'deferred'}
      onContinue={() => {
        if (reminder) send({ type: 'respondReminder', reminderId: reminder.id, choice: 'skip' })
      }}
    />
  )
  return (
    <>
      {choosing ? note : due && <Reminder key={reminder.id} open={() => setOpenId(reminder.id)} />}
      {entry && <Backfill key={entry.id} entry={entry} />}
      <div className={choosing ? undefined : styles.pair}>
        <section className={styles.card}>
          {!running ? (
            <h2>
              <Pause size={18} />
              已暂停
            </h2>
          ) : view.muted ? (
            <h2>
              <BellOff size={18} />
              夜间静音中
            </h2>
          ) : reminder?.state === 'muted' ? (
            <div className={styles.links}>
              <span>本次已静音</span>
              <button
                className={styles.text}
                onClick={() => send({ type: 'restoreReminder', studyId: id })}
              >
                恢复提醒
              </button>
            </div>
          ) : (
            <h2>
              <Bell size={18} />
              {due || !reminder ? '学习计时中' : '下次提醒 ' + timeOf(reminder.dueAt)}
            </h2>
          )}
          {!running && study.note && <p className={styles.resume}>接着做 · {study.note}</p>}
          <div className={styles.actions}>
            <button
              onClick={() => {
                send({ type: running ? 'pauseStudy' : 'resumeStudy', studyId: id })
                if (location.state?.feedbackId) navigate(location.pathname, { replace: true })
              }}
            >
              {running ? (
                <>
                  <Pause size={17} />
                  暂停学习
                </>
              ) : (
                <>
                  <Play size={17} />
                  继续学习
                </>
              )}
            </button>
            <button
              className="secondary"
              onClick={() => {
                send({ type: 'endStudy', studyId: id })
                navigate('/today', { state: { completedStudy: id } })
              }}
            >
              <Square size={16} />
              结束学习
            </button>
          </div>
          {running && (
            <button
              className={styles.text}
              onClick={() => send({ type: 'toggleSeat', studyId: id })}
            >
              <Armchair size={18} />
              {seated?.end === null
                ? '本段坐着 ' + timerText(elapsed([seated], now)) + ' · 已起身'
                : '我正坐着'}
            </button>
          )}
          {running && <Fatigue studyId={id} />}
        </section>
        {!running && <FeedbackPrompt />}
        {!choosing && note}
      </div>
      <StudyTools session={study} />
      <FatigueHistory studyId={id} />
      {history.length > 0 && (
        <section className={styles.card}>
          <h2>本次学习的间歇</h2>
          {history.map((a) => (
            <Link key={a.id} to={'/records/' + a.id}>
              {timeOf(a.endedAt ?? a.createdAt)} · {labels[a.kind]}
              {a.name && ' · ' + a.name} ·{' '}
              {state.checkIns.find((c) => c.activityId === a.id && c.phase === 'after')?.answer ??
                '查看记录'}
            </Link>
          ))}
        </section>
      )}
    </>
  )
}
