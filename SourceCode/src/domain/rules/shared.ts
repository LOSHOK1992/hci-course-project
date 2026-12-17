import type { Stamp } from '../commands'
import type { Snapshot, StudySession } from '../model'
import { closeSpan } from '../time'
import { currentReminder } from '../selectors'

export function meta({ id, now }: Stamp, prefix: string) {
  return { id: prefix + '-' + id, createdAt: now, updatedAt: now, revision: 1 }
}
export function touch(row: { updatedAt: number; revision: number }, now: number) {
  row.updatedAt = now
  row.revision++
}
export function schedule(
  s: Snapshot,
  studyId: string,
  stamp: Stamp,
  delaySec = s.preferences.intervalSec,
) {
  const prior = currentReminder(s)
  const dueAt = stamp.now + delaySec * 1000
  if (prior) {
    prior.state = 'handled'
    prior.handledAt = stamp.now
    prior.nextDueAt = dueAt
    touch(prior, stamp.now)
  }
  s.reminders.push({ ...meta(stamp, 'r'), studyId, dueAt, state: 'scheduled' })
}
export function pause(s: Snapshot, study: StudySession, now: number) {
  closeSpan(study.runningSpans, now)
  closeSpan(study.seatedSpans, now)
  touch(study, now)
  s.runtime = { suspendedStudyId: study.id }
}
export function finish(s: Snapshot, study: StudySession, now: number) {
  const open = s.breaks.find((b) => b.id === s.runtime.openBreakId)
  if (open) {
    open.windowEnd = now
    touch(open, now)
  }
  pause(s, study, now)
  study.endedAt = now
  const prior = currentReminder(s)
  if (prior) {
    prior.state = 'handled'
    prior.handledAt = now
    touch(prior, now)
  }
  s.runtime = {}
}
