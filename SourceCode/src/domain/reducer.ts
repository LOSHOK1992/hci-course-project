import type { Action } from './commands'
import type { Snapshot } from './model'
import { studyRule } from './rules/study'
import { moveRule } from './rules/move'
import { restRule } from './rules/rest'
import { todayRule } from './rules/today'

// Keep one atomic commit per command. No I/O, timers or random IDs in rules.
export function reducer(state: Snapshot, { command: c, stamp }: Action): Snapshot {
  const draft = structuredClone(state)
  draft.savedAt = stamp.now
  switch (c.type) {
    case 'logReading':
    case 'deleteReading':
    case 'logStress':
    case 'shareStress':
    case 'deleteStress':
    case 'studyView':
    case 'recordFatigue':
    case 'restoreReminder':
    case 'toggleSeat':
    case 'startStudy':
    case 'pauseStudy':
    case 'resumeStudy':
    case 'endStudy':
    case 'saveNote':
    case 'respondReminder':
    case 'visibility':
    case 'backfillWalk':
    case 'undoBreak':
      studyRule(draft, c, stamp)
      break
    case 'saveRoute':
    case 'removeRoute':
    case 'turnBack':
    case 'setGoal':
    case 'pauseGoal':
    case 'cancelNextGoal':
    case 'logWalk':
    case 'confirmStretch':
    case 'confirmBreathing':
    case 'startActivity':
    case 'confirmActivity':
    case 'editActivity':
    case 'discardActivity':
    case 'extendNap':
    case 'slowChallenge':
    case 'extendBreak':
    case 'pauseActivity':
    case 'resumeActivity':
      moveRule(draft, c, stamp)
      break
    case 'setSound':
    case 'finishRelax':
    case 'relaxFeedback':
    case 'morning':
    case 'undoClose':
    case 'saveDraft':
    case 'editWindNote':
    case 'endQuiet':
    case 'closeDay':
    case 'saveSleep':
      restRule(draft, c, stamp)
      break
    case 'suggestion':
    case 'setHabit':
    case 'nextHabit':
    case 'pauseHabit':
    case 'resumeHabit':
    case 'markHabit':
    case 'quietTrial':
    case 'deleteRecord':
    case 'preferences':
    case 'checkIn':
    case 'tryAnother':
      todayRule(draft, c, stamp)
      break
    default: {
      const unknown: never = c
      throw new Error('未知操作 ' + String(unknown))
    }
  }
  return draft
}
