import type { Snapshot } from '../model'
import { campusTime, dayKey } from '../time'
import { isMove, dailySummary } from './index'

export const dayMs = 86400000
export function startOfWeek(now: number) {
  const date = dayKey(now)
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay()
  return campusTime(date + 'T00:00') - ((weekday + 6) % 7) * dayMs
}
export function goalsAt(s: Snapshot, now: number) {
  const goals = s.movementGoal
  return goals?.next && goals.next.startsOn <= now
    ? { current: goals.next, paused: goals.paused }
    : goals
}
export function movementBetween(s: Snapshot, start: number, now: number) {
  return s.activities.filter((a) => {
    const at = a.endedAt ?? a.createdAt
    return a.status === 'confirmed' && isMove(a) && at >= start && at <= now
  })
}
export function weeklyMovement(s: Snapshot, now: number) {
  const start = startOfWeek(now)
  const rows = movementBetween(s, start, now)
  return {
    start,
    rows,
    count: rows.length,
    seconds: rows.reduce((sum, a) => sum + (a.actualSec ?? 0), 0),
  }
}

export function trendDays(s: Snapshot, end: number, length = 7) {
  return Array.from({ length }, (_, i) => {
    const at = end - (length - 1 - i) * dayMs
    const date = dayKey(at)
    const summary = dailySummary(s, at)
    const values = {
      breaks: summary.breakKnown ? summary.breakCount : null,
      move: summary.movement.some((a) => a.actualSec !== null) ? summary.moveSec : null,
      sleep: summary.sleep.length ? summary.sleepSec : null,
    }
    return { date, summary, values }
  })
}
