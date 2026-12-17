import type { RestCommand, Stamp } from '../commands'
import type { Snapshot } from '../model'
import { currentActivity, currentStudy } from '../selectors'
import { finish, meta, touch } from './shared'

export function overlappingSleep(s: Snapshot, start: number, end: number, exclude?: string) {
  return s.sleep.find((r) => r.id !== exclude && r.asleepAt < end && start < r.awakeAt)
}
export function restRule(s: Snapshot, c: RestCommand, stamp: Stamp) {
  if (c.type === 'endQuiet') {
    const last = s.windDowns[0]
    if (last && last.id === c.windDownId && last.quietUntil > stamp.now) {
      last.quietUntil = stamp.now
      last.undoneAt = stamp.now
      touch(last, stamp.now)
    }
    return
  }
  if (c.type === 'closeDay') {
    if (currentActivity(s) || c.quietUntil <= stamp.now) return
    const study = currentStudy(s)
    if (study) {
      study.note = c.note
      finish(s, study, stamp.now)
    }
    s.windDowns.unshift({
      ...meta(stamp, 'w'),
      studyId: study?.id,
      note: c.note,
      closedAt: stamp.now,
      quietUntil: c.quietUntil,
    })
    return
  }
  if (
    !Number.isFinite(c.asleepAt) ||
    !Number.isFinite(c.awakeAt) ||
    c.asleepAt >= c.awakeAt ||
    overlappingSleep(s, c.asleepAt, c.awakeAt, c.recordId)
  )
    return
  const existing = s.sleep.find((r) => r.id === c.recordId)
  if (existing) {
    if (existing.asleepAt === c.asleepAt && existing.awakeAt === c.awakeAt) return
    existing.asleepAt = c.asleepAt
    existing.awakeAt = c.awakeAt
    touch(existing, stamp.now)
  } else if (!c.recordId)
    s.sleep.unshift({
      ...meta(stamp, 'sleep'),
      asleepAt: c.asleepAt,
      awakeAt: c.awakeAt,
      status: 'confirmed',
    })
}
