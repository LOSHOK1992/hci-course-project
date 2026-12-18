import { describe, expect, it } from 'vitest'
import { ExerciseRepTracker } from '../../src/domain/exerciseRecognition'
import type { Landmark } from '../../src/domain/posture'

function squatPose(angle: number): Landmark[] {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  points[23] = { x: 0.4, y: 0.4, visibility: 1 }
  points[24] = { x: 0.6, y: 0.4, visibility: 1 }
  points[25] = { x: 0.4, y: 0.6, visibility: 1 }
  points[26] = { x: 0.6, y: 0.6, visibility: 1 }
  const theta = ((angle - 90) * Math.PI) / 180
  const dx = 0.2 * Math.cos(theta)
  const dy = 0.2 * Math.sin(theta)
  points[27] = { x: 0.4 - dx, y: 0.6 + dy, visibility: 1 }
  points[28] = { x: 0.6 + dx, y: 0.6 + dy, visibility: 1 }
  return points
}

function jackPose(open: boolean): Landmark[] {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  points[11] = { x: 0.4, y: 0.4, visibility: 1 }
  points[12] = { x: 0.6, y: 0.4, visibility: 1 }
  points[15] = { x: open ? 0.2 : 0.35, y: open ? 0.15 : 0.62, visibility: 1 }
  points[16] = { x: open ? 0.8 : 0.65, y: open ? 0.15 : 0.62, visibility: 1 }
  points[27] = { x: open ? 0.2 : 0.45, y: 0.88, visibility: 1 }
  points[28] = { x: open ? 0.8 : 0.55, y: 0.88, visibility: 1 }
  return points
}

describe('video exercise repetition recognition', () => {
  it('counts a full squat only after lowering and returning to standing', () => {
    const tracker = new ExerciseRepTracker('squat')
    tracker.update(squatPose(170), 0)
    tracker.update(squatPose(170), 130)
    tracker.update(squatPose(100), 200)
    tracker.update(squatPose(100), 330)
    tracker.update(squatPose(170), 400)
    expect(tracker.update(squatPose(170), 600)).toMatchObject({ count: 1, valid: true })
    expect(tracker.update(squatPose(170), 700).count).toBe(1)
  })

  it('counts a jumping jack after arms and feet open, then return closed', () => {
    const tracker = new ExerciseRepTracker('jumping-jack')
    tracker.update(jackPose(false), 0)
    tracker.update(jackPose(false), 130)
    tracker.update(jackPose(true), 200)
    tracker.update(jackPose(true), 330)
    tracker.update(jackPose(false), 400)
    expect(tracker.update(jackPose(false), 600)).toMatchObject({ count: 1, valid: true })
    expect(tracker.update(jackPose(false), 700).count).toBe(1)
  })

  it('discards an incomplete repetition when key landmarks are lost', () => {
    const tracker = new ExerciseRepTracker('squat')
    tracker.update(squatPose(170), 0)
    tracker.update(squatPose(170), 130)
    tracker.update(squatPose(100), 200)
    tracker.update(squatPose(100), 330)
    const lost = squatPose(170)
    lost[27]!.visibility = 0.1
    expect(tracker.update(lost, 400)).toMatchObject({ count: 0, valid: false })
    tracker.update(squatPose(170), 600)
    expect(tracker.update(squatPose(170), 730).count).toBe(0)
  })
})
