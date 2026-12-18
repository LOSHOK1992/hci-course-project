import type { Stamp, TodayCommand } from '../commands'
import { habitConfig, type Snapshot } from '../model'
import { activeTrial } from '../selectors'
import { canAdjustCycle, habitProgress, midnight } from '../selectors/growth'
import { dayMs } from '../selectors/progress'
import { closeSpan } from '../time'

type GrowthCommand = Exclude<
  TodayCommand,
  { type: 'suggestion' | 'deleteRecord' | 'preferences' | 'checkIn' | 'tryAnother' }
>
export function growthRule(s: Snapshot, c: GrowthCommand, { now, id }: Stamp) {
  if (c.type === 'quietTrial') {
    const trial = activeTrial(s, c.place, now)
    if (c.action === 'start' && (trial || s.preferences.quietPlaces.includes(c.place))) return
    if (c.action === 'keep' && !trial) return
    s.quietTrials = s.quietTrials.filter((t) => t.place !== c.place)
    if (c.action === 'start')
      s.quietTrials.push({ place: c.place, start: now, end: now + 7 * dayMs })
    if (c.action === 'keep' && !s.preferences.quietPlaces.includes(c.place))
      s.preferences.quietPlaces.push(c.place)
    return
  }
  const current = s.habits[0]
  if (c.type === 'setHabit' || c.type === 'nextHabit') {
    const next = c.type === 'nextHabit'
    if (next && (!current || current.id !== c.id)) return
    const parsed = habitConfig.safeParse(next ? current : c.config)
    if (!parsed.success || parsed.data.target > parsed.data.days) return
    const config = parsed.data
    let start = midnight(now)
    if (next && current) {
      const progress = habitProgress(s, current, now)
      if (!progress.ended && !progress.achieved) return
      if (!progress.ended) start += dayMs
    }
    if (current && !next && current.end > now) {
      if (current.start > now || (!c.tomorrow && canAdjustCycle(current, config, now))) {
        // Keep the identity, pauses and all earlier dates when adjusting a goal.
        Object.assign(current, config, {
          place: config.place,
          end: current.start + config.days * dayMs,
        })
        return
      }
      if (current.behavior === config.behavior || c.tomorrow || current.start === now)
        start += dayMs
    }
    if (current) {
      current.end = Math.min(current.end, Math.max(now, start))
    }
    s.habits.unshift({
      ...config,
      id: 'habit-' + id,
      start,
      end: start + config.days * dayMs,
      manual: [],
      pauses: [],
    })
    return
  }
  const h = s.habits.find((h) => h.id === c.id)
  if (!h) return
  const progress = habitProgress(s, h, now)
  if (c.type === 'markHabit') {
    const day = progress.dates.find((d) => d.date === c.date)
    if (!day) return
    if (!c.checked) h.manual = h.manual.filter((date) => date !== c.date)
    else if (current === h && day.canMark) h.manual.push(c.date)
    return
  }
  if (h !== current || progress.ended || now < h.start) return
  if (c.type === 'pauseHabit' && !progress.paused) h.pauses.push({ start: now, end: null })
  if (c.type === 'resumeHabit' && progress.paused) closeSpan(h.pauses, now)
}
