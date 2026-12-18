type Point = { x: number; y: number }
export type Landmark = Point & { visibility?: number }
export type Outline = { head: Point; left: Point; right: Point }
export type PostureView = {
  phase: 'lost' | 'steadying' | 'ready' | 'watching' | 'changed'
  current?: Outline
  reference?: Outline
}

export const changeSeconds = 10
const maxGapMs = 900

function inFrame(p?: Landmark): p is Landmark {
  return !!p && (p.visibility ?? 0) >= 0.65 && p.x > 0.02 && p.x < 0.98 && p.y > 0.02 && p.y < 0.98
}
function mirror({ x, y }: Point): Point {
  return { x: 1 - x, y }
}
function read(points: readonly Landmark[]): Outline | undefined {
  const head = points[0],
    left = points[11],
    right = points[12]
  if (!inFrame(head) || !inFrame(left) || !inFrame(right) || Math.abs(left.x - right.x) < 0.12)
    return
  return { head: mirror(head), left: mirror(left), right: mirror(right) }
}

// Work in units of shoulder width. A translation of the entire silhouette
// should not trigger a reminder. verticalScale accounts for the video aspect.
function shape({ head, left, right }: Outline, verticalScale: number) {
  const width = Math.abs(right.x - left.x)
  return {
    x: (head.x - (right.x + left.x) / 2) / width,
    y: ((head.y - (right.y + left.y) / 2) * verticalScale) / width,
    tilt: ((right.y - left.y) * verticalScale) / width,
    width,
  }
}
function difference(current: Outline, reference: Outline, verticalScale: number) {
  const a = shape(current, verticalScale),
    b = shape(reference, verticalScale)
  return Math.max(
    Math.hypot(a.x - b.x, a.y - b.y),
    Math.abs(a.tilt - b.tilt),
    Math.abs(a.width / b.width - 1),
  )
}

// Only the reference and a short calibration window are kept in memory.
// A missing frame interrupts both the calibration and the ten-second interval.
export class PostureTracker {
  private reference?: Outline
  private samples: { outline: Outline; at: number }[] = []
  private changedAt?: number
  private last = -Infinity
  private aspect?: number

  interrupt() {
    this.samples = []
    this.changedAt = undefined
    this.last = -Infinity
  }
  reset() {
    this.interrupt()
    this.reference = undefined
  }
  calibrate(at: number): Outline | undefined {
    const first = this.samples[0]
    if (
      !first ||
      at - this.last > maxGapMs ||
      this.last - first.at < 1000 ||
      this.samples.length < 4
    )
      return
    const average = (key: keyof Outline): Point => {
      let x = 0,
        y = 0
      for (const { outline } of this.samples) {
        x += outline[key].x
        y += outline[key].y
      }
      return { x: x / this.samples.length, y: y / this.samples.length }
    }
    this.reference = { head: average('head'), left: average('left'), right: average('right') }
    this.samples = []
    return this.reference
  }
  update(points: readonly Landmark[], at: number, aspect: number): PostureView {
    const current = read(points)
    if (this.aspect !== aspect) {
      this.reset()
      this.aspect = aspect
    }
    if (!current || at - this.last > maxGapMs || at <= this.last) this.interrupt()
    if (!current) return { phase: 'lost', reference: this.reference }
    this.last = at
    const reference = this.reference
    if (!reference) {
      const first = this.samples[0]
      if (first && difference(current, first.outline, aspect) > 0.08) this.samples = []
      this.samples.push({ outline: current, at })
      while (this.samples.length > 1 && at - this.samples[1]!.at >= 1000) this.samples.shift()
      const stable = this.samples.length >= 4 && at - this.samples[0]!.at >= 1000
      return { phase: stable ? 'ready' : 'steadying', current }
    }
    if (difference(current, reference, aspect) >= 0.2) this.changedAt ??= at
    else this.changedAt = undefined
    return {
      phase:
        this.changedAt !== undefined && at - this.changedAt >= changeSeconds * 1000
          ? 'changed'
          : 'watching',
      current,
      reference,
    }
  }
}
