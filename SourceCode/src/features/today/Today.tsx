import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, ChevronRight, Moon, Plus, Sprout, Sun } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import {
  activePath,
  currentActivity,
  currentStudy,
  pendingSwitch,
  dailySummary,
  prefersQuiet,
  selectAvatarView,
  studySeconds,
} from '../../domain/selectors'
import type { Place, Snapshot } from '../../domain/model'
import { dayKey, dayTitle, timeOf, timerText, elapsed } from '../../domain/time'
import { labels } from '../../ui/common'
import { useLaunch } from '../../ui/useLaunch'
import { CampusHeader, Companion } from '../../ui/Campus'
import campus from '../../ui/Campus.module.css'
import book from './art/book.svg'
import shoe from './art/shoe.svg'
import moon from './art/moon.svg'
import styles from './Today.module.css'
import { FeedbackPrompt, feelings, SwitchNote } from '../../ui/Feedback'

type Summary = ReturnType<typeof dailySummary>
const shortcuts = [
  { to: '/study', title: '专注学习', art: book },
  { to: '/move', title: '动一动', art: shoe },
  { to: '/rest', title: '休息一下', art: moon },
]

type Prompt = { title: string; message: string; cta: string; to: string; reason?: string }

function getPrompt(
  state: Snapshot,
  now: number,
  place: Place | undefined,
  answer: string | null | undefined,
): Prompt {
  const path = activePath(state)
  const activity = currentActivity(state)
  const study = currentStudy(state)
  const view = selectAvatarView(state, now)
  if (path && activity) {
    const seconds = elapsed(activity.runningSpans, now)
    if (activity.kind === 'break' && activity.plannedSec !== null && seconds >= activity.plannedSec)
      return {
        title: '离屏短休已到点',
        message: '回去确认休息记录，或再休息一分钟。',
        cta: '返回活动',
        to: path,
      }
    return {
      title: labels[activity.kind] + (activity.status === 'paused' ? '已暂停' : '中'),
      message: '已计时 ' + timerText(seconds),
      cta: '返回活动',
      to: path,
    }
  }
  if (path && study) {
    const running = state.runtime.activeRef?.kind === 'study'
    const due = running && !view.muted && view.reminder === 'due'
    return {
      title: due ? '有空时，歇一会儿' : (running ? '学习中 · ' : '已暂停 · ') + study.title,
      message: due
        ? '已学习 ' + Math.floor(studySeconds(state, study, now) / 60) + ' 分钟，做完这题再休息吧。'
        : study.note || '本次学习 ' + timerText(studySeconds(state, study, now)),
      cta: '返回学习',
      to: path,
    }
  }
  const last = state.windDowns[0]
  if (view.muted && last)
    return {
      title: '今晚，好好休息',
      message: '提醒已静音至 ' + timeOf(last.quietUntil) + '，醒来再补记作息。',
      cta: '记录睡眠',
      to: '/sleep',
    }
  const next = pendingSwitch(state, place)
  if (next)
    return {
      title: '这次，换个方式吧',
      message:
        next.kind === 'break'
          ? '放下屏幕，歇 3 分钟再回来。'
          : next.kind === 'walk'
            ? '去接杯水，顺路走一小段。'
            : '留出一点空间，在桌旁舒展一下。',
      cta: next.kind === 'break' ? '离屏短休' : next.kind === 'walk' ? '去走走' : '去活动',
      to: next.kind === 'break' ? '/break' : '/move',
      reason: next.check.id,
    }
  const quiet = prefersQuiet(state, place)
  if (answer === '眼睛累' || answer === '有点紧张' || answer === '身体疲惫' || quiet) {
    const reason =
      answer === '眼睛累'
        ? '你刚记录了眼睛累，试试暂时离开屏幕。'
        : answer === '有点紧张' || answer === '身体疲惫'
          ? '你刚记录了' + answer + '，给自己留一点安静时间。'
          : '你选择了图书馆，已设置优先安静活动。'
    return {
      title: answer === '眼睛累' ? '让眼睛休息一会儿' : '给自己一点空闲',
      message: '放下屏幕，歇 3 分钟再回来。',
      cta: '离屏短休',
      to: '/break',
      reason,
    }
  }
  if (answer === '想动一动' || place === 'dorm') {
    return {
      title: '起来活动一下吧',
      message: '用几分钟动一动，换换心情。',
      cta: '去运动',
      to: '/move',
      reason: answer === '想动一动' ? '你刚选择了想动一动。' : '你选择了宿舍，可以试试原地活动。',
    }
  }
  const hour = Number(timeOf(now).slice(0, 2))
  const greeting = hour < 6 ? '夜深了' : hour < 12 ? '上午好' : hour < 18 ? '下午好' : '晚上好'
  return hour >= 22 || hour < 6
    ? {
        title: greeting + '，准备休息了吗？',
        message: '留一句进度，明天再接着来。',
        cta: '睡前收尾',
        to: '/wind-down',
      }
    : {
        title: answer === '状态不错' ? '状态不错呀！' : greeting + '，今天怎么样？',
        message: state.preferences.showAvatar
          ? '和杉团去水杉林下走走吧。'
          : '课间有空吗？出去走走吧。',
        cta: '去走走',
        to: '/move',
      }
}

