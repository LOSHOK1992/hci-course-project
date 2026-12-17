import { saveFatigue } from './fatigue'
import { startOfWeek, goalsAt, dayMs } from '../selectors/progress'
import type { MoveCommand, Stamp } from '../commands'
import type { Snapshot } from '../model'
import { currentStudy, currentActivity, mergeWalk, walkIssue } from '../selectors'
import { closeSpan, elapsed, elapsedMs } from '../time'
import { meta, pause, touch } from './shared'
import { clearSwitch, todayRule } from './today'

export function moveRule(s: Snapshot, c: MoveCommand, stamp: Stamp) {
  const { now } = stamp
  const study = currentStudy(s)
  const active = currentActivity(s)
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
  if (c.type === 'startActivity') {
    if (active) return
    if (
      c.deadline !== undefined &&
      (!Number.isSafeInteger(c.deadline) ||
        c.kind !== 'nap' ||
        c.deadline <= now ||
        c.deadline - now > 10800000)
    )
      return
    if (s.runtime.activeRef?.kind === 'study' && study) pause(s, study, now)
    if (study && !s.runtime.openBreakId) {
      const b = meta(stamp, 'b')
      s.breaks.unshift({
        ...b,
        studyId: study.id,
        mode: 'pause',
        windowStart: now,
        windowEnd: null,
        confirmedAt: null,
        deductSec: null,
      })
      s.runtime.openBreakId = b.id
    }
    const a = meta(stamp, 'a')
    s.activities.unshift({
      ...a,
      kind: c.kind,
      name: c.name?.trim().slice(0, 60) || undefined,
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
    if (b?.mode === 'backfill') {
      if (c.seconds * 1000 > (b.windowEnd ?? now) - b.windowStart) return
      b.deductSec = c.seconds
      touch(b, now)
    }
    if (c.count !== undefined) row.count = c.count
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
      active.corrected = c.corrected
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
