import { z } from 'zod'

const instant = z.number().int().nonnegative().max(8640000000000000)
const seconds = z.number().int().nonnegative()
const id = z.string().min(1)
const entity = z.object({
  id,
  createdAt: instant,
  updatedAt: instant,
  revision: z.number().int().positive(),
})
const span = z
  .object({ start: instant, end: instant.nullable() })
  .refine((s) => s.end === null || s.end >= s.start)
const study = entity.extend({
  title: z.string(),
  note: z.string(),
  startedAt: instant,
  endedAt: instant.nullable(),
  previousId: id.optional(),
  runningSpans: z.array(span),
  seatedSpans: z.array(span),
})
const reminder = entity.extend({
  studyId: id,
  dueAt: instant,
  state: z.enum(['scheduled', 'deferred', 'muted', 'handled']),
  hiddenAt: instant.optional(),
  returnedAt: instant.optional(),
  handledAt: instant.optional(),
  nextDueAt: instant.optional(),
})
const interval = entity.extend({
  studyId: id,
  reminderId: id.optional(),
  mode: z.enum(['pause', 'backfill']),
  windowStart: instant,
  windowEnd: instant.nullable(),
  confirmedAt: instant.nullable(),
  deductSec: seconds.nullable(),
})
export const places = ['library', 'classroom', 'dorm', 'outdoor'] as const
const landmark = z.string().trim().min(1).max(16)
export const campusRoute = z.object({
  stops: z
    .array(landmark)
    .min(2)
    .max(5)
    .refine((stops) => new Set(stops).size === stops.length),
  minutes: z.number().int().min(1).max(90),
  checkedOn: z.iso.date().nullable(),
})
export type CampusRoute = z.infer<typeof campusRoute>
const walkPlan = campusRoute.extend({ roundTrip: z.boolean(), turnSec: seconds.optional() })
export type WalkPlan = z.infer<typeof walkPlan>
export const challengePlan = z.object({
  target: z.union([z.literal(4), z.literal(6), z.literal(10)]),
  pauseSec: z.union([z.literal(1), z.literal(3)]),
})
export type ChallengePlan = z.infer<typeof challengePlan>
const activity = entity.extend({
  challenge: challengePlan.optional(),
  route: walkPlan.optional(),
  name: z.string().max(60).optional(),
  exercise: z.enum(['squat', 'jumping-jack']).optional(),
  deadline: instant.optional(),
  chime: z.boolean().optional(),
  place: z.enum(places).optional(),
  kind: z.enum(['walk', 'run', 'ball', 'other', 'reach', 'break', 'nap', 'breathing', 'stretch']),
  breakId: id.optional(),
  status: z.enum(['active', 'paused', 'confirmed']),
  startedAt: instant.nullable(),
  endedAt: instant.nullable(),
  runningSpans: z.array(span),
  plannedSec: seconds.nullable(),
  actualSec: seconds.nullable(),
  count: seconds.nullable(),
  source: z.enum(['manual', 'timer', 'pose']),
  countSource: z.enum(['manual', 'pose', 'sensor']).optional(),
  durationCorrected: z.boolean().optional(),
  countCorrected: z.boolean().optional(),
  corrected: z.boolean(),
})
export const scenes = ['雨声', '风声', '白噪音'] as const
export const soundPlan = z.object({
  scene: z.enum(scenes),
  volume: z.number().int().min(0).max(100),
  muted: z.boolean(),
  fade: z.union([z.literal(0), z.literal(10), z.literal(30)]),
  until: instant,
  preview: z.boolean(),
})
export type SoundPlan = z.infer<typeof soundPlan>
export const routines = ['简短引导', '呼吸练习', '环境音'] as const
export const relaxAnswers = ['放松些了', '没变化', '仍然紧张', '不确定'] as const
const relaxation = entity.extend({
  routine: z.enum(routines),
  answer: z.enum(relaxAnswers).optional(),
})
export type Relaxation = z.infer<typeof relaxation>
const windDown = entity.extend({
  studyId: id.optional(),
  note: z.string(),
  closedAt: instant,
  quietUntil: instant,
  undoneAt: instant.optional(),
  priorNote: z.string().optional(),
  archived: z.boolean().optional(),
})
const sleep = entity
  .extend({ asleepAt: instant, awakeAt: instant, status: z.literal('confirmed') })
  .refine((s) => s.awakeAt > s.asleepAt)
export const fatigueLabels = ['眼睛疲劳', '肩颈不适', '注意力下降'] as const
export type FatigueLabel = (typeof fatigueLabels)[number]
const goal = z.object({
  unit: z.enum(['count', 'minutes']),
  target: z.number().int().positive().max(10080),
  startsOn: instant,
})
export type Goal = z.infer<typeof goal>
const checkIn = entity.extend({
  studyId: id.optional(),
  activityId: id.optional(),
  sleepId: id.optional(),
  phase: z.enum(['before', 'after', 'daily', 'study']),
  tags: z.array(z.string()),
  answer: z.string().nullable(),
  recordedAt: instant,
  tryAnother: z.boolean().optional(),
})
const score = z.number().int().min(1).max(5)
const morning = z.object({
  date: z.iso.date(),
  quality: score.optional(),
  energy: score.optional(),
})
export type Morning = z.infer<typeof morning>
const suggestion = z.object({
  id,
  at: instant,
  place: z.enum(places).optional(),
  kind: z.enum(['break', 'walk', 'other', 'night']),
  choice: z.enum(['accept', 'replace', 'later', 'dismiss', 'inconvenient']),
  activityId: id.optional(),
  windDownId: id.optional(),
})
export type Suggestion = z.infer<typeof suggestion>
export const habitKinds = ['自习时主动休息一次', '每天步行一次', '午休一次'] as const
export const habitConfig = z.object({
  behavior: z.enum(habitKinds),
  place: z.enum(places).optional(),
  days: z.union([z.literal(3), z.literal(7), z.literal(14)]),
  target: z.number().int().min(1).max(14),
})
const habit = habitConfig
  .extend({
    id,
    start: instant,
    end: instant,
    manual: z.array(z.iso.date()),
    pauses: z.array(span),
  })
  .refine((h) => h.target <= h.days && h.end >= h.start)
