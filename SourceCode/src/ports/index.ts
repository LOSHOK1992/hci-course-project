import type { Place, Snapshot, SoundPlan } from '../domain/model'
import type { WeatherSnapshot } from '../domain/weather'
export type { Place }
export interface Clock {
  now(): number
}
export interface SnapshotStore {
  load(): Snapshot | null
  save(value: Snapshot): void
  clear(): void
}

export type ActivityKind = 'study' | 'break' | 'move' | 'nap' | 'sleepPrep' | 'idle'
export interface AvatarView {
  activity: ActivityKind
  reminder: 'none' | 'due' | 'deferred'
  muted: boolean
  reducedMotion: boolean
}
export interface AvatarPort {
  mount(
    target: HTMLElement,
    initial: Readonly<AvatarView>,
  ): { update(view: Readonly<AvatarView>): void; dispose(): void }
}
export interface ContextHint {
  place?: Place
  availableSec?: number
  source: 'manual' | 'inferred'
  reasons: readonly string[]
  observedAt: number
  expiresAt: number
}
export interface ContextPort {
  read(now: number, signal: AbortSignal): Promise<ContextHint | null>
}

export type CounterEvent =
  | { type: 'frame'; view: import('../domain/reach').ReachView }
  | { type: 'sample'; count: number; source: 'manual' | 'pose' }
  | { type: 'status'; state: 'ready' | 'lost' | 'denied' | 'unavailable' }
export interface CounterPort {
  input?(count: number): void
  start(activityId: string, emit: (event: CounterEvent) => void, signal: AbortSignal): Promise<void>
  stop(): void
}
export interface PoseCounterPort extends CounterPort {
  begin(practice?: boolean): void
  slow(): void
}
export interface ExercisePosePort {
  start(
    signal: AbortSignal,
    onCount: (count: number) => void,
    onStatus: (state: 'ready' | 'denied' | 'unavailable') => void,
  ): Promise<void>
  stop(): void
}
export interface StretchPosePort {
  start(
    signal: AbortSignal,
    step: import('../domain/stretchRecognition').StretchStep,
    onCount: (count: number, step: import('../domain/stretchRecognition').StretchStep) => void,
    onFrame: (view: import('../domain/stretchRecognition').StretchView) => void,
    onStatus: (state: 'ready' | 'denied' | 'unavailable') => void,
  ): Promise<void>
  setStep(step: import('../domain/stretchRecognition').StretchStep): void
  stop(): void
}
export type CameraFailure = 'denied' | 'unavailable'
export interface PoseCameraPort {
  start(
    signal: AbortSignal,
    frame: (points: readonly import('../domain/posture').Landmark[], at: number) => void,
    fail: (reason: CameraFailure) => void,
    ready?: () => void,
  ): Promise<void>
  stop(): void
}
export interface SoundPort {
  play(
    plan: SoundPlan,
    now: () => number,
    change: (status: 'playing' | 'blocked' | 'ended') => void,
  ): Promise<void>
  tune(plan: SoundPlan, now: number): void
  stop(): void
  dispose(): void
}
export type MotionStartResult = 'started' | 'denied' | 'unsupported' | 'insecure' | 'cancelled'
export interface PhoneMotionPort {
  start(
    onCount: (count: number) => void,
    mode?: 'repetitions' | 'steps',
  ): Promise<MotionStartResult>
  stop(): void
}
export type { VideoExercise } from '../domain/exerciseRecognition'
export interface Services {
  sound: () => SoundPort
  clock: Clock
  store: SnapshotStore
  avatar: AvatarPort
  context: ContextPort
  weather: (signal?: AbortSignal) => Promise<WeatherSnapshot>
  phoneMotion: () => PhoneMotionPort
  counter: () => CounterPort
  exerciseCounter: (
    video: HTMLVideoElement,
    exercise: import('../domain/exerciseRecognition').VideoExercise,
  ) => ExercisePosePort
  stretchCounter: (video: HTMLVideoElement) => StretchPosePort
  postureCamera: (video: HTMLVideoElement) => PoseCameraPort
  poseCounter: (
    video: HTMLVideoElement,
    side: 'left' | 'right',
    round?: import('../domain/reach').Round,
  ) => PoseCounterPort
  newId(): string
}
