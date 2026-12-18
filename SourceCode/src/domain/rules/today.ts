import type { TodayCommand, Stamp } from '../commands'
import type { Place, Snapshot } from '../model'
import { pendingSwitch } from '../selectors'
import { dayKey } from '../time'
import { meta, touch } from './shared'
import { growthRule } from './growth'

export function clearSwitch(s: Snapshot, place: Place | undefined, now: number) {
  const pending = pendingSwitch(s, place)
  if (pending) {
    delete pending.check.tryAnother
    touch(pending.check, now)
  }
}

function removeRecord(
  s: Snapshot,
  c: Extract<TodayCommand, { type: 'deleteRecord' }>,
  now: number,
) {
  if (c.kind === 'sleep') {
    s.sleep = s.sleep.filter((row) => row.id !== c.id)
    s.checkIns = s.checkIns.filter((row) => row.sleepId !== c.id)
    return
  }
  const record = s.activities.find((row) => row.id === c.id && row.status === 'confirmed')
  if (!record) return
  s.activities = s.activities.filter((row) => row.id !== c.id)
  s.checkIns = s.checkIns.filter((row) => row.activityId !== c.id)
  if (s.runtime.pendingUndo?.activityId === c.id) delete s.runtime.pendingUndo
  const interval = s.breaks.find((row) => row.id === record.breakId)
  if (!interval) return
  // Several activities can share one learning break, including an active timer.
  const linked = s.activities.filter((row) => row.breakId === interval.id)
  if (!linked.length) {
    s.breaks = s.breaks.filter((row) => row.id !== interval.id)
    if (s.runtime.openBreakId === interval.id) delete s.runtime.openBreakId
  } else {
    const confirmed = linked
      .filter((a) => a.status === 'confirmed')
      .map((a) => a.endedAt ?? a.createdAt)
    interval.confirmedAt = confirmed.length ? Math.min(...confirmed) : null
    touch(interval, now)
  }
}

export function todayRule(s: Snapshot, c: TodayCommand, stamp: Stamp) {
  if (
    c.type === 'setHabit' ||
    c.type === 'nextHabit' ||
    c.type === 'markHabit' ||
    c.type === 'pauseHabit' ||
    c.type === 'resumeHabit' ||
    c.type === 'quietTrial'
  )
    return growthRule(s, c, stamp)
  if (c.type === 'suggestion') {
    s.suggestions.unshift({
      id: stamp.id,
      at: stamp.now,
      choice: c.choice,
      kind: c.kind,
      place: c.place,
    })
    return
  }
  if (c.type === 'deleteRecord') return removeRecord(s, c, stamp.now)
  if (c.type === 'preferences') {
    if (c.patch.quietPlaces)
      s.quietTrials = s.quietTrials.filter((t) => !c.patch.quietPlaces!.includes(t.place))
    Object.assign(s.preferences, c.patch)
    return
  }
  if (c.type === 'tryAnother') {
    const activity = s.activities.find((a) => a.id === c.activityId && a.status === 'confirmed')
    const after = s.checkIns.find((v) => v.activityId === c.activityId && v.phase === 'after')
    if (!activity || !after?.answer || Boolean(after.tryAnother) === c.enabled) return
    clearSwitch(s, activity.place, stamp.now)
    if (c.enabled) {
      after.tryAnother = true
      touch(after, stamp.now)
    }
    return
  }
  const activityId = c.phase === 'daily' ? undefined : c.activityId
  if (c.phase !== 'daily') {
    const activity = s.activities.find((a) => a.id === activityId)
    if (!activity || (c.phase === 'after' && activity.status !== 'confirmed')) return
  }
  // Older snapshots may have several daily answers for the same day.
  const day = dayKey(stamp.now)
  const matches = s.checkIns.filter(
    (v) =>
      v.phase === c.phase &&
      (c.phase === 'daily' ? dayKey(v.recordedAt) === day : v.activityId === activityId),
  )
  const existing = matches[0]
  const answer = c.answer?.trim()
  if (!answer || matches.length > 1) {
    s.checkIns = s.checkIns.filter((v) => !matches.includes(v) || (!!answer && v === existing))
    if (!answer) return
  }
  if (existing) {
    if (existing.answer === answer) return
    existing.answer = answer
    if (c.phase === 'before') existing.tags = []
    if (c.phase === 'daily') existing.recordedAt = stamp.now
    touch(existing, stamp.now)
  } else
    s.checkIns.unshift({
      ...meta(stamp, 'check'),
      phase: c.phase,
      activityId,
      recordedAt: stamp.now,
      tags: [],
      answer,
    })
}
