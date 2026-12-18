import { saveFatigue } from './fatigue'
import { startOfWeek, goalsAt, dayMs } from '../selectors/progress'
import type { MoveCommand, Stamp } from '../commands'
import { campusRoute, challengePlan, type Snapshot } from '../model'
import { currentStudy, currentActivity, durationInfo, mergeWalk, walkIssue } from '../selectors'
import { dayKey, closeSpan, elapsed, elapsedMs } from '../time'
import { meta, pause, touch } from './shared'
import { clearSwitch, todayRule } from './today'
import { isManualWalk } from '../selectors/conflicts'

function openStudyBreak(s: Snapshot, studyId: string, start: number, stamp: Stamp) {
  const open = s.breaks.find((b) => b.id === s.runtime.openBreakId)
  if (open) return open
  const interval = {
    ...meta(stamp, 'b'),
    studyId,
    mode: 'pause' as const,
    windowStart: start,
    windowEnd: null,
    confirmedAt: null,
    deductSec: null,
  }
  s.breaks.unshift(interval)
  s.runtime.openBreakId = interval.id
  return interval
}

export function moveRule(s: Snapshot, c: MoveCommand, stamp: Stamp) {
  const { now } = stamp
  const study = currentStudy(s)
  const active = currentActivity(s)
  if (c.type === 'saveRoute') {
    const parsed = campusRoute.safeParse(c.route)
    if (!parsed.success || !parsed.data.checkedOn || parsed.data.checkedOn > dayKey(now)) return
    s.routes.unshift({ ...parsed.data, id: 'route-' + stamp.id, checkedOn: parsed.data.checkedOn })
    return
  }
  if (c.type === 'removeRoute') {
    s.routes = s.routes.filter((r) => r.id !== c.id)
    return
  }
  if (c.type === 'turnBack') {
    if (!active?.route || active.id !== c.activityId || active.route.turnSec !== undefined) return
    active.route.turnSec = elapsed(active.runningSpans, now)
    touch(active, now)
    return
  }
  if (c.type === 'setGoal' || c.type === 'pauseGoal' || c.type === 'cancelNextGoal') {
    const goals = goalsAt(s, now)
    if (c.type === 'setGoal') {
      const { unit, target } = c.goal
      if (!Number.isInteger(target) || target < 1 || target > (unit === 'count' ? 1000 : 10080))
        return
      const startsOn = startOfWeek(now)
      if (c.nextWeek) {
        if (goals)
          s.movementGoal = { ...goals, next: { unit, target, startsOn: startsOn + 7 * dayMs } }
      } else
        s.movementGoal = {
          ...goals,
          current: { unit, target, startsOn },
          paused: goals?.paused ?? false,
        }
    } else if (goals) {
      if (c.type === 'pauseGoal') s.movementGoal = { ...goals, paused: c.paused }
      else s.movementGoal = { current: goals.current, paused: goals.paused }
    }
    return
  }
  if (c.type === 'logWalk') {
    if (active) return
    if (c.mergeId) {
      const merged = mergeWalk(s, c.start, c.end, now)
      if (!merged || merged.row.id !== c.mergeId) return
      const { row, from, to } = merged
      row.startedAt = from
      row.endedAt = to
      row.actualSec = (to - from) / 1000
      row.durationCorrected = true
      row.corrected = true
      touch(row, now)
      return
    }
    if (walkIssue(s, c.start, c.end, now)) return
    s.activities.unshift({
      ...meta(stamp, 'a'),
      kind: 'walk',
      place: c.place,
      status: 'confirmed',
      startedAt: c.start,
      endedAt: c.end,
      runningSpans: [],
      plannedSec: null,
      actualSec: (c.end - c.start) / 1000,
      count: null,
      source: 'manual',
      corrected: false,
    })
    return
  }
  if (c.type === 'confirmBreathing' || c.type === 'confirmStretch') {
    if (active || s.runtime.suspendedStudyId !== c.studyId || study?.id !== c.studyId) return
    const start = c.spans[0]?.start
    const end = c.spans.at(-1)?.end
    const pausedAt = study ? study.runningSpans.at(-1)?.end : 0
    if (
      start === undefined ||
      end === undefined ||
      pausedAt == null ||
      start < pausedAt ||
      end > now
    )
      return
    // Only count complete breathing cycles or up to three 10/15-second stretch steps.
    const seconds = elapsed(c.spans, now)
    const cycleMs = (seconds * 1000) / 5
    if (
      (c.type === 'confirmBreathing'
        ? ![5000, 7000, 9000].includes(cycleMs)
        : ![10, 15, 20, 25, 30, 35, 40, 45].includes(elapsedMs(c.spans, now) / 1000)) ||
      c.spans.some(
        (span, i) =>
          !Number.isSafeInteger(span.start) ||
          !Number.isSafeInteger(span.end) ||
          span.start < (c.spans[i - 1]?.end ?? pausedAt) ||
          span.end <= span.start ||
          (c.type === 'confirmBreathing' && (span.end - span.start) % cycleMs !== 0),
      )
    )
      return
    if (
      s.activities.some(
        (a) => a.startedAt !== null && a.endedAt !== null && a.startedAt < end && start < a.endedAt,
      )
    )
      return
    const b = study && openStudyBreak(s, study.id, start, stamp)
    if (b) b.confirmedAt ??= now
    const a = meta(stamp, 'a')
    s.activities.unshift({
      ...a,
      kind: c.type === 'confirmStretch' ? 'stretch' : 'breathing',
      name: c.type === 'confirmStretch' ? c.posture : undefined,
      place: c.place,
      breakId: b?.id,
      status: 'confirmed',
      startedAt: start,
      endedAt: end,
      runningSpans: c.spans.map((span) => ({ ...span })),
      plannedSec: seconds,
      actualSec: seconds,
      count: null,
      source: 'timer',
      corrected: false,
    })
    clearSwitch(s, c.place, now)
    if (c.before)
      todayRule(
        s,
        { type: 'checkIn', activityId: a.id, phase: 'before', answer: c.before },
        { ...stamp, now: start },
      )
    return
  }
  if (c.type === 'startActivity') {
    if (active) return
    if (
      c.challenge !== undefined &&
      (c.kind !== 'reach' || !challengePlan.safeParse(c.challenge).success)
    )
      return
    if (
      c.route &&
      (c.kind !== 'walk' ||
        !campusRoute.safeParse(c.route).success ||
        c.route.turnSec !== undefined ||
        c.plannedSec !== c.route.minutes * (c.route.roundTrip ? 120 : 60))
    )
      return
    if (
      c.deadline !== undefined &&
      (!Number.isSafeInteger(c.deadline) ||
        c.kind !== 'nap' ||
        c.deadline <= now ||
        c.deadline - now > 10800000)
    )
      return
    if (s.runtime.activeRef?.kind === 'study' && study) pause(s, study, now)
    if (study) openStudyBreak(s, study.id, now, stamp)
    const a = meta(stamp, 'a')
    s.activities.unshift({
      ...a,
      kind: c.kind,
      challenge: c.challenge && { ...c.challenge },
      countSource: c.kind === 'reach' ? c.countSource : undefined,
      route: c.route ? structuredClone(c.route) : undefined,
      name: c.name?.trim().slice(0, 60) || undefined,
      exercise: c.exercise,
      chime: c.chime,
      deadline: c.deadline,
      place: c.place,
      status: 'active',
      breakId: s.runtime.openBreakId,
      startedAt: now,
      endedAt: null,
      runningSpans: [{ start: now, end: null }],
      plannedSec: c.deadline ? Math.ceil((c.deadline - now) / 1000) : c.plannedSec,
      actualSec: null,
      count: null,
      source: 'timer',
      corrected: false,
    })
    s.runtime.activeRef = { kind: 'activity', id: a.id }
    if (c.suggestionId) {
      const event = s.suggestions.find((r) => r.id === c.suggestionId)
      if (
        event &&
        event.choice === 'accept' &&
        event.kind === c.kind &&
        event.place === c.place &&
        !event.activityId
      )
        event.activityId = a.id
    }
    if (study && c.fatigue) saveFatigue(s, study.id, c.fatigue, stamp, a.id)
    else if (c.before)
      todayRule(s, { type: 'checkIn', activityId: a.id, phase: 'before', answer: c.before }, stamp)
    return
  }
  if (c.type === 'editActivity') {
    const row = s.activities.find((a) => a.id === c.activityId && a.status === 'confirmed')
    if (!row || !Number.isSafeInteger(c.seconds) || c.seconds < 0) return
    if (
      c.seconds > 86400 ||
      (c.count != null && (!Number.isSafeInteger(c.count) || c.count < 0 || c.count > 999999))
    )
      return
    const b = s.breaks.find((b) => b.id === row.breakId)
    if (!c.period && isManualWalk(row) && walkIssue(s, row.startedAt, row.endedAt, now, row.id))
      return
    if (c.period) {
      const { start, end } = c.period
      if (
        !isManualWalk(row) ||
        walkIssue(s, start, end, now, row.id) ||
        end - start !== c.seconds * 1000
      )
        return
      row.startedAt = start
      row.endedAt = end
    }
    if (b?.mode === 'backfill') {
      if (c.seconds * 1000 > (b.windowEnd ?? now) - b.windowStart) return
      b.deductSec = c.seconds
      touch(b, now)
    }
    if (c.count !== undefined && c.count !== row.count) {
      if (row.count !== null) row.countCorrected = true
      row.countSource ??= row.source === 'pose' ? 'pose' : 'manual'
      row.count = c.count
    }
    row.durationCorrected = row.actualSec !== c.seconds || durationInfo(row).changed
    if (c.name !== undefined) row.name = c.name.trim().slice(0, 60) || undefined
    row.actualSec = c.seconds
    row.corrected = true
    touch(row, now)
    return
  }
  if (!active || active.id !== c.activityId) return
  const b = s.breaks.find((v) => v.id === active.breakId)
  // A completed short break excludes time spent waiting for the user to return.
  const overrunMs =
    active.kind === 'break' && active.plannedSec !== null
      ? elapsedMs(active.runningSpans, now) - active.plannedSec * 1000
      : null
  const stopAt = now - Math.max(0, overrunMs ?? 0)
  switch (c.type) {
    case 'slowChallenge':
      if (!active.challenge) return
      active.challenge.pauseSec = 3
      break
    case 'extendBreak': {
      if (
        overrunMs === null ||
        overrunMs < 0 ||
        !active.plannedSec ||
        active.plannedSec > 86400 - 60
      )
        return
      closeSpan(active.runningSpans, stopAt)
      active.plannedSec += 60
      active.runningSpans.push({ start: now, end: null })
      active.status = 'active'
      break
    }
    case 'extendNap': {
      if (active.kind !== 'nap' || !active.plannedSec || active.deadline) return

      const target = Math.max(active.plannedSec, elapsed(active.runningSpans, now)) + 300
      if (target > 180 * 60) return

      active.plannedSec = target
      break
    }
    case 'pauseActivity':
      if (active.status !== 'active') return
      closeSpan(active.runningSpans, stopAt)
      active.status = 'paused'
      break
    case 'resumeActivity':
      if (active.status !== 'paused') return
      active.runningSpans.push({ start: now, end: null })
      active.status = 'active'
      break
    case 'discardActivity':
      s.activities = s.activities.filter((a) => a.id !== active.id)
      s.checkIns = s.checkIns.filter((v) => v.activityId !== active.id)
      if (b && b.confirmedAt === null) {
        s.breaks = s.breaks.filter((v) => v.id !== b.id)
        delete s.runtime.openBreakId
      }
      delete s.runtime.activeRef
      return
    case 'confirmActivity':
      if (
        !Number.isSafeInteger(c.seconds) ||
        c.seconds < 0 ||
        (c.count !== null && (!Number.isSafeInteger(c.count) || c.count < 0))
      )
        return
      closeSpan(active.runningSpans, stopAt)
      active.endedAt = now
      active.status = 'confirmed'
      active.actualSec = c.seconds
      active.count = c.count
      active.source = c.source
      active.countSource =
        c.count === null ? undefined : (c.countSource ?? (c.source === 'pose' ? 'pose' : 'manual'))
      active.durationCorrected = c.corrected
      if (active.countSource === 'pose' || active.countSource === 'sensor')
        active.countCorrected = !!c.countCorrected
      active.corrected = c.corrected || !!active.countCorrected
      clearSwitch(s, active.place, now)
      if (b) {
        b.confirmedAt ??= now
        touch(b, now)
      }
      delete s.runtime.activeRef
      break
  }
  touch(active, now)
}
