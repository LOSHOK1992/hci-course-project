import type { RestCommand, Stamp } from '../commands'
import { soundPlan, type Snapshot } from '../model'
import { currentActivity, currentStudy } from '../selectors'
import { campusTime, dayKey } from '../time'
import { finish, meta, touch } from './shared'

export function overlappingSleep(s: Snapshot, start: number, end: number, exclude?: string) {
  return s.sleep.find((r) => r.id !== exclude && r.asleepAt < end && start < r.awakeAt)
}
export function validSleepPoint(at: number, now: number) {
  return Number.isSafeInteger(at) && at >= 0 && at <= now
}

export function restRule(s: Snapshot, c: RestCommand, stamp: Stamp) {
  if (c.type === 'setSound') {
    if (!c.plan) {
      delete s.sound
      return
    }
    const parsed = soundPlan.safeParse(c.plan)
    if (parsed.success && c.plan.until > stamp.now && c.plan.until - stamp.now <= 86400000)
      s.sound = parsed.data
    return
  }
  if (c.type === 'finishRelax') {
    if (!currentActivity(s) && !currentStudy(s))
      s.relaxations.unshift({ ...meta(stamp, 'relax'), routine: c.routine })
    return
  }
  if (c.type === 'relaxFeedback') {
    const record = s.relaxations.find((r) => r.id === c.id)
    if (record) {
      record.answer = c.answer
      touch(record, stamp.now)
    }
    return
  }
  if (c.type === 'morning') {
    const at = campusTime(c.date + 'T00:00')
    if (!Number.isFinite(at) || at < 0 || at > stamp.now || dayKey(at) !== c.date) return
    const row = s.mornings.find((r) => r.date === c.date)
    if (c.score === null) {
      if (!row) return
      delete row[c.field]
      if (!row.quality && !row.energy) s.mornings = s.mornings.filter((r) => r !== row)
    } else if (Number.isInteger(c.score) && c.score >= 1 && c.score <= 5) {
      if (row) row[c.field] = c.score
      else s.mornings.push({ date: c.date, [c.field]: c.score })
    }
    return
  }
  if (c.type === 'saveDraft') {
    if (c.asleepAt !== undefined && c.awakeAt !== undefined) return
    const at = c.asleepAt ?? c.awakeAt
    if (at === undefined) delete s.sleepDraft
    else if (!s.sleepDraft && validSleepPoint(at, stamp.now))
      s.sleepDraft = { asleepAt: c.asleepAt, awakeAt: c.awakeAt }
    return
  }
  if (c.type === 'editWindNote' || c.type === 'undoClose') {
    const last = s.windDowns[0]
    if (!last || last.id !== c.windDownId) return
    if (c.type === 'editWindNote') {
      last.note = c.note.trim()
      last.archived = c.archived
      touch(last, stamp.now)
      return
    }
    if (
      currentActivity(s) ||
      currentStudy(s) ||
      last.quietUntil <= stamp.now ||
      s.studies.some((v) => v.startedAt >= last.closedAt && v.id !== last.studyId)
    )
      return
    const previous = s.studies.find((v) => v.id === last.studyId)
    if (previous) {
      previous.endedAt = null
      previous.note = last.priorNote ?? previous.note
      touch(previous, stamp.now)
      // Resume explicitly so the time spent away is never counted as study.
      s.runtime = { suspendedStudyId: previous.id }
    }
    s.windDowns.shift()
    return
  }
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
    const priorNote = study?.note
    if (study) {
      study.note = c.note
      finish(s, study, stamp.now)
    }
    const wind = meta(stamp, 'w')
    if (c.suggestionId) {
      const event = s.suggestions.find((r) => r.id === c.suggestionId)
      if (event?.kind === 'night' && event.choice === 'accept' && !event.windDownId)
        event.windDownId = wind.id
    }
    s.windDowns.unshift({
      ...wind,
      studyId: study?.id,
      note: c.note,
      priorNote,
      closedAt: stamp.now,
      quietUntil: c.quietUntil,
    })
    return
  }
  if (
    !validSleepPoint(c.asleepAt, stamp.now) ||
    !validSleepPoint(c.awakeAt, stamp.now) ||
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
  } else if (!c.recordId) {
    // Completing another night must not discard a pending single timestamp.
    if (s.sleepDraft?.asleepAt === c.asleepAt || s.sleepDraft?.awakeAt === c.awakeAt)
      delete s.sleepDraft
    s.sleep.unshift({
      ...meta(stamp, 'sleep'),
      asleepAt: c.asleepAt,
      awakeAt: c.awakeAt,
      status: 'confirmed',
    })
  }
}
