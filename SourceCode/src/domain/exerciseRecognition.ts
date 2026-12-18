import type { Landmark } from './posture'

export type VideoExercise = 'squat' | 'jumping-jack'

type ExercisePose = {
  count: number
  valid: boolean
}

function visible(point: Landmark | undefined) {
  return (
    !!point &&
    (point.visibility ?? 0) >= 0.55 &&
    point.x > 0.02 &&
    point.x < 0.98 &&
    point.y > 0.02 &&
    point.y < 0.98
  )
}

function angleAt(a: Landmark, b: Landmark, c: Landmark, aspect: number) {
  const abx = (a.x - b.x) * aspect
  const aby = a.y - b.y
  const cbx = (c.x - b.x) * aspect
  const cby = c.y - b.y
  const denominator = Math.hypot(abx, aby) * Math.hypot(cbx, cby)
  if (!denominator) return 0
  const cosine = Math.max(-1, Math.min(1, (abx * cbx + aby * cby) / denominator))
  return (Math.acos(cosine) * 180) / Math.PI
}

export class ExerciseRepTracker {
  count = 0
  private phase: 'start' | 'ready' | 'active' = 'start'
  private since?: number
  private activeAt = 0
  private lastAt = -Infinity

  constructor(private readonly exercise: VideoExercise) {}

  update(points: readonly Landmark[], at: number, aspect = 4 / 3): ExercisePose {
    if (at <= this.lastAt || at - this.lastAt > 1500) this.resetPhase()
    this.lastAt = at
    const pose =
      this.exercise === 'squat'
        ? this.squat(points, aspect)
        : this.jumpingJack(points)
    if (!pose) {
      this.resetPhase()
      return { count: this.count, valid: false }
    }

    const { active, resting } = pose
    if (this.phase === 'start') {
      if (this.hold(resting, at)) {
        this.phase = 'ready'
        this.since = undefined
      }
    } else if (this.phase === 'ready') {
      if (this.hold(active, at)) {
        this.phase = 'active'
        this.activeAt = at
        this.since = undefined
      }
    } else if (this.hold(resting, at) && at - this.activeAt >= 250) {
      this.count += 1
      this.phase = 'ready'
      this.since = undefined
    }
    return { count: this.count, valid: true }
  }

  private squat(points: readonly Landmark[], aspect: number) {
    const required = [23, 24, 25, 26, 27, 28]
    if (!required.every((index) => visible(points[index]))) return
    const left = angleAt(points[23]!, points[25]!, points[27]!, aspect)
    const right = angleAt(points[24]!, points[26]!, points[28]!, aspect)
    const knee = (left + right) / 2
    return { active: knee < 115, resting: knee > 150 }
  }

  private jumpingJack(points: readonly Landmark[]) {
    const required = [11, 12, 15, 16, 27, 28]
    if (!required.every((index) => visible(points[index]))) return
    const shoulderWidth = Math.abs(points[11]!.x - points[12]!.x)
    if (shoulderWidth < 0.08) return
    const ankleWidth = Math.abs(points[27]!.x - points[28]!.x)
    const armsRaised =
      points[15]!.y < points[11]!.y - 0.08 && points[16]!.y < points[12]!.y - 0.08
    const legsApart = ankleWidth > shoulderWidth * 1.4
    const armsDown =
      points[15]!.y > points[11]!.y - 0.02 && points[16]!.y > points[12]!.y - 0.02
    const legsTogether = ankleWidth < shoulderWidth * 1.2
    return { active: armsRaised && legsApart, resting: armsDown && legsTogether }
  }

  private hold(condition: boolean, at: number) {
    if (!condition) {
      this.since = undefined
      return false
    }
    this.since ??= at
    return at - this.since >= 120
  }

  private resetPhase() {
    this.phase = 'start'
    this.since = undefined
  }
}
