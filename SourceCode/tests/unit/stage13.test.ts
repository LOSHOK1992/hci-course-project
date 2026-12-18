import { it, expect } from 'vitest'
import { ReachTracker, type Side } from '../../src/domain/reach'
import { activePath, dailySummary } from '../../src/domain/selectors'
import { movementReview } from '../../src/domain/selectors/movement'
import { snapshotSchema } from '../../src/domain/model'
import { activitySource } from '../../src/ui/RecordActions'
import { scenario, start } from '../fixtures/scenario'

function trial(side: Side = 'right') {
  let at = 0
  const tracker = new ReachTracker(side)
  const pose = (y: number, visibility = 1) =>
    Array.from({ length: 17 }, (_, i) => ({
      x: i % 2 ? 0.7 : 0.3,
      y: i === (side === 'right' ? 16 : 15) ? y : i >= 15 ? 0.7 : 0.45,
      visibility,
    }))
  function frames(y: number, n = 4, visibility = 1) {
    let view = tracker.update(pose(y, visibility), (at += 100))
    for (let i = 1; i < n; i++) view = tracker.update(pose(y, visibility), (at += 100))
    return view
  }
  function calibrate() {
    expect(frames(0.7, 6).stage).toBe('raise')
    expect(frames(0.2, 6).stage).toBe('ready')
  }
  function run() {
    calibrate()
    tracker.begin()
    expect(frames(0.7, 29)).toMatchObject({ stage: 'countdown', remaining: 1, count: 0 })
    expect(frames(0.7).stage).toBe('lift')
  }
  return {
    tracker,
    frames,
    calibrate,
    run,
    stall: () => {
      at += 1200
    },
  }
}
it.each(['left', 'right'] as const)(
  'M03 %s 校准不计次，静止、保持十秒、半次与抖动均不重复，完整回位五次',
  (side) => {
    const { frames, run } = trial(side)
    run()
    expect(frames(0.7, 100).count).toBe(0)
    expect(frames(0.2, 1).stage).toBe('lift')
    expect(frames(0.45).stage).toBe('lift')
    for (let i = 0; i < 5; i++) {
      expect(frames(0.2, 100)).toMatchObject({ stage: 'return', count: i })
      expect(frames(0.5).count).toBe(i)
      expect(frames(0.7)).toMatchObject({ stage: 'lift', count: i + 1, completed: true })
      expect(frames(0.7, 8).completed).toBe(false)
    }
  },
)
it('M03 可见度不足、手腕出框与帧流中断会丢弃半次，回框先回到起点', () => {
  const { frames, run, stall } = trial()
  run()
  frames(0.2)
  frames(0.7)
  frames(0.2)
  expect(frames(-0.1)).toMatchObject({ lost: true, stage: 'base', count: 1 })
  expect(frames(0.2).stage).toBe('base')
  expect(frames(0.7).count).toBe(1)
  frames(0.2)
  expect(frames(0.7, 3, 0.1).lost).toBe(true)
  frames(0.7)
  frames(0.2)
  stall()
  expect(frames(0.7).count).toBe(1)
  frames(0.2)
  expect(frames(0.7).count).toBe(2)
})
it('M03 缺少另一只手、试抬高度不够不能开始，倒计时中出框需重新准备', () => {
  const { tracker, frames } = trial()
  expect(tracker.update([], 0).lost).toBe(true)
  expect(frames(0.72, 7).stage).toBe('raise')
  expect(frames(0.56, 8).stage).toBe('raise')
  tracker.begin()
  expect(frames(0.2, 7).stage).toBe('ready')
  tracker.begin()
  expect(frames(0.7, 2).stage).toBe('countdown')
  expect(frames(1.1).lost).toBe(true)
  expect(frames(0.7, 40)).toMatchObject({ stage: 'ready', count: 0 })
})
it('M03 从学习转入，纠正识别次数只保存一次，来源、间歇、运动汇总和删除联动', () => {
  const c = scenario()
  c.send(start)
  c.send({ type: 'startActivity', kind: 'reach', plannedSec: null, place: 'dorm' })
  const activityId = c.state.activities[0]!.id
  expect(activePath(c.state)).toBe('/move/reach')
  c.set('14:01')
  c.send({ type: 'pauseActivity', activityId })
  c.set('14:03')
  c.send({ type: 'resumeActivity', activityId })
  c.set('14:04')
  const save = {
    type: 'confirmActivity',
    activityId,
    seconds: 120,
    count: 2,
    countSource: 'pose',
    countCorrected: true,
    source: 'timer',
    corrected: false,
  } as const
  c.send(save)
  c.send(save)
  const s = snapshotSchema.parse(c.state)
  expect(s.activities).toHaveLength(1)
  expect(s.runtime.suspendedStudyId).toBe('s-1')
  expect(s.breaks).toHaveLength(1)
  expect(activitySource(s.activities[0]!)).toContain(
    '时长 · 应用计时 / 次数 · 2 次 · 摄像头识别后确认 · 本人修正',
  )
  const now = c.clock.now()
  expect(movementReview(s, now, now, 'week', 'reach')).toMatchObject({
    count: 1,
    actions: 2,
    seconds: 120,
  })
  expect(movementReview(s, now, now, 'week', 'other').count).toBe(0)
  expect(dailySummary(s, now).movement).toHaveLength(1)
  c.send({ type: 'deleteRecord', kind: 'activity', id: activityId })
  expect(c.state.breaks).toHaveLength(0)
})
