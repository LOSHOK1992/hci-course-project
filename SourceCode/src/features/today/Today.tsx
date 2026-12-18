import { useMemo, useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ChevronRight, Sprout, CalendarDays } from 'lucide-react'
import growth from './Growth.module.css'
import { useApp, useNow } from '../../app/state'
import { activePath, dailySummary, studySeconds, unverifiedReturns } from '../../domain/selectors'
import { dayKey, timeOf, timerText } from '../../domain/time'
import { MorningCard } from '../../ui/Morning'
import { Hero } from './Advice'
import { Footprints, UnverifiedBreaks } from './Overview'
import { ConfirmButton, labels } from '../../ui/common'
import { CampusHeader } from '../../ui/Campus'
import campus from '../../ui/Campus.module.css'
import book from './art/book.svg'
import shoe from './art/shoe.svg'
import moon from './art/moon.svg'
import styles from './Today.module.css'
import { FatigueHistory, FeedbackPrompt, feelings } from '../../ui/Feedback'

type Summary = ReturnType<typeof dailySummary>
const shortcuts = [
  { to: '/study', title: '专注学习', art: book },
  { to: '/move', title: '动一动', art: shoe },
  { to: '/rest', title: '休息一下', art: moon },
]

function StudySummary() {
  const { state } = useApp()
  const { state: origin } = useLocation()
  const navigate = useNavigate()
  const study = state.studies.find((v) => v.id === origin?.completedStudy)
  if (!study?.endedAt) return null
  const breaks = state.breaks.filter((b) => b.studyId === study.id && b.confirmedAt !== null)
  return (
    <section className={styles.box} role="status">
      <div className={styles.bar}>
        <h2>本次学习小结</h2>
        <button className={styles.add} onClick={() => navigate('/today', { replace: true })}>
          收起小结
        </button>
      </div>
      <p>
        {study.title} · 净学习 {timerText(studySeconds(state, study, study.endedAt))} · 已确认间歇{' '}
        {breaks.length} 次
      </p>
      <UnverifiedBreaks
        intervals={unverifiedReturns(state).filter((r) => r.studyId === study.id)}
      />
      {study.note && <p>离开前的进度 · {study.note}</p>}
      <FatigueHistory studyId={study.id} />
    </section>
  )
}
function ProgressNote({ now }: { now: number }) {
  const { state, send } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const last = state.windDowns[0]
  if (!last || activePath(state)) return null
  const previous = state.studies.find((v) => v.id === last.studyId)
  const undoable =
    last.quietUntil > now &&
    !state.studies.some((v) => v.startedAt >= last.closedAt && v.id !== last.studyId)
  const continued = previous && state.studies.some((v) => v.previousId === previous.id)
  const note = !continued && !last.archived && last.note.trim()
  if (!undoable && !note && (!previous || continued)) return null
  return (
    <section className={styles.box}>
      {note && editing ? (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            send({
              type: 'editWindNote',
              windDownId: last.id,
              note: String(new FormData(e.currentTarget).get('note')),
              archived: false,
            })
            setEditing(false)
          }}
        >
          <label>
            明天的便签
            <input name="note" maxLength={200} required defaultValue={last.note} />
          </label>
          <div className="row">
            <button>保存便签</button>
            <button type="button" className="secondary" onClick={() => setEditing(false)}>
              取消修改
            </button>
          </div>
        </form>
      ) : (
        <>
          {note ? (
            <p className={styles.progress}>
              {previous ? '上次进度' : '给明天的便签'} · {last.note}
            </p>
          ) : (
            previous && !continued && <p>上次任务 · {previous.title}</p>
          )}
          <div className="row">
            {previous && !continued && (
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
            )}
            {note && (
              <>
                <button className="secondary" onClick={() => setEditing(true)}>
                  修改便签
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    send({
                      type: 'editWindNote',
                      windDownId: last.id,
                      note: last.note,
                      archived: true,
                    })
                  }
                >
                  归档便签
                </button>
              </>
            )}
            {undoable && (
              <ConfirmButton
                label="撤销收尾"
                message={
                  previous
                    ? '恢复提醒并重新打开原学习任务。计时保持暂停，收尾便签将撤回。'
                    : '恢复提醒并撤回这次收尾便签。'
                }
                confirm={() => {
                  send({ type: 'undoClose', windDownId: last.id })
                  if (previous) navigate('/study/' + previous.id)
                }}
              />
            )}
          </div>
        </>
      )}
    </section>
  )
}

function Feelings({ summary, date }: { summary: Summary; date: string }) {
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
      <MorningCard date={date} compact />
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
      name: [labels[a.kind], a.name].filter(Boolean).join(' · '),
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
      <StudySummary />
      {state.stress.some((row) => row.shared && dayKey(row.createdAt) === dayKey(now)) && (
        <section className={styles.box}>
          <h2>今天有点学习压力</h2>
          <p>你选择在这里展示这条状态。具体原因仅在学习页可见。</p>
          <Link to="/study">回到学习页管理</Link>
        </section>
      )}
      <ProgressNote now={now} />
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
          <Feelings summary={summary} date={dayKey(now)} />
        </div>
        <div className={styles.stack}>
          <Footprints summary={summary} now={now} />
          <RecordsList summary={summary} now={now} />
        </div>
      </div>
      <div className={growth.links}>
        <Link to="/today/habits">
          <Sprout />
          <span>
            <b>{state.habits.length ? '我的健康习惯' : '培养一个习惯'}</b>
            <small>点亮日历，收集小成就</small>
          </span>
          <ChevronRight size={18} />
        </Link>
        <Link to="/today/weekly">
          <CalendarDays />
          <span>
            <b>每周健康回顾</b>
            <small>回看建议与感受，调整偏好</small>
          </span>
          <ChevronRight size={18} />
        </Link>
      </div>
    </div>
  )
}
