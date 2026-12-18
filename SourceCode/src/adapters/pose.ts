import type { CounterEvent, PoseCounterPort } from '../ports'
import { ReachTracker, type Side, type Round } from '../domain/reach'
import type { openVision } from './vision'

export class PoseCounter implements PoseCounterPort {
  private tracker: ReachTracker
  private stream?: MediaStream
  private model?: Awaited<ReturnType<typeof openVision>>
  private frame = 0
  private timeout = 0
  private stopped = false
  constructor(
    private video: HTMLVideoElement,
    side: Side,
    round?: Round,
  ) {
    this.tracker = new ReachTracker(side, round)
  }
  begin(practice = false) {
    this.tracker.begin(practice)
  }
  slow() {
    this.tracker.slow()
  }
  async start(_id: string, emit: (event: CounterEvent) => void, signal: AbortSignal) {
    if (this.stopped || signal.aborted) return
    signal.addEventListener('abort', () => this.stop(), { once: true })
    const fail = (error?: unknown) => {
      if (this.stopped) return
      this.stop()
      emit({
        type: 'status',
        state:
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'denied'
            : 'unavailable',
      })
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
      emit({ type: 'status', state: 'ready' })
      let previous = -1,
        last = -Infinity,
        lastSeen = performance.now(),
        count = 0
      const tick = (now: number) => {
        if (this.stopped) return
        try {
          if (
            this.video.readyState >= 2 &&
            now - last >= 95 &&
            this.video.currentTime !== previous
          ) {
            previous = this.video.currentTime
            last = lastSeen = now
            const view = this.tracker.update(model.detect(this.video, now), now)
            emit({ type: 'frame', view })
            if (view.count !== count) {
              count = view.count
              emit({ type: 'sample', count, source: 'pose' })
            }
          } else if (now - lastSeen > 4000) return fail()
          else if (now - lastSeen > 750 && now - last >= 200) {
            last = now
            emit({ type: 'frame', view: this.tracker.update([], now) })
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
