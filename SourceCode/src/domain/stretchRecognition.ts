import type { Landmark } from './posture'

export type StretchStep = 0 | 1 | 2

type Pose = { active: boolean; resting: boolean } | { gap: number } | { direction: -1 | 0 | 1 }
export type StretchTrackedPoint = { index: number; name: string; point?: Landmark }
export type StretchView = { count: number; valid: boolean; tracked: StretchTrackedPoint[] }

const trackedParts: Record<StretchStep, { index: number; name: string }[]> = {
  0: [
    { index: 7, name: '左耳' },
    { index: 8, name: '右耳' },
    { index: 11, name: '左肩' },
    { index: 12, name: '右肩' },
  ],
  1: [
    { index: 11, name: '左肩' },
    { index: 12, name: '右肩' },
    { index: 13, name: '左肘' },
    { index: 14, name: '右肘' },
  ],
  2: [
    { index: 0, name: '鼻尖' },
    { index: 11, name: '左肩' },
    { index: 12, name: '右肩' },
  ],
}

function visible(point: Landmark | undefined) {
  return (
    !!point &&
    (point.visibility ?? 0) >= 0.45 &&
    point.x > 0.02 &&
    point.x < 0.98 &&
    point.y > 0.02 &&
    point.y < 0.98
  )
}

export class StretchRepTracker {
  count = 0
  private step?: StretchStep
  private phase: 'start' | 'ready' | 'active' | 'opposite' = 'start'
  private since?: number
  private held?: string
  private firstDirection?: -1 | 1
  private lastAt = -Infinity
  private shrugBaseline?: number

  update(points: readonly Landmark[], at: number, step: StretchStep): StretchView {
    const tracked = trackedParts[step].map(({ index, name }) => ({
      index,
      name,
      point: visible(points[index]) ? points[index] : undefined,
    }))
    if (step !== this.step || at <= this.lastAt || at - this.lastAt > 1500) {
      this.resetPhase()
      this.step = step
    }
    this.lastAt = at
    const pose = this.read(points, step)
    if (!pose) {
      this.resetPhase()
      return { count: this.count, valid: false, tracked }
    }

    if ('direction' in pose) this.updateHead(pose.direction, at)
    else if ('gap' in pose) this.updateShrug(pose.gap, at)
    else this.updateCycle(pose, at)
    return { count: this.count, valid: true, tracked }
  }

  private read(points: readonly Landmark[], step: StretchStep): Pose | undefined {
    if (step === 2) {
      if (![0, 11, 12].every((index) => visible(points[index]))) return
      const shoulders = points[11]!.x - points[12]!.x
      const width = Math.abs(shoulders)
      if (width < 0.08) return
      const offset = (points[0]!.x - (points[11]!.x + points[12]!.x) / 2) / width
      return { direction: offset > 0.08 ? 1 : offset < -0.08 ? -1 : 0 }
    }

    const required = step === 0 ? [7, 8, 11, 12] : [11, 12, 13, 14]
    if (!required.every((index) => visible(points[index]))) return
    const width = Math.abs(points[11]!.x - points[12]!.x)
    if (width < 0.08) return

    if (step === 0) {
      const ears = (points[7]!.y + points[8]!.y) / 2
      const shoulders = (points[11]!.y + points[12]!.y) / 2
      const gap = (shoulders - ears) / width
      return { gap }
    }

    const center = (points[11]!.x + points[12]!.x) / 2
    const left = points[13]!
    const right = points[14]!
    const leftDistance = Math.abs(left.x - center)
    const rightDistance = Math.abs(right.x - center)
    const open =
      (left.x - center) * (right.x - center) < 0 &&
      left.y < points[11]!.y + width * 0.55 &&
      right.y < points[12]!.y + width * 0.55 &&
      leftDistance > width * 0.45 &&
      leftDistance < width * 1.6 &&
      rightDistance > width * 0.45 &&
      rightDistance < width * 1.6
    const lowered =
      left.y > points[11]!.y + width * 0.55 &&
      left.y < points[11]!.y + width * 1.9 &&
      right.y > points[12]!.y + width * 0.55 &&
      right.y < points[12]!.y + width * 1.9 &&
      leftDistance < width * 0.9 &&
      rightDistance < width * 0.9
    return { active: open, resting: lowered }
  }

  private updateCycle(pose: { active: boolean; resting: boolean }, at: number) {
    if (this.phase === 'start') {
      if (this.hold(pose.resting, 'rest', at)) this.phase = 'ready'
    } else if (this.phase === 'ready') {
      if (this.hold(pose.active, 'active', at)) this.phase = 'active'
    } else if (this.hold(pose.resting, 'rest', at)) {
      this.count += 1
      this.phase = 'ready'
    }
  }

  private updateShrug(gap: number, at: number) {
    if (this.phase === 'start') {
      this.shrugBaseline ??= gap
      if (this.hold(true, 'rest', at)) this.phase = 'ready'
    } else if (this.phase === 'ready') {
      if (this.hold(gap < this.shrugBaseline! - 0.08, 'active', at)) this.phase = 'active'
    } else if (this.hold(gap > this.shrugBaseline! - 0.04, 'rest', at)) {
      this.count += 1
      this.phase = 'ready'
      this.shrugBaseline = gap
    }
  }

  private updateHead(direction: -1 | 0 | 1, at: number) {
    if (this.phase === 'start') {
      if (this.hold(direction === 0, 'center', at)) this.phase = 'ready'
    } else if (this.phase === 'ready') {
      if (direction !== 0 && this.hold(true, String(direction), at)) {
        this.firstDirection = direction
        this.phase = 'active'
      } else if (direction === 0) {
        this.hold(false, '', at)
      }
    } else if (this.phase === 'active') {
      if (
        this.firstDirection !== undefined &&
        direction === -this.firstDirection &&
        this.hold(true, String(direction), at)
      ) {
        this.phase = 'opposite'
      } else if (direction === this.firstDirection || direction === 0) {
        this.hold(false, '', at)
      }
    } else if (this.hold(direction === 0, 'center', at)) {
      this.count += 1
      this.phase = 'ready'
      this.firstDirection = undefined
    }
  }

  private hold(condition: boolean, key: string, at: number) {
    if (!condition || (this.held !== undefined && this.held !== key)) {
      this.since = undefined
      this.held = undefined
      if (!condition) return false
    }
    this.held = key
    this.since ??= at
    return at - this.since >= 90
  }

  private resetPhase() {
    this.phase = 'start'
    this.since = undefined
    this.held = undefined
    this.firstDirection = undefined
    this.shrugBaseline = undefined
  }
}
