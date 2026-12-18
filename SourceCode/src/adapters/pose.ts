import type {
  CounterEvent,
  ExercisePosePort,
  PoseCounterPort,
  PoseCameraPort,
  StretchPosePort,
  CameraFailure,
  VideoExercise,
} from '../ports'
import type { Landmark } from '../domain/posture'
import { StretchRepTracker, type StretchStep, type StretchView } from '../domain/stretchRecognition'
import { ReachTracker, type Side, type Round } from '../domain/reach'
import { ExerciseRepTracker } from '../domain/exerciseRecognition'
import type { openVision } from './vision'

export class PoseCounter implements PoseCounterPort {
  private tracker: ReachTracker
  private camera: PoseCamera
  constructor(video: HTMLVideoElement, side: Side, round?: Round) {
    this.tracker = new ReachTracker(side, round)
    this.camera = new PoseCamera(video, 95)
  }
  begin(practice = false) {
    this.tracker.begin(practice)
  }
  slow() {
    this.tracker.slow()
  }
  start(_id: string, emit: (event: CounterEvent) => void, signal: AbortSignal) {
    let count = 0
    return this.camera.start(
      signal,
      (points, at) => {
        const view = this.tracker.update(points, at)
        emit({ type: 'frame', view })
        if (view.count !== count) {
          count = view.count
          emit({ type: 'sample', count, source: 'pose' })
        }
      },
      (state) => emit({ type: 'status', state }),
      () => emit({ type: 'status', state: 'ready' }),
    )
  }
  stop() {
    this.camera.stop()
  }
}

export class ExercisePoseCounter implements ExercisePosePort {
  private tracker: ExerciseRepTracker
  private camera: PoseCamera

  constructor(
    private video: HTMLVideoElement,
    exercise: VideoExercise,
  ) {
    this.tracker = new ExerciseRepTracker(exercise)
    this.camera = new PoseCamera(video, 95)
  }

  start(
    signal: AbortSignal,
    onCount: (count: number) => void,
    onStatus: (state: 'ready' | 'denied' | 'unavailable') => void,
  ) {
    let count = 0
    return this.camera.start(
      signal,
      (points, at) => {
        const view = this.tracker.update(
          points,
          at,
          this.video.videoWidth && this.video.videoHeight
            ? this.video.videoWidth / this.video.videoHeight
            : 4 / 3,
        )
        if (view.count !== count) {
          count = view.count
          onCount(count)
        }
      },
      (reason) => onStatus(reason === 'denied' ? 'denied' : 'unavailable'),
      () => onStatus('ready'),
    )
  }

  stop() {
    this.camera.stop()
  }
}

export class StretchPoseCounter implements StretchPosePort {
  private tracker = new StretchRepTracker()
  private camera: PoseCamera
  private step: StretchStep = 0

  constructor(video: HTMLVideoElement) {
    this.camera = new PoseCamera(video, 95)
  }

  start(
    signal: AbortSignal,
    step: StretchStep,
    onCount: (count: number, step: StretchStep) => void,
    onFrame: (view: StretchView) => void,
    onStatus: (state: 'ready' | 'denied' | 'unavailable') => void,
  ) {
    this.step = step
    return this.camera.start(
      signal,
      (points, at) => {
        const view = this.tracker.update(points, at, this.step)
        onFrame(view)
        if (view.count !== this.trackerCount) {
          this.trackerCount = view.count
          onCount(view.count, this.step)
        }
      },
      (reason) => onStatus(reason === 'denied' ? 'denied' : 'unavailable'),
      () => onStatus('ready'),
    )
  }

  private trackerCount = 0

  setStep(step: StretchStep) {
    if (step === this.step) return
    this.step = step
    this.tracker = new StretchRepTracker()
    this.trackerCount = 0
  }

  stop() {
    this.camera.stop()
  }
}

// One stream per explicit start. Both features release tracks on abort,
// including when permission arrives after the user has left the page.
export class PoseCamera implements PoseCameraPort {
  private stream?: MediaStream
  private model?: Awaited<ReturnType<typeof openVision>>
  private frame = 0
  private timeout = 0
  private stopped = false
  constructor(
    private video: HTMLVideoElement,
    private interval: number,
  ) {}
  async start(
    signal: AbortSignal,
    frame: (points: readonly Landmark[], at: number) => void,
    failure: (reason: CameraFailure) => void,
    ready?: () => void,
  ) {
    if (this.stopped || signal.aborted) return
    signal.addEventListener('abort', () => this.stop(), { once: true })
    const fail = (error?: unknown) => {
      if (this.stopped) return
      this.stop()
      failure(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'denied'
          : 'unavailable',
      )
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) return fail()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      if (this.stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      stream.getVideoTracks().forEach((t) => t.addEventListener('ended', fail, { once: true }))
      this.timeout = window.setTimeout(fail, 30000)
      this.video.srcObject = stream
      await this.video.play()
      if (this.stopped) return
      const { openVision } = await import('./vision')
      if (this.stopped) return
      const model = await openVision()
      if (this.stopped) {
        model.close()
        return
      }
      this.model = model
      window.clearTimeout(this.timeout)
      ready?.()
      let previous = -1,
        last = -Infinity,
        lastSeen = performance.now()
      const tick = (now: number) => {
        if (this.stopped) return
        try {
          if (
            this.video.readyState >= 2 &&
            now - last >= this.interval &&
            this.video.currentTime !== previous
          ) {
            previous = this.video.currentTime
            last = lastSeen = now
            frame(model.detect(this.video, now), now)
          } else if (now - lastSeen > 4000) return fail()
          else if (now - lastSeen > 750 && now - last >= 200) {
            last = now
            frame([], now)
          }
        } catch (error) {
          return fail(error)
        }
        if (!this.stopped) this.frame = requestAnimationFrame(tick)
      }
      this.frame = requestAnimationFrame(tick)
    } catch (error) {
      fail(error)
    }
  }
  stop() {
    if (this.stopped) return
    this.stopped = true
    cancelAnimationFrame(this.frame)
    window.clearTimeout(this.timeout)
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.video.srcObject === this.stream) this.video.srcObject = null
    this.stream = undefined
    this.model?.close()
    this.model = undefined
  }
}