export type Habit = z.infer<typeof habit>
export type HabitConfig = z.infer<typeof habitConfig>
const quietTrial = z.object({ place: z.enum(places), start: instant, end: instant })
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const snapshotSchema = z
  .object({
    schemaVersion: z.literal(1),
    savedAt: instant,
    studies: z.array(study),
    reminders: z.array(reminder),
    breaks: z.array(interval),
    activities: z.array(activity),
    routes: z.array(campusRoute.extend({ id, checkedOn: z.iso.date() })).default([]),
    sound: soundPlan.optional(),
    relaxations: z.array(relaxation).default([]),
    windDowns: z.array(windDown),
    sleep: z.array(sleep),
    mornings: z.array(morning).default([]),
    studyViews: z.array(span).default([]),
    studyAway: z.array(span).default([]),
    readings: z
      .array(entity.extend({ start: instant, end: instant }).refine((r) => r.start < r.end))
      .default([]),
    stress: z
      .array(entity.extend({ studyId: id, reason: z.string().min(1).max(60), shared: z.boolean() }))
      .default([]),
    viewTrackingSince: instant.optional(),
    suggestions: z.array(suggestion).default([]),
    habits: z.array(habit).default([]),
    quietTrials: z.array(quietTrial).default([]),
    sleepDraft: z.object({ asleepAt: instant.optional(), awakeAt: instant.optional() }).optional(),
    checkIns: z.array(checkIn),
    movementGoal: z
      .object({ current: goal, next: goal.optional(), paused: z.boolean() })
      .optional(),
    preferences: z.object({
      intervalSec: seconds.min(60),
      quietPlaces: z.array(z.enum(places)),
      quietConfigured: z.boolean().optional(),
      restSound: z.boolean().optional(),
      closeTime: z.string().optional(),
      sleepTarget: z.object({ bed: clockTime, wake: clockTime }).optional(),
      reducedMotion: z.boolean(),
      showAvatar: z.boolean(),
    }),
    runtime: z.object({
      activeRef: z.object({ kind: z.enum(['study', 'activity']), id }).optional(),
      suspendedStudyId: id.optional(),
      openBreakId: id.optional(),
      lastHiddenAt: instant.optional(),
      pendingUndo: z
        .object({ breakId: id, activityId: id, prior: reminder, activityRevision: z.number() })
        .optional(),
    }),
  })
  .superRefine((s, ctx) => {
    const active = s.runtime.activeRef
    const exists = (key: string) => s.studies.some((item) => item.id === key)
    if (
      (active &&
        (active.kind === 'study'
          ? !exists(active.id)
          : !s.activities.some((a) => a.id === active.id && a.status !== 'confirmed'))) ||
      (s.runtime.suspendedStudyId && !exists(s.runtime.suspendedStudyId)) ||
      s.reminders.some((r) => !exists(r.studyId)) ||
      s.breaks.some((b) => !exists(b.studyId)) ||
      s.activities.some((a) => a.breakId && !s.breaks.some((b) => b.id === a.breakId))
    ) {
      ctx.addIssue({ code: 'custom', message: '记录关联不完整' })
    }
  })
export type Snapshot = z.infer<typeof snapshotSchema>
export type StudySession = z.infer<typeof study>
export type Reminder = z.infer<typeof reminder>
export type StudyBreak = z.infer<typeof interval>
export type Activity = z.infer<typeof activity>
export type TimedKind = Exclude<Activity['kind'], 'breathing' | 'stretch'>
export type SleepRecord = z.infer<typeof sleep>
export type WindDown = z.infer<typeof windDown>
export type CheckIn = z.infer<typeof checkIn>
export type Span = z.infer<typeof span>
export type Place = (typeof places)[number]
export type Preferences = Snapshot['preferences']

export function initialState(): Snapshot {
  return {
    schemaVersion: 1,
    savedAt: 0,
    studies: [],
    reminders: [],
    breaks: [],
    activities: [],
    routes: [],
    relaxations: [],
    windDowns: [],
    sleep: [],
    mornings: [],
    studyViews: [],
    studyAway: [],
    readings: [],
    stress: [],
    suggestions: [],
    habits: [],
    quietTrials: [],
    checkIns: [],
    runtime: {},
    preferences: {
      intervalSec: 3000,
      quietPlaces: [],
      quietConfigured: true,
      reducedMotion: false,
      showAvatar: true,
    },
  }
}
