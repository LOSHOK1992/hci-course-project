import { readingIssue } from '../selectors/usage'
import { timeConflict } from '../selectors/conflicts'
import { saveFatigue } from './fatigue'
import type { StudyCommand, Stamp } from '../commands'
import type { Snapshot } from '../model'
import { currentStudy, currentActivity, currentReminder } from '../selectors'
import { closeSpan } from '../time'
import { meta, pause, finish, schedule, touch } from './shared'

// Mutations are confined to the reducer's private draft.
export function studyRule(s: Snapshot, c: StudyCommand, stamp: Stamp) {
  const { now } = stamp
  if (c.type === 'logReading') {
    if (readingIssue(s, c.start, c.end, now, c.recordId)) return
    if (c.recordId !== undefined) {
      const row = s.readings.find((r) => r.id === c.recordId)
      if (!row) return
      row.start = c.start
      row.end = c.end
      touch(row, now)
    } else s.readings.unshift({ ...meta(stamp, 'read'), start: c.start, end: c.end })
    return
  }
  if (c.type === 'deleteReading') {
    s.readings = s.readings.filter((r) => r.id !== c.id)
    return
  }
  if (c.type === 'deleteStress') {
    s.stress = s.stress.filter((r) => r.id !== c.id)
    return
  }
  if (c.type === 'shareStress') {
    const row = s.stress.find((r) => r.id === c.id)
    if (row) {
      row.shared = c.shared
      touch(row, now)
    }
    return
  }
  if (c.type === 'studyView') {
    if (c.visible) closeSpan(s.studyAway, now)
    else if (s.studyViews.at(-1)?.end === null && s.studyAway.at(-1)?.end !== null)
      s.studyAway.push({ start: now, end: null })
    s.viewTrackingSince ??= now
    if (c.visible) {
      if (s.studyViews.at(-1)?.end !== null) s.studyViews.push({ start: now, end: null })
    } else closeSpan(s.studyViews, now)
    return
  }
  const study = currentStudy(s)
  const r = currentReminder(s)
  if (c.type === 'startStudy') {
    if (study || currentActivity(s) || !Number.isSafeInteger(c.intervalSec) || c.intervalSec < 60)
      return
    const id = meta(stamp, 's').id
    const previous = s.studies.find((v) => v.id === c.previousId)
    const windDown = previous && s.windDowns.find((w) => w.studyId === previous.id)
    s.preferences.intervalSec = c.intervalSec
    s.studies.unshift({
      ...meta(stamp, 's'),
      title: c.title.trim() || '自习',
      note: windDown?.archived ? '' : (windDown?.note ?? previous?.note ?? ''),
      startedAt: now,
      endedAt: null,
      previousId: previous?.id,
      runningSpans: [{ start: now, end: null }],
      seatedSpans: c.seated ? [{ start: now, end: null }] : [],
    })
    s.runtime = { activeRef: { kind: 'study', id } }
    schedule(s, id, stamp)
    return
  }
  if (!study || currentActivity(s) || ('studyId' in c && c.studyId !== study.id)) return
  const running = s.runtime.activeRef?.kind === 'study'
  switch (c.type) {
    case 'logStress': {
      const reason = c.reason.trim()
      if (reason && reason.length <= 60)
        s.stress.unshift({ ...meta(stamp, 'stress'), studyId: study.id, reason, shared: c.shared })
      break
    }
    case 'recordFatigue':
      if (running) saveFatigue(s, study.id, c.tags, stamp)
      break
    case 'pauseStudy':
      if (running) pause(s, study, now)
      break
    case 'resumeStudy': {
      if (running) return
      const open = s.breaks.find((b) => b.id === s.runtime.openBreakId)
      if (open) {
        open.windowEnd = now
        touch(open, now)
      }
      study.runningSpans.push({ start: now, end: null })
      touch(study, now)
      s.runtime = { activeRef: { kind: 'study', id: study.id } }
      if (r?.state !== 'muted') schedule(s, study.id, stamp)
      break
    }
    case 'restoreReminder':
      if (running && r?.state === 'muted') schedule(s, study.id, stamp)
      break
    case 'toggleSeat': {
      if (!running) return
      if (study.seatedSpans.at(-1)?.end === null) pause(s, study, now)
      else study.seatedSpans.push({ start: now, end: null })
      touch(study, now)
      break
    }
    case 'saveNote':
      study.note = c.note
      touch(study, now)
      break
    case 'endStudy':
      finish(s, study, now)
      break
    case 'visibility': {
      if (c.hidden && running) closeSpan(study.seatedSpans, now)
      if (!running || !r || r.state !== 'scheduled') return
      if (c.hidden) {
        s.runtime.lastHiddenAt ??= now
        return
      }
      const from = s.runtime.lastHiddenAt
      delete s.runtime.lastHiddenAt
      if (
        from !== undefined &&
        from < r.dueAt &&
        r.dueAt <= now &&
        r.handledAt === undefined &&
        r.hiddenAt === undefined
      ) {
        r.hiddenAt = from
        r.returnedAt = now
      }
      break
    }
    case 'respondReminder': {
      if (!running || !r || r.id !== c.reminderId || now < r.dueAt || r.state === 'muted') return
      if (s.runtime.pendingUndo && s.runtime.pendingUndo.prior.id !== r.id)
        delete s.runtime.pendingUndo
      const start = r.hiddenAt
      // Old pending reminders only prove the page was hidden through the due time.
      const returnedAt = r.returnedAt ?? r.dueAt
      if (c.choice === 'walked' && start !== undefined && timeConflict(s, start, returnedAt, now))
        return
      // Keep skipped intervals on the old reminder when scheduling the next one.
      if (c.choice !== 'skip') {
        delete r.returnedAt
        delete r.hiddenAt
      }
      r.handledAt = now
      if (c.choice === 'walked' && start !== undefined) {
        const interval = {
          ...meta(stamp, 'b'),
          studyId: study.id,
          reminderId: r.id,
          mode: 'backfill' as const,
          windowStart: start,
          windowEnd: returnedAt,
          confirmedAt: now,
          deductSec: null,
        }
        const activity = meta(stamp, 'a')
        s.runtime.pendingUndo = {
          prior: { ...r },
          breakId: interval.id,
          activityId: activity.id,
          activityRevision: 1,
        }
        s.breaks.unshift(interval)
        s.activities.unshift({
          ...activity,
          kind: 'walk',
          place: c.place,
          breakId: interval.id,
          status: 'confirmed',
          startedAt: null,
          endedAt: null,
          plannedSec: null,
          actualSec: null,
          runningSpans: [],
          count: null,
          source: 'manual',
          corrected: false,
        })
        schedule(s, study.id, stamp)
      } else if (c.choice === 'skip') schedule(s, study.id, stamp)
      else if (c.choice === 'later') schedule(s, study.id, stamp, 300)
      else {
        if (c.choice === 'mute') r.state = 'muted'
        if (c.choice === 'defer') r.state = 'deferred'
        touch(r, now)
      }
      break
    }
    case 'backfillWalk':
    case 'undoBreak': {
      const undo = s.runtime.pendingUndo
      if (!undo || undo.breakId !== c.breakId || undo.prior.studyId !== study.id) return
      const b = s.breaks.find((v) => v.id === undo.breakId)
      const a = s.activities.find((v) => v.id === undo.activityId)
      if (!b || !a) return
      if (
        a.revision !== undo.activityRevision &&
        (c.type !== 'undoBreak' || c.confirmedRevision !== a.revision)
      )
        return
      if (c.type === 'backfillWalk') {
        if (
          !Number.isSafeInteger(c.seconds) ||
          c.seconds < 0 ||
          c.seconds * 1000 > (b.windowEnd ?? now) - b.windowStart
        )
          return
        b.deductSec = a.actualSec = c.seconds
        touch(b, now)
        touch(a, now)
        undo.activityRevision = a.revision
      } else {
        s.activities = s.activities.filter((v) => v.id !== a.id)
        s.checkIns = s.checkIns.filter((v) => v.activityId !== a.id)
        s.breaks = s.breaks.filter((v) => v.id !== b.id)
        s.reminders = s.reminders.filter((v) => v.id !== r?.id && v.id !== undo.prior.id)
        s.reminders.push(undo.prior)
        delete s.runtime.pendingUndo
      }
      break
    }
  }
}
