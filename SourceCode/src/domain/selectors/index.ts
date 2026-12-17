import type { Activity, Snapshot, StudySession } from '../model'
import type { AvatarView, ContextHint } from '../../ports'
import { dayKey, elapsed } from '../time'

export function currentStudy(s: Snapshot) {
  const { activeRef, suspendedStudyId } = s.runtime
  const id = activeRef?.kind === 'study' ? activeRef.id : suspendedStudyId
  return s.studies.find((v) => v.id === id)
}
export function currentActivity(s: Snapshot) {
  const ref = s.runtime.activeRef
  return ref?.kind === 'activity' ? s.activities.find((v) => v.id === ref.id) : undefined
}
export function currentReminder(s: Snapshot) {
  const study = currentStudy(s)
  return s.reminders.find((r) => r.studyId === study?.id && r.state !== 'handled')
}
export function studySeconds(s: Snapshot, study: StudySession, now: number) {
  const deductions = s.breaks
    .filter((b) => b.studyId === study.id && b.mode === 'backfill')
    .reduce((sum, b) => sum + (b.deductSec ?? 0), 0)
  return Math.max(0, elapsed(study.runningSpans, now) - deductions)
}
export const isMove = (a: Pick<Activity, 'kind'>) => a.kind !== 'nap' && a.kind !== 'break'
export function dailySummary(s: Snapshot, now: number) {
  const day = dayKey(now)
  const activities = s.activities.filter(
    (a) => a.status === 'confirmed' && dayKey(a.endedAt ?? a.createdAt) === day,
  )
  const movement = activities.filter(isMove)
  const sleep = s.sleep.filter((v) => dayKey(v.awakeAt) === day)
  const feedback = s.checkIns.find((v) => dayKey(v.recordedAt) === day)
  return {
    activities,
    movement,
    moveSec: movement.reduce((n, a) => n + (a.actualSec ?? 0), 0),
    breakCount: s.breaks.filter((b) => b.confirmedAt !== null && dayKey(b.confirmedAt) === day)
      .length,
    sleep,
    sleepSec: sleep.reduce((n, v) => n + (v.awakeAt - v.asleepAt) / 1000, 0),
    feedback,
  }
}
export function selectAvatarView(s: Snapshot, now: number): AvatarView {
  const a = currentActivity(s)
  const r = currentReminder(s)
  const muted = (s.windDowns[0]?.quietUntil ?? 0) > now
  return {
    activity: a
      ? isMove(a)
        ? 'move'
        : a.kind === 'nap'
          ? 'nap'
          : 'break'
      : s.runtime.activeRef?.kind === 'study'
        ? 'study'
        : muted
          ? 'sleepPrep'
          : 'idle',
    reminder:
      r?.state === 'deferred'
        ? 'deferred'
        : r?.state === 'scheduled' && now >= r.dueAt
          ? 'due'
          : 'none',
    muted,
    reducedMotion: s.preferences.reducedMotion,
  }
}
export function resolveHint(manual: ContextHint | null, other: ContextHint | null, now: number) {
  return [manual, other].find((h) => h && h.observedAt <= now && h.expiresAt > now) ?? null
}
export function activePath(s: Snapshot) {
  const a = currentActivity(s)
  const study = currentStudy(s)
  if (a) return '/' + (isMove(a) ? 'move' : a.kind) + '/' + a.id
  if (study) return '/study/' + study.id
  return null
}