function Hero({ now, answer }: { now: number; answer?: string | null }) {
  const { state, place } = useApp()
  const launch = useLaunch()
  const [why, setWhy] = useState('')
  const [carry, setCarry] = useState<string>()
  const prompt = getPrompt(state, now, place, answer)
  const view = selectAvatarView(state, now)
  const hour = Number(timeOf(now).slice(0, 2))
  const night = view.muted || view.activity === 'nap' || hour >= 20 || hour < 6
  const shown = !!prompt.reason && why === prompt.reason
  return (
    <>
      <section className={campus.hero} data-night={night} data-scene="garden" aria-label="当前状态">
        <div className={campus.copy}>
          <span className={campus.chip}>
            {night ? <Moon size={16} /> : <Sun size={16} />}{' '}
            <span className={campus.mobileDate}>{dayTitle(now).replace('星期', ' · 周')} · </span>
            南理工 · 和平园
          </span>
          <h2>{prompt.title}</h2>
          <p>{prompt.message}</p>
          <div className={styles.actions}>
            {prompt.to === '/break' ? (
              <button
                className={styles.cta}
                onClick={() => launch('break', 3, carry === answer ? carry : undefined)}
              >
                {prompt.cta}
                <ArrowRight size={17} />
              </button>
            ) : (
              <Link className={styles.cta} to={prompt.to}>
                {prompt.cta}
                <ArrowRight size={17} />
              </Link>
            )}
            {prompt.reason && (
              <button
                className={styles.reason}
                aria-expanded={shown}
                onClick={() => setWhy(shown ? '' : (prompt.reason ?? ''))}
              >
                为什么推荐
              </button>
            )}
          </div>
        </div>
        <Companion />
      </section>
      {prompt.to === '/break' && answer && (
        <label className={styles.carry}>
          <input
            type="checkbox"
            checked={carry === answer}
            onChange={(e) => setCarry(e.target.checked ? answer : undefined)}
          />
          将「{answer}」记为这次短休前的感受
        </label>
      )}
      {shown &&
        (pendingSwitch(state, place)?.check.id === prompt.reason ? (
          <SwitchNote place={place} />
        ) : (
          <p className={styles.explain} role="status">
            {prompt.reason} 修改场景或感受即可调整。
          </p>
        ))}
    </>
  )
}

function ProgressNote() {
  const { state, send } = useApp()
  const navigate = useNavigate()
  const last = state.windDowns[0]
  if (
    !last ||
    (!last.studyId && !last.note.trim()) ||
    activePath(state) ||
    (last.studyId && state.studies.some((study) => study.previousId === last.studyId))
  )
    return null
  const previous = state.studies.find((v) => v.id === last.studyId)
  if (!previous)
    return (
      <div className={styles.note}>
        <span className={styles.progress}>给明天的便签 · {last.note}</span>
      </div>
    )
  return (
    <div className={styles.note}>
      <span className={styles.progress}>上次进度 · {last.note || previous.title}</span>
      <button
        onClick={() => {
          const id = send({
            type: 'startStudy',
            title: previous.title,
            previousId: previous.id,
            intervalSec: state.preferences.intervalSec,
            seated: false,
          })
          navigate('/study/s-' + id)
        }}
      >
        继续上次任务
      </button>
    </div>
  )
}

