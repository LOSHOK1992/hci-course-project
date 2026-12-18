import { Link } from 'react-router-dom'
import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { activePath, currentActivity, currentStudy, selectAvatarView } from '../domain/selectors'
import { timerText } from '../domain/time'
import { useApp, useNow } from '../app/state'
import type { Activity } from '../domain/model'
import type { AvatarPort } from '../ports'

export const labels: Record<Activity['kind'], string> = {
  walk: '步行',
  run: '跑步',
  ball: '球类',
  other: '自由活动',
  reach: '体感 · 抬手触达',
  break: '离屏短休',
  nap: '午休',
  breathing: '呼吸练习',
  stretch: '肩颈放松',
}
export const placeNames = { library: '图书馆', classroom: '教学楼', dorm: '宿舍', outdoor: '户外' }
export function Page({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <header>
        <h1>{title}</h1>
        {aside}
      </header>
      {children}
    </>
  )
}
export function TimerCard({
  title,
  seconds,
  children,
}: {
  title: string
  seconds: number
  children?: ReactNode
}) {
  return (
    <section className="panel timer">
      <h2>{title}</h2>
      <strong role="timer">{timerText(seconds)}</strong>
      {children}
    </section>
  )
}
export function Jump({
  to,
  title,
  detail,
  icon: Icon,
  tone = 'mint',
}: {
  to: string
  title: string
  detail: string
  icon: LucideIcon
  tone?: string
}) {
  return (
    <Link className="jump" to={to}>
      <span className={'icon ' + tone}>
        <Icon size={23} />
      </span>
      <span>
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      <ChevronRight size={18} />
    </Link>
  )
}
export function Ongoing() {
  const { state } = useApp()
  const path = activePath(state)
  const activity = currentActivity(state)
  const study = currentStudy(state)
  if (!path) return null
  return (
    <Link to={path} className="notice">
      {activity ? labels[activity.kind] : study?.title} ·{' '}
      {state.runtime.activeRef ? '返回当前活动' : '学习已暂停，返回任务'}
      <ChevronRight size={18} />
    </Link>
  )
}
export function Missing({ to }: { to: string }) {
  return (
    <Page title="记录已变更">
      <Link className="button" to={to}>
        返回
      </Link>
    </Page>
  )
}
export function ConfirmButton({
  label,
  message,
  confirm,
}: {
  label: string
  message: string
  confirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" className="secondary" onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} aria-label={label}>
        <h2>{label}</h2>
        <p>{message}</p>
        <div className="row">
          <button type="button" className="secondary" onClick={() => dialog.current?.close()}>
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              dialog.current?.close()
              confirm()
            }}
          >
            确认{label}
          </button>
        </div>
      </dialog>
    </>
  )
}
type AvatarProps = { pose?: 'study' | 'move' | 'sleepPrep' | 'idle' }
export function AvatarSlot({ pose }: AvatarProps) {
  const { state } = useApp()
  const enabled = state.preferences.showAvatar
  return enabled ? <ActiveAvatar pose={pose} /> : null
}
function ActiveAvatar({ pose }: AvatarProps) {
  const { services, state } = useApp()
  const now = useNow()
  const target = useRef<HTMLDivElement>(null)
  const instance = useRef<ReturnType<AvatarPort['mount']> | null>(null)
  const view = selectAvatarView(state, now)
  const { muted, reducedMotion } = view
  const activity = pose ?? view.activity
  const reminder =
    !muted && activity === 'study' && view.activity === 'study' ? view.reminder : 'none'
  useEffect(() => {
    if (!target.current) return
    const next = { activity, reminder, muted, reducedMotion }
    if (!instance.current) instance.current = services.avatar.mount(target.current, next)
    else instance.current.update(next)
  }, [services, activity, reminder, muted, reducedMotion])
  useEffect(
    () => () => {
      instance.current?.dispose()
      instance.current = null
    },
    [services],
  )
  return <div ref={target} aria-hidden="true" />
}
