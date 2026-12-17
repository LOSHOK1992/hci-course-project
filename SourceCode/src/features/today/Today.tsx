import { useMemo, useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ChevronRight, Sprout } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { activePath, dailySummary } from '../../domain/selectors'
import { dayKey, timeOf, timerText } from '../../domain/time'
import { Hero } from './Advice'
import { Footprints } from './Overview'
import { labels } from '../../ui/common'
import { CampusHeader } from '../../ui/Campus'
import campus from '../../ui/Campus.module.css'
import book from './art/book.svg'
import shoe from './art/shoe.svg'
import moon from './art/moon.svg'
import styles from './Today.module.css'
import { FeedbackPrompt, feelings } from '../../ui/Feedback'

type Summary = ReturnType<typeof dailySummary>
const shortcuts = [
  { to: '/study', title: '专注学习', art: book },
  { to: '/move', title: '动一动', art: shoe },
  { to: '/rest', title: '休息一下', art: moon },
]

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
  const [info, setInfo] = useState(false)
  const [more, setMore] = useState(false)
  const visible = more || (!!current?.answer && feelings.indexOf(current.answer) >= 4)
  return (
    <section className={styles.box}>
      <div className={styles.bar}>
        <h2>现在感觉如何？</h2>
        {current ? (
          <button className={styles.tag} aria-expanded={info} onClick={() => setInfo(!info)}>
            已记录 · {timeOf(current.recordedAt)}
          </button>
        ) : (
          <small className={styles.tag}>可选</small>
        )}
      </div>
      {current && info && (
        <p className={styles.explain}>
          {dayKey(current.recordedAt)} · 本人填写 · {current.answer}
          。直接选择可修改今天的状态，活动前后感受单独保存。
        </p>
      )}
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
  const { state: origin } = useLocation()
  const returned = origin?.panel === 'recent' && origin.action === 'updated'
  const rowRef = useRef<HTMLAnchorElement>(null)
  const [more, setMore] = useState(!!returned)
  useEffect(() => {
    if (returned) rowRef.current?.scrollIntoView?.({ block: 'center' })
  }, [returned])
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
        <Link
          className={styles.record}
          state={{ panel: 'recent' }}
          ref={returned && origin.recordId === row.id ? rowRef : null}
          data-updated={returned && origin.recordId === row.id}
          key={row.id}
          to={row.to}
        >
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
          <Footprints summary={summary} now={now} />
          <RecordsList summary={summary} now={now} />
        </div>
      </div>
    </div>
  )
}