function Feelings({ summary }: { summary: Summary }) {
  const { send } = useApp()
  const current = summary.feedback
  const [more, setMore] = useState(false)
  const visible = more || (!!current?.answer && feelings.indexOf(current.answer) >= 4)
  return (
    <section className={styles.box}>
      <div className={styles.bar}>
        <h2>现在感觉如何？</h2>
        <small role="status" className={styles.tag}>
          {current ? '已记录 · ' + timeOf(current.recordedAt) : '可选'}
        </small>
      </div>
      <div className={styles.moods}>
        {feelings.slice(0, visible ? undefined : 4).map((answer) => (
          <button
            key={answer}
            aria-pressed={current?.answer === answer}
            onClick={() => {
              if (current?.answer !== answer) send({ type: 'checkIn', phase: 'daily', answer })
            }}
          >
            {answer}
          </button>
        ))}
      </div>
      <div className={styles.feelingActions}>
        {(!current?.answer || feelings.indexOf(current.answer) < 4) && (
          <button className={styles.add} aria-expanded={visible} onClick={() => setMore(!more)}>
            {visible ? '收起' : '更多感受'}
          </button>
        )}
        {current && (
          <button
            className={styles.add}
            onClick={() => send({ type: 'checkIn', phase: 'daily', answer: null })}
          >
            清除今日自评
          </button>
        )}
      </div>
    </section>
  )
}

function BreakDetails({ breaks }: Pick<Summary, 'breaks'>) {
  const { state } = useApp()
  return (
    <section className={styles.breaks} aria-label="今日学习间歇">
      <h3>今日学习间歇</h3>
      {breaks.map((entry) => {
        const study = state.studies.find((s) => s.id === entry.studyId)
        const activities = state.activities.filter(
          (a) => a.breakId === entry.id && a.status === 'confirmed',
        )
        return (
          <article key={entry.id}>
            <b>{study?.title ?? '学习任务'}</b>
            <p>
              {dayKey(entry.windowStart)} · {timeOf(entry.windowStart)} 开始
              {entry.mode === 'backfill' && ' · 返回后补记'}
            </p>
            {activities.map((a) => (
              <p key={a.id}>
                {labels[a.kind]} · {a.actualSec === null ? '时长待补' : timerText(a.actualSec)}
                {' · '}
                {a.source === 'manual'
                  ? '本人填写'
                  : a.source === 'pose'
                    ? '识别后确认'
                    : '应用计时'}
                {a.corrected && ' · 本人修正'}
                {state.checkIns.find((c) => c.activityId === a.id && c.phase === 'after')
                  ?.answer && <Link to={'/records/' + a.id}> · 查看感受</Link>}
              </p>
            ))}
          </article>
        )
      })}
    </section>
  )
}

function Footprints({ summary }: { summary: Summary }) {
  const [expanded, setExpanded] = useState(false)
  const sleep = summary.sleep[0]
  const minutes = Math.floor(summary.sleepSec / 60)
  const known = summary.movement.some((v) => v.actualSec !== null)
  const pending = (
    <span aria-label="待记录" className={styles.pending}>
      —
    </span>
  )
  return (
    <section className={styles.box}>
      <div className={styles.bar}>
        <h2>今天的足迹</h2>
        <Link className={styles.add} to="/sleep">
          <Plus size={15} />
          补记睡眠
        </Link>
      </div>
      <div className={styles.stats}>
        {summary.breakCount ? (
          <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <span>
              <span className={styles.bloom} aria-hidden="true" />
              <strong>{summary.breakCount}</strong> 次
            </span>
            <small>
              学习间歇
              <ChevronDown size={14} aria-hidden="true" />
            </small>
          </button>
        ) : (
          <Link to="/study">
            {pending}
            <small>学习间歇</small>
          </Link>
        )}
        <Link to="/move">
          {known ? (
            <span>
              <strong>{Math.round(summary.moveSec / 60)}</strong> 分钟
            </span>
          ) : (
            pending
          )}
          <small>运动时长</small>
        </Link>
        <Link to={sleep ? '/sleep?id=' + sleep.id : '/sleep'}>
          {sleep ? (
            <span className={styles.sleep}>
              <strong>{Math.floor(minutes / 60)}</strong>小时<strong>{minutes % 60}</strong>分
            </span>
          ) : (
            pending
          )}
          <small>昨夜睡眠</small>
        </Link>
      </div>
      {expanded && summary.breakCount > 0 && <BreakDetails breaks={summary.breaks} />}
    </section>
  )
}

