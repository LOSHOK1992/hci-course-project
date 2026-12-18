import type { Habit, HabitConfig, Snapshot, Place } from '../model'
import { campusTime, dayKey } from '../time'
import { dayMs, startOfWeek } from './progress'

export function canAdjustCycle(h: Habit, config: HabitConfig, now: number) {
  return (
    h.behavior === config.behavior &&
    h.place === config.place &&
    now < h.end &&
    now < h.start + config.days * dayMs
  )
}

export function habitProgress(s: Snapshot, h: Habit, now: number) {
  // Older saves may have two cycles covering part of the same date.
  const index = s.habits.findIndex((item) => item.id === h.id)
  const previous = index >= 0 ? s.habits[index + 1] : undefined
  const eligibleFrom = Math.max(h.start, previous?.end ?? 0)
  const paused = h.pauses.at(-1)?.end === null
  const confirmedBreaks = new Set(s.breaks.filter((b) => b.confirmedAt !== null).map((b) => b.id))
  const matches = s.activities.filter((a) => {
    if (a.status !== 'confirmed' || (h.place && h.place !== a.place)) return false
    const at = a.endedAt ?? a.createdAt
    if (
      at < eligibleFrom ||
      at >= h.end ||
      at > now ||
      h.pauses.some((p) => p.start <= at && (p.end === null || at < p.end))
    )
      return false
    if (h.behavior === '自习时主动休息一次') return !!a.breakId && confirmedBreaks.has(a.breakId)
    return h.behavior === '每天步行一次' ? a.kind === 'walk' : a.kind === 'nap'
  })
  const dates = Array.from({ length: h.days }, (_, i) => {
    const at = h.start + i * dayMs
    const date = dayKey(at)
    const activities = matches.filter((a) => {
      const time = a.endedAt ?? a.createdAt
      return time >= at && time < at + dayMs
    })
    const manual = h.manual.includes(date)
    const skipped = h.pauses.some((p) => p.start <= at && (p.end ?? now) >= at + dayMs)
    return {
      at,
      date,
      manual,
      activities,
      skipped,
      lit: manual || activities.length > 0,
      canMark:
        !paused &&
        !skipped &&
        !manual &&
        !activities.length &&
        at <= now &&
        at < h.end &&
        now < h.end,
    }
  }).filter((d) => d.at < h.end)
  const count = dates.filter((d) => d.lit).length
  return { dates, count, paused, achieved: count >= h.target, ended: now >= h.end }
}

export type Scene = Place | 'unknown' | 'all'
export function weeklyReport(s: Snapshot, anchor: number, scene: Scene) {
  const start = startOfWeek(anchor)
  const end = start + 7 * dayMs
  const events = s.suggestions.filter(
    (e) => e.at >= start && e.at < end && (scene === 'all' || (e.place ?? 'unknown') === scene),
  )
  const activities = new Map(
    s.activities.filter((a) => a.status === 'confirmed').map((a) => [a.id, a]),
  )
  const answers = new Map(
    s.checkIns
      .filter((c) => c.phase === 'after' && c.activityId && c.answer)
      .map((c) => [c.activityId, c.answer]),
  )
  const winds = new Map(s.windDowns.map((w) => [w.id, w]))
  const accepted = events
    .filter((e) => e.choice === 'accept')
    .map((event) => {
      const activity = event.activityId ? activities.get(event.activityId) : undefined
      const wind = event.windDownId ? winds.get(event.windDownId) : undefined
      const feedback = activity ? answers.get(activity.id) : undefined
      return { event, activity, closedAt: wind?.closedAt, feedback }
    })
  const completed = accepted.filter((r) => r.activity || r.closedAt !== undefined)
  const responded = completed.filter((r) => r.feedback)
  const other = events.filter((e) => e.choice !== 'accept')
  return { start, end, accepted, completed, responded, other }
}

export const midnight = (now: number) => campusTime(dayKey(now) + 'T00:00')
