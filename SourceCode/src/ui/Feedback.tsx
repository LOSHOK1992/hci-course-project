import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  CircleHelp,
  Frown,
  HeartPulse,
  Meh,
  PencilLine,
  RefreshCw,
  Smile,
} from 'lucide-react'
import { useApp, useNow } from '../app/state'
import type { Activity, CheckIn, Place } from '../domain/model'
import { dayKey, timeOf } from '../domain/time'
import { pendingSwitch } from '../domain/selectors'
import { labels, placeNames } from './common'
import styles from './Feedback.module.css'

export const feelings = [
  '状态不错',
  '眼睛累',
  '想动一动',
  '有点紧张',
  '身体疲惫',
  '精力充沛',
  '情绪低落',
  '不确定',
]
const outcomes = ['舒服些了', '没变化', '更累了', '不确定']
const icons = [Smile, Meh, Frown, CircleHelp]

export function Choices({
  options,
  selected,
  group,
  after = false,
  value,
  choose,
}: {
  options?: readonly string[]
  selected?: readonly string[]
  group?: string
  after?: boolean
  value?: string | null
  choose: (answer: string) => void
}) {
  return (
    <div
      role="group"
      aria-label={group ?? (after ? '活动后的感受' : '活动前的感受')}
      className={styles.options}
    >
      {(options ?? (after ? outcomes : feelings)).map((answer, index) => {
        const Icon = after ? icons[index] : undefined
        return (
          <button
            type="button"
            key={answer}
            aria-pressed={selected ? selected.includes(answer) : value === answer}
            onClick={() => choose(answer)}
          >
            {Icon && <Icon size={19} aria-hidden="true" />}
            {answer}
          </button>
        )
      })}
    </div>
  )
}
export function FatigueHistory({ studyId }: { studyId?: string }) {
  const { state } = useApp()
  const rows = state.checkIns.filter((c) => c.studyId && (!studyId || c.studyId === studyId))
  if (!rows.length) return null
  return (
    <details className={styles.history}>
      <summary>学习自评 · {rows.length} 条</summary>
      {rows.map((row) => {
        const study = state.studies.find((s) => s.id === row.studyId)
        const after =
          row.activityId &&
          state.checkIns.find((c) => c.activityId === row.activityId && c.phase === 'after')
        return (
          <p key={row.id}>
            <time>
              {dayKey(row.recordedAt).slice(5)} {timeOf(row.recordedAt)}
            </time>{' '}
            · {!studyId && study?.title + ' · '}
            {row.answer}
            {after && ' → ' + after.answer}
          </p>
        )
      })}
    </details>
  )
}

export function BeforeFeeling({
  value,
  onChange,
}: {
  value?: string
  onChange: (value?: string) => void
}) {
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) panel.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open])
  return (
    <div className={styles.before} ref={panel} data-feelings>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <HeartPulse size={18} /> 开始前的感受
        <span>{value || '选填'}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <>
          <Choices
            value={value}
            choose={(answer) => {
              onChange(answer)
              setOpen(false)
            }}
          />
          {value && (
            <button type="button" className={styles.link} onClick={() => onChange()}>
              清除选择
            </button>
          )}
        </>
      )}
    </div>
  )
}

const scene = (place?: Place) => (place ? placeNames[place] : '未选择地点')
export function SwitchNote({ place }: { place?: Place }) {
  const { state, send } = useApp()
  const next = pendingSwitch(state, place, useNow())
  if (!next) return null
  return (
    <div className={styles.change} data-feelings>
      <p>
        {scene(place)} · 上次{labels[next.activity.kind]}后你选了「下次换一种」，这次试试
        {labels[next.kind]}。在此场景完成下一次计时活动后恢复默认。
      </p>
      <button
        type="button"
        className={styles.link}
        onClick={() => send({ type: 'tryAnother', activityId: next.activity.id, enabled: false })}
      >
        撤回选择
      </button>
    </div>
  )
}

function PhaseRow({ label, entry, edit }: { label: string; entry?: CheckIn; edit: () => void }) {
  return (
    <button
      className={styles.phase}
      type="button"
      aria-label={(entry ? '修改' : '补记') + label + '感受'}
      onClick={edit}
    >
      <span>
        {label}{' '}
        {entry && (
          <time>
            {dayKey(entry.recordedAt).slice(5)} {timeOf(entry.recordedAt)}
          </time>
        )}
      </span>
      <b>
        {entry?.answer ?? '未填写'} <PencilLine size={14} />
      </b>
    </button>
  )
}

export function ActivityFeedback({
  activity,
  dismiss,
}: {
  activity: Activity
  dismiss?: () => void
}) {
  const { state, send } = useApp()
  const [editing, setEditing] = useState<'before' | 'after'>()
  const find = (phase: CheckIn['phase']) =>
    state.checkIns.find((c) => c.activityId === activity.id && c.phase === phase)
  const before = find('before')
  const after = find('after')
  const panel = useRef<HTMLElement>(null)
  const prompt = !!dismiss
  useEffect(() => {
    if (prompt) panel.current?.scrollIntoView?.({ block: 'nearest' })
  }, [prompt, editing, after?.id, after?.tryAnother])
  const phase = editing ?? 'after'
  const current = find(phase)
  function save(answer: string | null) {
    send({ type: 'checkIn', phase, activityId: activity.id, answer })
    setEditing(undefined)
  }
  return (
    <section ref={panel} className={styles.card} aria-label="活动感受" data-kind={activity.kind}>
      <div className={styles.bar}>
        <h2>
          <HeartPulse size={21} />
          {labels[activity.kind]}
          {dismiss ? '已记录' : '感受'}
        </h2>
        {dismiss && (
          <button type="button" className={styles.link} onClick={dismiss}>
            {after ? '收起' : '跳过'}
          </button>
        )}
      </div>
      <div className={styles.pair}>
        <PhaseRow label="开始前" entry={before} edit={() => setEditing('before')} />
        {after && <PhaseRow label="结束后" entry={after} edit={() => setEditing('after')} />}
      </div>
      {editing || !after ? (
        <>
          <p>
            {phase === 'before' ? '回想一下，开始前感觉怎么样？' : '和开始前相比，现在感觉怎么样？'}{' '}
            <small>选填</small>
          </p>
          <Choices after={phase === 'after'} value={current?.answer} choose={save} />
          {editing && (
            <div className={styles.bar}>
              <button type="button" className={styles.link} onClick={() => setEditing(undefined)}>
                取消
              </button>
              {current && (
                <button type="button" className={styles.link} onClick={() => save(null)}>
                  删除{phase === 'before' ? '开始前' : '结束后'}感受
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={styles.bar}>
            <span className={styles.saved} role="status">
              <Check size={17} />
              已记录「{after.answer}」
            </span>
            {!after.tryAnother && (
              <button
                className={styles.swap}
                type="button"
                onClick={() => send({ type: 'tryAnother', activityId: activity.id, enabled: true })}
              >
                <RefreshCw size={15} />
                下次换一种
              </button>
            )}
          </div>
          {after.tryAnother && <SwitchNote place={activity.place} />}
        </>
      )}
    </section>
  )
}

// Keep the optional prompt on the return page. Only the answers live in the snapshot.
export function FeedbackPrompt() {
  const { state } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const activity = state.activities.find(
    (a) => a.id === location.state?.feedbackId && a.status === 'confirmed',
  )
  if (!activity || state.runtime.activeRef) return null
  return (
    <ActivityFeedback
      key={activity.id}
      activity={activity}
      dismiss={() => navigate(location.pathname + location.search, { replace: true })}
    />
  )
}
