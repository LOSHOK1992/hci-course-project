export type Side = 'left' | 'right'
type Point = { x: number; y: number; visibility?: number }
type Stage = 'lower' | 'raise' | 'ready' | 'countdown' | 'base' | 'lift' | 'return'
export type ReachView = {
  stage: Stage
  lost: boolean
  count: number
  remaining: number
  wrist?: { x: number; y: number }
  target?: number
  completed?: boolean
}

function visible(p: Point | undefined): p is Point {
  return (
    !!p && (p.visibility ?? 0) >= 0.55 && p.x > 0.015 && p.x < 0.985 && p.y > 0.015 && p.y < 0.985
  )
}

// MediaPipe indices 11–16: shoulders, elbows and wrists. Values are relative
// to the selected shoulder, not to the phone's position on the desk.
export class ReachTracker {
  private stage: Stage = 'lower'
  private low = 0
  private high = 0
  private last = -Infinity
  private since: number | undefined
  private samples: number[] = []
  private lost = true
  private countdown?: number
  private count = 0
  private lastRep = -Infinity
  constructor(private side: Side) {}
  private enter(next: Stage) {
    this.stage = next
    this.since = undefined
    this.samples = []
  }
  private hold(value: number, at: number, valid: boolean, duration = 200) {
    if (!valid) {
      this.since = undefined
      this.samples = []
      return
    }
    this.since ??= at
    this.samples.push(value)
    if (at - this.since < duration || this.samples.length < 3) return
    const sorted = this.samples.sort((a, b) => a - b)
    if (sorted.at(-1)! - sorted[0]! > 0.085) {
      this.samples = [value]
      this.since = at
      return
    }
    return sorted[Math.floor(sorted.length / 2)]
  }
  begin() {
    if (this.stage !== 'ready' || this.lost) return
    this.countdown = this.last + 3000
    this.enter('countdown')
  }
  private resetPosition() {
    if (this.stage === 'countdown' || this.stage === 'ready') this.enter('ready')
    else if (this.stage === 'lower' || this.stage === 'raise') this.enter(this.stage)
    else this.enter('base')
  }
  update(points: readonly Point[], at: number): ReachView {
    const offset = this.side === 'left' ? 0 : 1
    const shoulder = points[11 + offset]
    const wrist = points[15 + offset]
    if (at - this.last > 750) this.resetPosition()
    this.last = at
    if (
      !visible(shoulder) ||
      !visible(points[13 + offset]) ||
      !visible(wrist) ||
      !visible(points[16 - offset]) ||
      !visible(points[12 - offset])
    ) {
      this.lost = true
      this.resetPosition()
      return { stage: this.stage, count: this.count, lost: true, remaining: 0 }
    }
    const height = shoulder.y - wrist.y
    const normalized = (height - this.low) / (this.high - this.low || 1)
    const down = normalized <= 0.25
    this.lost = false
    switch (this.stage) {
      case 'lower': {
        const h = this.hold(height, at, height < -0.06, 500)
        if (h !== undefined) {
          this.low = h
          this.enter('raise')
        }
        break
      }
      case 'raise': {
        const h = this.hold(height, at, height > 0.03 && height - this.low >= 0.18, 500)
        if (h !== undefined) {
          this.high = h
          this.enter('ready')
        }
        break
      }
      case 'ready':
        break
      case 'countdown':
        if (at >= this.countdown!) this.enter('base')
        break
      case 'base':
        if (this.hold(height, at, down) !== undefined) this.enter('lift')
        break
      case 'lift':
        if (this.hold(height, at, normalized >= 0.8) !== undefined) this.enter('return')
        break
      case 'return':
        if (this.hold(height, at, down) !== undefined) {
          this.count++
          this.lastRep = at
          this.enter('lift')
        }
        break
    }
    return {
      stage: this.stage,
      lost: false,
      count: this.count,
      completed: this.stage === 'lift' && at - this.lastRep < 700,
      wrist: { x: 1 - wrist.x, y: wrist.y },
      target:
        this.stage === 'lower' || this.stage === 'raise'
          ? undefined
          : shoulder.y - (this.low + 0.8 * (this.high - this.low)),
      remaining: this.stage === 'countdown' ? Math.ceil((this.countdown! - at) / 1000) : 0,
    }
  }
}
