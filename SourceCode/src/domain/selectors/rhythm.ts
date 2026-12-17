import type { Snapshot } from '../model'
import { campusTime, dayKey } from '../time'
import { dayMs } from './progress'

const hour = 3600000
// Offsets are relative to midnight of each wake date. Previous evening hours are negative.
export function rhythmWeek(state: Snapshot, end: number) {
  const target = state.preferences.sleepTarget
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = dayKey(end - (6 - i) * dayMs)
    const midnight = campusTime(date + 'T00:00')
    const offset = (at: number) => (at - midnight) / hour
    const sleep = state.sleep
      .filter((s) => dayKey(s.awakeAt) === date)
      .sort((a, b) => a.asleepAt - b.asleepAt)
    const naps = state.activities.filter(
      (a) =>
        a.kind === 'nap' &&
        a.status === 'confirmed' &&
        a.endedAt !== null &&
        dayKey(a.endedAt) === date,
    )
    const bars = [
      ...sleep.map((s) => ({
        id: s.id,
        nap: false,
        from: offset(s.asleepAt),
        to: offset(s.awakeAt),
      })),
      ...naps.map((a) => ({
        id: a.id,
        nap: true,
        from: offset(a.endedAt!) - (a.actualSec ?? 0) / 3600,
        to: offset(a.endedAt!),
      })),
    ]
    const morning = state.mornings.find((m) => m.date === date)
    return {
      date,
      sleep,
      naps,
      bars,
      morning,
      seconds: sleep.reduce((sum, r) => sum + (r.awakeAt - r.asleepAt) / 1000, 0),
    }
  })
  const targetHours = target
    ? [target.bed, target.wake].map((time, i) => {
        const date = days[0]!.date
        return (
          (campusTime(date + 'T' + time) - campusTime(date + 'T00:00')) / hour -
          (i === 0 && target.bed > target.wake ? 24 : 0)
        )
      })
    : []
  const bars = days.flatMap((d) => d.bars)
  const start = Math.floor(Math.min(-6, ...targetHours, ...bars.map((b) => b.from)) / 6) * 6
  const finish = Math.ceil(Math.max(18, ...targetHours, ...bars.map((b) => b.to)) / 6) * 6
  return {
    days,
    start,
    finish,
    targetHours,
    complete: days.filter((d) => d.sleep.length > 0).length,
  }
}
