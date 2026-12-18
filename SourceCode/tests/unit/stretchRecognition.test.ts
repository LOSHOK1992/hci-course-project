import { describe, expect, it } from 'vitest'
import { StretchRepTracker, type StretchStep } from '../../src/domain/stretchRecognition'
import type { Landmark } from '../../src/domain/posture'

function pose(step: StretchStep, position: 'rest' | 'active' | 'left' | 'right'): Landmark[] {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  points[11] = { x: 0.4, y: 0.4, visibility: 1 }
  points[12] = { x: 0.6, y: 0.4, visibility: 1 }

  if (step === 0) {
    points[7] = { x: 0.45, y: 0.15, visibility: 1 }
    points[8] = { x: 0.55, y: 0.15, visibility: 1 }
    points[11]!.y = points[12]!.y = position === 'active' ? 0.29 : 0.43
  } else if (step === 1) {
    const active = position === 'active'
    points[13] = { x: active ? 0.25 : 0.42, y: active ? 0.4 : 0.7, visibility: 1 }
    points[14] = { x: active ? 0.75 : 0.58, y: active ? 0.4 : 0.7, visibility: 1 }
  } else {
    points[0] = {
      x: position === 'left' ? 0.39 : position === 'right' ? 0.61 : 0.5,
      y: 0.25,
      visibility: 1,
    }
  }
  return points
}

function hold(
  tracker: StretchRepTracker,
  step: StretchStep,
  position: 'rest' | 'active' | 'left' | 'right',
  at: number,
) {
  tracker.update(pose(step, position), at, step)
  return tracker.update(pose(step, position), at + 180, step)
}

describe('shoulder and neck camera recognition', () => {
  it.each([0, 1] as const)('counts a full movement cycle for step %i', (step) => {
    const tracker = new StretchRepTracker()
    hold(tracker, step, 'rest', 0)
    hold(tracker, step, 'active', 300)
    const result = hold(tracker, step, 'rest', 600)
    expect(result).toMatchObject({ count: 1, valid: true })
    expect(tracker.update(pose(step, 'rest'), 900, step).count).toBe(1)
  })

  it('counts a small shoulder shrug relative to the starting posture', () => {
    const tracker = new StretchRepTracker()
    const rest = pose(0, 'rest')
    rest[11]!.y = rest[12]!.y = 0.32
    const shrug = pose(0, 'rest')
    shrug[11]!.y = shrug[12]!.y = 0.3

    tracker.update(rest, 0, 0)
    tracker.update(rest, 100, 0)
    tracker.update(shrug, 200, 0)
    tracker.update(shrug, 300, 0)
    expect(tracker.update(rest, 400, 0).count).toBe(0)
    expect(tracker.update(rest, 500, 0).count).toBe(1)
  })

  it('counts a modest arm opening and lowering movement', () => {
    const tracker = new StretchRepTracker()
    const rest = pose(1, 'rest')
    rest[13] = { x: 0.41, y: 0.53, visibility: 1 }
    rest[14] = { x: 0.59, y: 0.53, visibility: 1 }
    const open = pose(1, 'rest')
    open[13] = { x: 0.39, y: 0.48, visibility: 1 }
    open[14] = { x: 0.61, y: 0.48, visibility: 1 }

    tracker.update(rest, 0, 1)
    tracker.update(rest, 100, 1)
    tracker.update(open, 200, 1)
    tracker.update(open, 300, 1)
    tracker.update(rest, 400, 1)
    expect(tracker.update(rest, 500, 1).count).toBe(1)
  })

  it('counts arm movements when the camera reverses anatomical left and right', () => {
    const tracker = new StretchRepTracker()
    const rest = pose(1, 'rest')
    rest[11]!.x = 0.6
    rest[12]!.x = 0.4
    rest[13] = { x: 0.59, y: 0.53, visibility: 1 }
    rest[14] = { x: 0.41, y: 0.53, visibility: 1 }
    const open = pose(1, 'rest')
    open[11]!.x = 0.6
    open[12]!.x = 0.4
    open[13] = { x: 0.65, y: 0.48, visibility: 1 }
    open[14] = { x: 0.35, y: 0.48, visibility: 1 }

    tracker.update(rest, 0, 1)
    tracker.update(rest, 100, 1)
    tracker.update(open, 200, 1)
    tracker.update(open, 300, 1)
    tracker.update(rest, 400, 1)
    expect(tracker.update(rest, 500, 1).count).toBe(1)
  })

  it('counts head turns only after looking both ways and returning to center', () => {
    const tracker = new StretchRepTracker()
    hold(tracker, 2, 'rest', 0)
    hold(tracker, 2, 'left', 300)
    hold(tracker, 2, 'right', 600)
    expect(hold(tracker, 2, 'rest', 900)).toMatchObject({ count: 1, valid: true })
  })

  it('counts a small head turn in both directions', () => {
    const tracker = new StretchRepTracker()
    const center = pose(2, 'rest')
    const left = pose(2, 'rest')
    left[0]!.x = 0.482
    const right = pose(2, 'rest')
    right[0]!.x = 0.518

    tracker.update(center, 0, 2)
    tracker.update(center, 100, 2)
    tracker.update(left, 200, 2)
    tracker.update(left, 300, 2)
    tracker.update(right, 400, 2)
    tracker.update(right, 500, 2)
    tracker.update(center, 600, 2)
    expect(tracker.update(center, 700, 2).count).toBe(1)
  })

  it('does not count a head turn that returns to center without looking both ways', () => {
    const tracker = new StretchRepTracker()
    hold(tracker, 2, 'rest', 0)
    hold(tracker, 2, 'left', 300)
    expect(hold(tracker, 2, 'rest', 600).count).toBe(0)
  })

  it('does not count a partial movement when required landmarks are lost', () => {
    const tracker = new StretchRepTracker()
    hold(tracker, 1, 'rest', 0)
    hold(tracker, 1, 'active', 300)
    const lost = pose(1, 'rest')
    lost[13]!.visibility = 0.1
    expect(tracker.update(lost, 600, 1)).toMatchObject({ count: 0, valid: false })
    hold(tracker, 1, 'rest', 900)
    expect(tracker.update(pose(1, 'rest'), 1200, 1).count).toBe(0)
  })

  it('limits arm tracking to shoulders and elbows and rejects elbows outside that area', () => {
    const tracker = new StretchRepTracker()
    const extended = pose(1, 'active')
    extended[13]!.x = 0.02
    extended[14]!.x = 0.98
    tracker.update(extended, 0, 1)
    expect(tracker.update(extended, 180, 1).count).toBe(0)
    expect(tracker.update(extended, 360, 1).tracked.map(({ name }) => name)).toEqual([
      '左肩',
      '右肩',
      '左肘',
      '右肘',
    ])
  })

  it('reports the live tracked shoulder and neck landmarks', () => {
    const tracker = new StretchRepTracker()
    const result = tracker.update(pose(2, 'rest'), 0, 2)
    expect(result.tracked.map(({ name }) => name)).toEqual(['鼻尖', '左肩', '右肩'])
    expect(result.tracked.every(({ point }) => point !== undefined)).toBe(true)
  })
})
