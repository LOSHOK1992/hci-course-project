import { describe, expect, it } from 'vitest'
import {
  motionIntensity,
  MotionRepCounter,
  MotionStepCounter,
  type MotionSample,
} from '../../src/adapters/motion'

describe('phone motion counting', () => {
  it('pairs two distinct movement pulses into one estimated repetition', () => {
    const counter = new MotionRepCounter()
    expect(counter.update(1.2, 0)).toBe(false)
    expect(counter.update(0.1, 120)).toBe(false)
    expect(counter.update(1.3, 480)).toBe(true)
    expect(counter.count).toBe(1)
  })

  it('does not count a single pulse or two pulses that are too close', () => {
    const counter = new MotionRepCounter()
    counter.update(1.2, 0)
    counter.update(0.1, 100)
    expect(counter.update(1.3, 180)).toBe(false)
    expect(counter.count).toBe(0)
  })

  it('normalizes gyroscope and linear acceleration signals', () => {
    const sample: MotionSample = {
      rotationRate: { alpha: 0, beta: 50, gamma: 0 },
      acceleration: { x: 0, y: 0, z: 0 },
    }
    expect(motionIntensity(sample)).toBe(2)
  })

  it('counts separate step pulses once and requires a low-motion reset', () => {
    const counter = new MotionStepCounter()
    expect(counter.update(1.2, 0)).toBe(true)
    expect(counter.update(1.4, 100)).toBe(false)
    expect(counter.update(0.2, 200)).toBe(false)
    expect(counter.update(1.1, 450)).toBe(true)
    expect(counter.count).toBe(2)
  })
})
