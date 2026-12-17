import type { TodayCommand, Stamp } from '../commands'
import type { Place, Snapshot } from '../model'
import { pendingSwitch } from '../selectors'
import { dayKey } from '../time'
import { meta, touch } from './shared'

export function clearSwitch(s: Snapshot, place: Place | undefined, now: number) {
  const pending = pendingSwitch(s, place)
  if (pending) {
    delete pending.check.tryAnother
    touch(pending.check, now)
  }
}

export function todayRule(s: Snapshot, c: TodayCommand, stamp: Stamp) {
  if (c.type === 'preferences') {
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
