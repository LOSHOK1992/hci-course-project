import { expect, it } from 'vitest'
import { PostureTracker } from '../../src/domain/posture'

function body(headY = 0.28, shift = 0, tilt = 0) {
  return Array.from({ length: 13 }, (_, i) => ({
    x: (i === 11 ? 0.7 : i === 12 ? 0.3 : 0.5) + shift,
    y: i === 11 ? 0.62 + tilt : i === 12 ? 0.62 - tilt : headY,
    visibility: 1,
  }))
}

function session() {
  const tracker = new PostureTracker()
  let now = 0
  function frames(points = body(), n = 1, aspect = 0.75) {
    let result = tracker.update(points, (now += 250), aspect)
    for (let j = 1; j < n; j++) result = tracker.update(points, (now += 250), aspect)
    return result
  }
  return {
    frames,
    tracker,
    calibrate: () => tracker.calibrate(now),
    skip: () => {
      now += 2000
    },
  }
}

it('L04 主动设定前不提醒，不用移动、过期或不可见的画面校准', () => {
  const { frames, calibrate, skip } = session()
  expect(frames([], 2).phase).toBe('lost')
  expect(frames(body(), 4).phase).toBe('steadying')
  expect(calibrate()).toBeUndefined()
  expect(frames(body(0.48), 3).phase).toBe('steadying')
  expect(frames(body(0.48), 2).phase).toBe('ready')
  skip()
  expect(calibrate()).toBeUndefined()
  expect(frames(body(), 60).phase).toBe('ready')
  expect(calibrate()?.head.y).toBeCloseTo(0.28)
})
it('L04 短暂低头及整体平移不提示，连续偏离满十秒提示，回位自动恢复', () => {
  const { frames, calibrate } = session()
  frames(body(), 5)
  calibrate()
  expect(frames(body(0.28, 0.12), 50).phase).toBe('watching')
  expect(frames(body(0.45), 40).phase).toBe('watching')
  expect(frames().phase).toBe('watching')
  expect(frames(body(0.45), 40).phase).toBe('watching')
  expect(frames(body(0.45)).phase).toBe('changed')
  expect(frames().phase).toBe('watching')
  expect(frames(body(0.28, 0, 0.07), 41).phase).toBe('changed')
})
it('L04 遮挡、采集中断和书写暂停都阻断累计，恢复时保留原参考', () => {
  const { tracker, frames, calibrate, skip } = session()
  frames(body(), 5)
  const reference = calibrate()
  for (const i of [0, 11, 12]) {
    frames(body(0.5), 40)
    const missing = body()
    missing[i]!.visibility = 0.25
    expect(frames(missing)).toMatchObject({ phase: 'lost', reference })
    expect(frames(body(0.5), 2).phase).toBe('watching')
  }
  skip()
  expect(frames(body(0.5), 40).phase).toBe('watching')
  tracker.interrupt()
  expect(frames(body(0.5), 40)).toMatchObject({ phase: 'watching', reference })
  expect(frames(body(0.5)).phase).toBe('changed')
})
it('L04 重新校准或横竖屏变化清除旧参考，画面越界时不作比较', () => {
  const { tracker, frames, calibrate } = session()
  frames(body(), 5)
  calibrate()
  expect(frames(body(1.1)).phase).toBe('lost')
  tracker.reset()
  expect(frames(body(0.45), 5).phase).toBe('ready')
  expect(calibrate()?.head.y).toBeCloseTo(0.45)
  expect(frames(body(0.45), 45).phase).toBe('watching')
  expect(frames(body(0.45), 1, 1.33).phase).toBe('steadying')
})
