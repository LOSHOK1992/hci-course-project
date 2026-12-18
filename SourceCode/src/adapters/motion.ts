import type { MotionStartResult, PhoneMotionPort } from '../ports'

export type MotionSample = Pick<DeviceMotionEvent, 'rotationRate' | 'acceleration'>

export function motionIntensity(event: MotionSample) {
  const rates = event.rotationRate
  const angularSpeed = rates
    ? Math.max(...[rates.alpha, rates.beta, rates.gamma].map((value) => Math.abs(value ?? 0)))
    : 0
  const acceleration = event.acceleration
  const linearAcceleration = acceleration
    ? Math.hypot(acceleration.x ?? 0, acceleration.y ?? 0, acceleration.z ?? 0)
    : 0
  const intensity = Math.max(angularSpeed / 25, linearAcceleration / 1.5)
  return Number.isFinite(intensity) ? intensity : undefined
}

export class MotionRepCounter {
  count = 0
  private armed = true
  private firstPulseAt?: number

  update(intensity: number | undefined, at: number) {
    if (this.firstPulseAt !== undefined && at - this.firstPulseAt > 1600)
      this.firstPulseAt = undefined
    if (intensity === undefined) return false
    if (intensity < 0.4) {
      this.armed = true
      return false
    }
    if (intensity < 1 || !this.armed) return false
    this.armed = false
    if (this.firstPulseAt === undefined) {
      this.firstPulseAt = at
      return false
    }
    const gap = at - this.firstPulseAt
    if (gap < 250 || gap > 1600) {
      this.firstPulseAt = at
      return false
    }
    this.firstPulseAt = undefined
    this.count += 1
    return true
  }
}

export class MotionStepCounter {
  count = 0
  private armed = true
  private lastStepAt = -Infinity

  update(intensity: number | undefined, at: number) {
    if (intensity === undefined) return false
    if (intensity < 0.45) this.armed = true
    if (intensity < 0.85 || !this.armed || at - this.lastStepAt < 250) return false
    this.armed = false
    this.lastStepAt = at
    this.count += 1
    return true
  }
}

export class BrowserPhoneMotion implements PhoneMotionPort {
  private listener?: (event: DeviceMotionEvent) => void
  private stopped = false

  async start(
    onCount: (count: number) => void,
    mode: 'repetitions' | 'steps' = 'repetitions',
  ): Promise<MotionStartResult> {
    if (!window.isSecureContext) return 'insecure'
    if (typeof DeviceMotionEvent === 'undefined') return 'unsupported'

    const motionConstructor = DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>
    }
    if (motionConstructor.requestPermission) {
      try {
        if ((await motionConstructor.requestPermission()) !== 'granted') return 'denied'
      } catch {
        return 'denied'
      }
    }
    if (this.stopped) return 'cancelled'

    const counter = mode === 'steps' ? new MotionStepCounter() : new MotionRepCounter()
    this.listener = (event) => {
      if (counter.update(motionIntensity(event), event.timeStamp)) onCount(counter.count)
    }
    window.addEventListener('devicemotion', this.listener)
    return 'started'
  }

  stop() {
    this.stopped = true
    if (this.listener) window.removeEventListener('devicemotion', this.listener)
    this.listener = undefined
  }
}
