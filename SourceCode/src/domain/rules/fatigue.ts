import type { Stamp } from '../commands'
import { fatigueLabels, type Snapshot, type FatigueLabel } from '../model'
import { meta } from './shared'

// One answer per action. Starting a suggested activity uses its H03 before row.
export function saveFatigue(
  s: Snapshot,
  studyId: string,
  selected: FatigueLabel[],
  stamp: Stamp,
  activityId?: string,
) {
  const tags = fatigueLabels.filter((t) => selected.includes(t))
  if (!tags.length) return
  const latest = s.checkIns.find((c) => c.studyId === studyId)
  const answer = tags.join('、')
  if (
    !activityId &&
    latest?.phase === 'study' &&
    latest.answer === answer &&
    stamp.now - latest.recordedAt < 1000
  )
    return
  s.checkIns.unshift({
    ...meta(stamp, 'check'),
    studyId,
    activityId,
    phase: activityId ? 'before' : 'study',
    tags,
    answer,
    recordedAt: stamp.now,
  })
}
