import type { TodayCommand, Stamp } from '../commands'
import type { Snapshot } from '../model'
import { meta, touch } from './shared'

export function todayRule(s: Snapshot, c: TodayCommand, stamp: Stamp) {
  if (c.type === 'preferences') {
    Object.assign(s.preferences, c.patch)
    return
  }
  const existing = c.activityId ? s.checkIns.find((v) => v.activityId === c.activityId) : undefined
  if (existing) {
    existing.answer = c.answer
    existing.recordedAt = stamp.now
    touch(existing, stamp.now)
  } else
    s.checkIns.unshift({
      ...meta(stamp, 'check'),
      phase: c.activityId ? 'after' : 'daily',
      activityId: c.activityId,
      recordedAt: stamp.now,
      tags: [],
      answer: c.answer,
    })
}
