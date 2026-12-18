import type { Activity, Snapshot } from '../model'

type Interval = { start: number; end: number; id: string }
export type TimeConflict = Interval &
  ({ kind: 'reading' | 'sleep' } | { kind: 'activity'; activity: Activity })

// Intervals are half-open. Backfilled walks only have a known absence window.
// Study timers are checked separately because reading during study is valid.
export function timeConflict(
  s: Snapshot,
  start: number,
  end: number,
  now: number,
  exclude?: string,
): TimeConflict | undefined {
  if (!(start < end && end <= now)) return
  const overlaps = (from: number, to: number) => from < to && from < end && start < to
  const night = s.sleep.find((r) => r.id !== exclude && overlaps(r.asleepAt, r.awakeAt))
  if (night) return { kind: 'sleep', id: night.id, start: night.asleepAt, end: night.awakeAt }
  const reading = s.readings.find((r) => r.id !== exclude && overlaps(r.start, r.end))
  if (reading) return { kind: 'reading', id: reading.id, start: reading.start, end: reading.end }
  for (const activity of s.activities) {
    if (activity.id === exclude) continue
    const window =
      activity.startedAt === null && activity.breakId
        ? s.breaks.find((b) => b.id === activity.breakId)
        : undefined
    const from = activity.startedAt ?? window?.windowStart
    const to = activity.endedAt ?? window?.windowEnd ?? now
    if (from !== undefined && overlaps(from, to))
      return { kind: 'activity', activity, id: activity.id, start: from, end: to }
  }
}

export function conflictMessage(conflict: TimeConflict) {
  if (conflict.kind === 'sleep') return '与已有作息重叠，请核对睡眠时间。'
  if (conflict.kind === 'reading') return '与已有纸质阅读重叠，请核对时段。'
  return '这段时间已有活动记录，请调整时间或查看原记录。'
}

export function isManualWalk(
  a: Activity,
): a is Activity & { kind: 'walk'; startedAt: number; endedAt: number } {
  return (
    a.kind === 'walk' &&
    a.source === 'manual' &&
    !a.breakId &&
    !a.runningSpans.length &&
    a.startedAt !== null &&
    a.endedAt !== null
  )
}
