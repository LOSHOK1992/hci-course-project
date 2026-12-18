import type { Snapshot } from '../model'
import { dayKey, campusTime } from '../time'
import { dayMs, movementBetween, startOfWeek } from './progress'

export const projects = ['all', 'walk', 'run', 'ball', 'other', 'reach'] as const
export type Project = (typeof projects)[number]
export type Period = 'week' | 'month'

export function movementReview(
  s: Snapshot,
  now: number,
  anchor: number,
  period: Period,
  project: Project,
) {
  const month = campusTime(dayKey(anchor).slice(0, 7) + '-01T00:00')
  const start = period === 'week' ? startOfWeek(anchor) : month
  const end =
    period === 'week'
      ? start + 7 * dayMs
      : campusTime(dayKey(month + 31 * dayMs).slice(0, 7) + '-01T00:00')
  const after = new Map(
    s.checkIns.filter((c) => c.phase === 'after').map((c) => [c.activityId, c.answer]),
  )
  const rows = movementBetween(s, start, Math.min(now, end - 1))
    .filter((a) => project === 'all' || a.kind === project)
    .map((a) => ({ activity: a, at: a.endedAt ?? a.createdAt, feedback: after.get(a.id) ?? null }))
    .sort((a, b) => b.at - a.at)
  function summarize(items: typeof rows) {
    const timed = items.filter((r) => r.activity.actualSec !== null)
    const counted = items.filter((r) => r.activity.count !== null)
    return {
      count: items.length,
      seconds: timed.length ? timed.reduce((sum, r) => sum + r.activity.actualSec!, 0) : null,
      missing: items.length - timed.length,
      actions: counted.length ? counted.reduce((sum, r) => sum + r.activity.count!, 0) : null,
    }
  }
  const days = Array.from({ length: (end - start) / dayMs }, (_, i) => {
    const at = start + i * dayMs
    const records = rows.filter((r) => r.at >= at && r.at < at + dayMs)
    return { at, date: dayKey(at), records, ...summarize(records) }
  })
  const feedback = rows
    .map((r) => r.feedback)
    .filter((answer): answer is string => !!answer && answer !== '不确定')
  const outcomes = [...new Set(feedback)].map((answer) => ({
    answer,
    count: feedback.filter((v) => v === answer).length,
  }))
  return { start, end, days, outcomes, valid: feedback.length, ...summarize(rows) }
}
