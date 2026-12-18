import type { Activity, Place, Snapshot, StudySession } from '../model'
import type { AvatarView, ContextHint } from '../../ports'
import { campusTime, dayKey, elapsed } from '../time'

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
export const isMove = (a: Pick<Activity, 'kind'>) =>
  a.kind !== 'nap' && a.kind !== 'break' && a.kind !== 'breathing' && a.kind !== 'stretch'
export function durationInfo(a: Activity) {
  // Older clients marked the entire timed activity as manual when a count was typed.
  const original = a.runningSpans.length ? elapsed(a.runningSpans, a.endedAt ?? a.createdAt) : null
  const timed = a.source === 'timer' || original !== null
  const changed =
    a.durationCorrected ?? (a.corrected && (original === null || a.actualSec !== original))
  return { original, timed, changed }
}
export function activeTrial(s: Snapshot, place: Place | undefined, now: number) {
  return s.quietTrials.find((t) => t.place === place && t.start <= now && now < t.end)
}
export function prefersQuiet(s: Snapshot, place: Place | undefined, now = s.savedAt) {
  return (
    place !== undefined &&
    (s.preferences.quietPlaces.includes(place) || !!activeTrial(s, place, now))
  )
}

export function pendingSwitch(s: Snapshot, place: Place | undefined, now = s.savedAt) {
  for (const check of s.checkIns) {
    if (!check.tryAnother || check.phase !== 'after') continue
    const activity = s.activities.find((a) => a.id === check.activityId && a.status === 'confirmed')
    if (activity && activity.place === place) {
      const quiet = place === 'dorm' || prefersQuiet(s, place, now)
      const kind =
        activity.kind === 'nap'
          ? 'break'
          : activity.kind === 'walk'
            ? 'other'
            : activity.kind === 'other'
              ? quiet
                ? 'break'
                : 'walk'
              : quiet
                ? 'other'
                : 'walk'
      return { check, activity, kind } as const
    }
  }
}

export function unverifiedReturns(s: Snapshot) {
  return s.reminders.flatMap((r) =>
    r.hiddenAt === undefined
      ? []
      : [
          {
            id: r.id,
            studyId: r.studyId,
            hiddenAt: r.hiddenAt,
            returnedAt: r.returnedAt ?? r.dueAt,
          },
        ],
  )
}

export function dailySummary(s: Snapshot, now: number) {
  const day = dayKey(now)
  const unverified = unverifiedReturns(s).filter((r) => dayKey(r.returnedAt) === day)
  const breaks = s.breaks.filter((b) => b.confirmedAt !== null && dayKey(b.confirmedAt) === day)
  const activities = s.activities.filter(
    (a) => a.status === 'confirmed' && dayKey(a.endedAt ?? a.createdAt) === day,
  )
  const movement = activities.filter(isMove)
  const sleep = s.sleep.filter((v) => dayKey(v.awakeAt) === day)
  const feedback = s.checkIns.find((v) => v.phase === 'daily' && dayKey(v.recordedAt) === day)
  return {
    activities,
    movement,
    moveSec: movement.reduce((n, a) => n + (a.actualSec ?? 0), 0),
    breaks,
    unverified,
    breakCount: breaks.length,
    breakKnown:
      breaks.length > 0 ||
      unverified.length > 0 ||
      s.studies.some((v) => v.endedAt !== null && dayKey(v.endedAt) === day),
    sleep,
    morning: s.mornings.find((m) => m.date === day),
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
export function windDownDue(state: Snapshot, now: number) {
  const time = state.preferences.closeTime
  if (!time || currentActivity(state)) return false
  const closeAt = campusTime(dayKey(now) + 'T' + time)
  if (!Number.isFinite(closeAt) || now < closeAt) return false
  const last = state.windDowns[0]
  if (last && (last.quietUntil > now || dayKey(last.closedAt) === dayKey(now))) return false
  const study = currentStudy(state)
  if (!study) return true
  // Close times have minute precision. Avoid flashing a banner just before a
  // same-minute study reminder, or as soon as the student dismisses it.
  return !state.reminders.some((r) => {
    if (r.studyId !== study.id) return false
    if (r.state === 'scheduled' || r.state === 'deferred')
      return r.dueAt <= now || r.dueAt < closeAt + 60000
    return r.handledAt !== undefined && r.handledAt >= Math.max(closeAt, r.dueAt)
  })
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

// Manual walks and study-page backfills must not count the same walk twice.
export function walkIssue(s: Snapshot, start: number, end: number, now: number, ignore?: string) {
  if (
    ![start, end].every(Number.isSafeInteger) ||
    start < 0 ||
    end <= start ||
    (end - start) % 1000 !== 0
  )
    return '请检查起止时间，结束时间需要晚于开始时间。'
  if (end > now) return '结束时间不能晚于现在。'
  if (end - start > 86400000) return '一次最多补记 24 小时，请检查日期。'
  if (s.readings.some((r) => r.start < end && start < r.end))
    return '这段时间已补记纸质阅读，请先核对。'
  const conflict = walkConflict(s, start, end, now, ignore)
  if (conflict) return '这段时间已有活动记录，请调整时间或查看原记录。'
  if (
    s.studies.some((study) =>
      study.runningSpans.some((span) => span.start < end && start < (span.end ?? now)),
    )
  )
    return '这段时间正在计入学习，请调整时间或回学习页确认间歇。'
}

export function walkConflict(
  s: Snapshot,
  start: number,
  end: number,
  now: number,
  ignore?: string,
) {
  return s.activities.find((a) => {
    if (a.id === ignore) return false
    if (a.status !== 'confirmed') return false
    if (a.startedAt !== null && a.endedAt !== null) return a.startedAt < end && start < a.endedAt
    const interval = s.breaks.find((b) => b.id === a.breakId)
    return interval && interval.windowStart < end && start < (interval.windowEnd ?? now)
  })
}

// Only merge a single, continuous manual walk. Timed or edited walks may contain pauses.
export function mergeWalk(s: Snapshot, start: number, end: number, now: number) {
  const row = walkConflict(s, start, end, now)
  if (
    !row ||
    row.kind !== 'walk' ||
    row.source !== 'manual' ||
    row.count !== null ||
    row.breakId ||
    row.runningSpans.length ||
    row.startedAt === null ||
    row.endedAt === null ||
    row.actualSec !== (row.endedAt - row.startedAt) / 1000 ||
    end <= start ||
    walkIssue(s, start, end, now, row.id)
  )
    return
  const from = Math.min(start, row.startedAt)
  const to = Math.max(end, row.endedAt)
  if ((from === row.startedAt && to === row.endedAt) || walkIssue(s, from, to, now, row.id)) return
  return { row, from, to }
}
