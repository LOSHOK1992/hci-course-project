import type {
  SoundPlan,
  HabitConfig,
  Relaxation,
  Suggestion,
  CampusRoute,
  WalkPlan,
  FatigueLabel,
  Goal,
  Activity,
  TimedKind,
  Place,
  Preferences,
} from './model'

export type StudyCommand =
  | { type: 'logReading'; start: number; end: number; recordId?: string }
  | { type: 'deleteReading' | 'deleteStress'; id: string }
  | { type: 'shareStress'; id: string; shared: boolean }
  | { type: 'logStress'; studyId: string; reason: string; shared: boolean }
  | { type: 'studyView'; visible: boolean }
  | { type: 'recordFatigue'; studyId: string; tags: FatigueLabel[] }
  | { type: 'startStudy'; title: string; seated: boolean; previousId?: string; intervalSec: number }
  | {
      type: 'toggleSeat' | 'restoreReminder' | 'pauseStudy' | 'resumeStudy' | 'endStudy'
      studyId: string
    }
  | { type: 'saveNote'; studyId: string; note: string }
  | {
      type: 'respondReminder'
      place?: Place
      reminderId: string
      choice: 'later' | 'defer' | 'mute' | 'walked' | 'studying' | 'skip'
    }
  | { type: 'backfillWalk'; breakId: string; seconds: number }
  | { type: 'undoBreak'; breakId: string; confirmedRevision?: number }
  | { type: 'visibility'; hidden: boolean }

export type MoveCommand =
  | { type: 'saveRoute'; route: CampusRoute }
  | { type: 'removeRoute'; id: string }
  | { type: 'turnBack'; activityId: string }
  | {
      type: 'confirmStretch'
      studyId?: string
      place?: Place
      posture: '坐姿' | '站姿'
      spans: { start: number; end: number }[]
      before?: string
    }
  | {
      type: 'confirmBreathing'
      studyId: string
      spans: { start: number; end: number }[]
      place?: Place
      before?: string
    }
  | { type: 'setGoal'; goal: Pick<Goal, 'unit' | 'target'>; nextWeek: boolean }
  | { type: 'pauseGoal'; paused: boolean }
  | { type: 'cancelNextGoal' }
  | { type: 'logWalk'; start: number; end: number; place?: Place; mergeId?: string }
  | {
      type: 'startActivity'
      kind: TimedKind
      countSource?: Activity['countSource']
      challenge?: Activity['challenge']
      route?: WalkPlan
      suggestionId?: string
      plannedSec: number | null
      place?: Place
      before?: string
      fatigue?: FatigueLabel[]
      name?: string
      exercise?: Activity['exercise']
      deadline?: number
      chime?: boolean
    }
  | { type: 'extendNap' | 'extendBreak' | 'slowChallenge'; activityId: string }
  | { type: 'pauseActivity' | 'resumeActivity' | 'discardActivity'; activityId: string }
  | {
      type: 'confirmActivity'
      activityId: string
      seconds: number
      count: number | null
      source: Activity['source']
      countSource?: Activity['countSource']
      countCorrected?: boolean
      corrected: boolean
    }
  | {
      type: 'editActivity'
      activityId: string
      period?: { start: number; end: number }
      seconds: number
      count?: number | null
      name?: string
    }

export type RestCommand =
  | { type: 'setSound'; plan?: SoundPlan }
  | { type: 'finishRelax'; routine: Relaxation['routine'] }
  | { type: 'relaxFeedback'; id: string; answer?: Relaxation['answer'] }
  | { type: 'morning'; date: string; field: 'quality' | 'energy'; score: number | null }
  | { type: 'undoClose'; windDownId: string }
  | { type: 'editWindNote'; windDownId: string; note: string; archived: boolean }
  | { type: 'saveDraft'; asleepAt?: number; awakeAt?: number }
  | { type: 'endQuiet'; windDownId: string }
  | { type: 'closeDay'; suggestionId?: string; note: string; quietUntil: number }
  | { type: 'saveSleep'; asleepAt: number; awakeAt: number; recordId?: string }

export type TodayCommand =
  | { type: 'setHabit'; config: HabitConfig; tomorrow?: boolean }
  | { type: 'nextHabit'; id: string }
  | { type: 'pauseHabit'; id: string }
  | { type: 'resumeHabit'; id: string }
  | { type: 'markHabit'; id: string; date: string; checked: boolean }
  | { type: 'quietTrial'; place: Place; action: 'start' | 'restore' | 'keep' }
  | ({ type: 'suggestion' } & Pick<Suggestion, 'kind' | 'place' | 'choice'>)
  | { type: 'deleteRecord'; kind: 'activity' | 'sleep'; id: string }
  | { type: 'preferences'; patch: Partial<Preferences> }
  | { type: 'checkIn'; answer: string | null; phase: 'daily' }
  | { type: 'checkIn'; answer: string | null; phase: 'before' | 'after'; activityId: string }
  | { type: 'tryAnother'; activityId: string; enabled: boolean }

export type Command = StudyCommand | MoveCommand | RestCommand | TodayCommand
export type Stamp = { now: number; id: string }
export type Action = { command: Command; stamp: Stamp }