function PastFeedback({ now }: { now: number }) {
  const { state } = useApp()
  const day = dayKey(now)
  const previous = useMemo(() => {
    const answered = new Set(state.checkIns.map((c) => c.activityId))
    return state.activities
      .filter((a) => a.status === 'confirmed' && answered.has(a.id))
      .map((activity) => ({ activity, at: activity.endedAt ?? activity.createdAt }))
      .filter(({ at }) => dayKey(at) < day)
      .sort((a, b) => b.at - a.at)
  }, [day, state.activities, state.checkIns])
  if (!previous.length) return null
  return (
    <details className={styles.past}>
      <summary>过往活动感受 · {previous.length} 条</summary>
      {previous.map(({ activity, at }) => (
        <Link key={activity.id} className={styles.record} to={'/records/' + activity.id}>
          <time>
            {dayKey(at)} {timeOf(at)}
          </time>
          <b>{labels[activity.kind]}</b>
          <ChevronRight size={16} />
        </Link>
      ))}
    </details>
  )
}

function RecordsList({ summary, now }: { summary: Summary; now: number }) {
  const { state } = useApp()
  const rows = [
    ...summary.activities.map((a) => ({
      id: a.id,
      to: '/records/' + a.id,
      at: a.endedAt ?? a.createdAt,
      name: labels[a.kind],
      duration: a.actualSec,
    })),
    ...summary.sleep.map((s) => ({
      id: s.id,
      to: '/sleep?id=' + s.id,
      at: s.awakeAt,
      name: '夜间睡眠',
      duration: (s.awakeAt - s.asleepAt) / 1000,
    })),
  ].sort((a, b) => b.at - a.at)
  const [more, setMore] = useState(false)
  return (
    <section className={styles.box}>
      <div className={styles.bar}>
        <h2>最近记录</h2>
        {rows.length > 3 && (
          <button className={styles.add} onClick={() => setMore(!more)} aria-expanded={more}>
            {more ? '收起' : '查看全部'}
          </button>
        )}
      </div>
      {rows.length === 0 && (
        <p className={styles.empty}>
          <Sprout size={23} />
          {state.activities.length || state.sleep.length
            ? '今天的活动记录会留在这里。'
            : '完成第一次活动，足迹会留在这里。'}
        </p>
      )}
      {rows.slice(0, more ? undefined : 3).map((row) => (
        <Link className={styles.record} key={row.id} to={row.to}>
          <time>{timeOf(row.at)}</time>
          <b>{row.name}</b>
          <span>{row.duration === null ? '时长待补' : timerText(row.duration)}</span>
          <ChevronRight size={16} />
        </Link>
      ))}
      <PastFeedback now={now} />
    </section>
  )
}

export function Today() {
  const { state } = useApp()
  const now = useNow()
  const summary = dailySummary(state, now)
  return (
    <div className={campus.page}>
      <CampusHeader now={now} title="今天" />
      <Hero now={now} answer={summary.feedback?.answer} />
      <FeedbackPrompt />
      <ProgressNote />
      <div className={styles.columns}>
        <div className={styles.stack}>
          <div className={styles.quick} role="group" aria-label="快速开始">
            {shortcuts.map(({ to, title, art }) => (
              <Link key={to} to={to}>
                <img src={art} alt="" />
                {title}
              </Link>
            ))}
          </div>
          <Feelings summary={summary} />
        </div>
        <div className={styles.stack}>
          <Footprints summary={summary} />
          <RecordsList summary={summary} now={now} />
        </div>
      </div>
    </div>
  )
}
