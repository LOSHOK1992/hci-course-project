import { expect, it } from 'vitest'
import { ReachTracker } from '../../src/domain/reach'
import { snapshotSchema } from '../../src/domain/model'
import { movementReview } from '../../src/domain/selectors/movement'
import { scenario } from '../fixtures/scenario'

function motion(offset?: number) {
  const tracker = new ReachTracker(
    'left',
    offset === undefined ? undefined : { offset, pauseSec: 1 },
  )
  let at = 0
  function frames(gesture: 'down' | 'both' | 'left' | 'right' | 'crossed' | 'lost', n = 4) {
    const joints =
      gesture === 'lost'
        ? []
        : Array.from({ length: 17 }, (_, i) => ({
            visibility: 1,
            x: i === 15 && gesture === 'crossed' ? 0.3 : i % 2 ? 0.7 : 0.3,
            y:
              i < 15
                ? 0.45
                : gesture === 'both' ||
                    (i === 15 ? gesture === 'left' || gesture === 'crossed' : gesture === 'right')
                  ? 0.22
                  : 0.7,
          }))
    let view = tracker.update(joints, (at += 100))
    for (let i = 1; i < n; i++) view = tracker.update(joints, (at += 100))
    return view
  }
  expect(frames('down', 6).stage).toBe('raise')
  if (offset !== undefined) expect(frames('left', 7).stage).toBe('raise')
  expect(frames('both', 6).stage).toBe('ready')
  return { tracker, frames }
}

it('M04 可以反复试做，保持成功状态，开始正式计数时清零', () => {
  const { tracker, frames } = motion()
  for (let i = 0; i < 2; i++) {
    tracker.begin(true)
    expect(frames('down')).toMatchObject({ stage: 'lift', practicing: true })
    expect(frames('left', 20).stage).toBe('return')
    expect(frames('down')).toMatchObject({ stage: 'practiced', count: 0 })
    frames('left')
    expect(frames('down').count).toBe(0)
  }
  tracker.begin()
  expect(frames('down', 34)).toMatchObject({ stage: 'lift', practicing: false, count: 0 })
  frames('left')
  expect(frames('down').count).toBe(1)
})

it('M05 同时举手、抬错手、跨侧和出框不计次，降低节奏后按新间隔切换目标', () => {
  const { tracker, frames } = motion(0)
  tracker.begin()
  expect(frames('down', 34)).toMatchObject({ stage: 'lift', side: 'left' })
  for (const pose of ['both', 'right', 'crossed'] as const) {
    expect(frames(pose)).toMatchObject({
      stage: 'lift',
      correction: pose === 'crossed' ? 'crossed' : 'otherHand',
    })
    expect(frames('down').count).toBe(0)
  }
  frames('left')
  frames('lost')
  expect(frames('down').count).toBe(0)
  expect(frames('left', 100).stage).toBe('return')
  expect(frames('down', 3)).toMatchObject({ stage: 'rest', remaining: 1, count: 1 })
  tracker.slow()
  expect(frames('right', 10)).toMatchObject({ stage: 'rest', remaining: 2 })
  expect(frames('right', 25)).toMatchObject({ stage: 'base', side: 'right', count: 1 })
  frames('down')
  frames('left')
  expect(frames('down').count).toBe(1)
  frames('right')
  expect(frames('down').count).toBe(2)
})

it('M05 奇数次暂停后重新校准，从右侧继续，当前会话只返回新增次数', () => {
  const { tracker, frames } = motion(3)
  tracker.begin()
  expect(frames('down', 34).side).toBe('right')
  frames('right')
  expect(frames('down').count).toBe(1)
})

it('M05 目标和节奏随活动恢复，未确认次数不进入统计，保存后统计一次', () => {
  const c = scenario()
  const options = {
    type: 'startActivity',
    kind: 'reach',
    plannedSec: null,
    challenge: { target: 6, pauseSec: 1 },
  } as const
  c.send({ ...options, kind: 'walk' })
  expect(c.state.activities).toHaveLength(0)
  c.send(options)
  const activityId = c.state.activities[0]!.id
  c.send({ type: 'slowChallenge', activityId })
  c.set('14:01')
  c.send({ type: 'pauseActivity', activityId })
  const read = () => movementReview(c.state, c.clock.now(), c.clock.now(), 'week', 'reach')
  expect(read().count).toBe(0)
  expect(snapshotSchema.parse(c.state).activities[0]).toMatchObject({
    challenge: { target: 6, pauseSec: 3 },
    count: null,
  })
  c.send({
    type: 'confirmActivity',
    activityId,
    seconds: 60,
    count: 3,
    countSource: 'pose',
    source: 'timer',
    corrected: false,
  })
  expect(read()).toMatchObject({ count: 1, actions: 3, seconds: 60 })
})
