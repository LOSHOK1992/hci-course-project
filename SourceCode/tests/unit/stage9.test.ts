import { expect, it } from 'vitest'
import { planWalk } from '../../src/domain/selectors/routes'
import { at, scenario, start, libraryReturn } from '../fixtures/scenario'
import { movementReview } from '../../src/domain/selectors/movement'
import { weeklyMovement, trendDays } from '../../src/domain/selectors/progress'
import { dailySummary } from '../../src/domain/selectors'
import { snapshotSchema } from '../../src/domain/model'

it('M08 只计已确认运动，活动次数、动作次数、反馈和实际时长分开汇总', () => {
  const ctx = scenario()
  ctx.send({ type: 'startActivity', kind: 'walk', plannedSec: 600, before: '想动一动' })
  const review = () => movementReview(ctx.state, ctx.clock.now(), at('14:00'), 'week', 'walk')
  expect(review().count).toBe(0)
  ctx.set('14:06')
  ctx.send({
    type: 'confirmActivity',
    activityId: 'a-1',
    seconds: 360,
    count: 3,
    source: 'timer',
    corrected: false,
  })
  ctx.send({ type: 'checkIn', activityId: 'a-1', phase: 'after', answer: '不确定' })
  expect(review()).toMatchObject({ count: 1, actions: 3, seconds: 360, valid: 0 })
  ctx.send({ type: 'checkIn', activityId: 'a-1', phase: 'after', answer: '舒服些了' })
  ctx.send({ type: 'editActivity', activityId: 'a-1', seconds: 300, count: 3 })
  expect(review()).toMatchObject({
    valid: 1,
    outcomes: [{ answer: '舒服些了', count: 1 }],
    seconds: 300,
  })
  expect(weeklyMovement(ctx.state, ctx.clock.now()).seconds).toBe(300)
  expect(trendDays(ctx.state, ctx.clock.now()).at(-1)?.values.move).toBe(300)
  expect(movementReview(ctx.state, ctx.clock.now(), at('14:00'), 'week', 'ball').count).toBe(0)
  ctx.send({ type: 'deleteRecord', kind: 'activity', id: 'a-1' })
  expect(review()).toMatchObject({ count: 0, valid: 0, seconds: null, actions: null })
})

it('M08 时长待补保留活动次数，部分有时长仅汇总已知时长', () => {
  const ctx = libraryReturn()
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
  const review = () => movementReview(ctx.state, ctx.clock.now(), at('14:00'), 'month', 'all')
  expect(review()).toMatchObject({ seconds: null, count: 1, missing: 1 })
  ctx.send({ type: 'logWalk', start: at('12:00'), end: at('12:10') })
  expect(review().days[16]).toMatchObject({ seconds: 600, count: 2, missing: 1 })
})

it('M08 自然月与周一开始的周按北京时间划分，闰月不越界', () => {
  const ctx = scenario()
  ctx.send({ type: 'logWalk', start: at('13:45'), end: at('13:55') })
  ctx.set('2027-01-01T00:05')
  ctx.send({ type: 'logWalk', start: at('15:00') + 14 * 86400000, end: ctx.clock.now() })
  const now = ctx.clock.now()
  expect(movementReview(ctx.state, now, at('14:00'), 'month', 'walk').count).toBe(1)
  expect(movementReview(ctx.state, now, now, 'month', 'walk').count).toBe(1)
  expect(movementReview(ctx.state, now, now, 'week', 'walk').days[4]?.count).toBe(1)
  ctx.set('2028-02-29T23:59')
  expect(
    movementReview(ctx.state, ctx.clock.now(), ctx.clock.now(), 'month', 'walk').days,
  ).toHaveLength(29)
})

const route = { stops: ['教学楼', '桥', '湖边'], minutes: 5, checkedOn: '2026-12-16' }
it('M06 途经点按完整路线筛选，支持反向、折返、短路线和无匹配', () => {
  const choices = [route, { ...route, stops: ['教学楼', '桥'], minutes: 3 }]
  const filter = { start: '教学楼', end: '湖边', via: '桥', available: 10, roundTrip: true }
  expect(planWalk(choices, filter).match).toEqual(route)
  expect(planWalk(choices, { ...filter, via: '楼' }).match).toBeUndefined()
  expect(planWalk(choices, { ...filter, available: 8 }).alternative?.minutes).toBe(3)
  expect(planWalk(choices, { ...filter, available: 4 }).alternative).toBeUndefined()
  expect(planWalk(choices, { ...filter, start: '湖边', end: '教学楼' }).match?.stops).toEqual([
    '湖边',
    '桥',
    '教学楼',
  ])
  expect(route.stops[0]).toBe('教学楼')
})
it('M06 实走记录拒绝未来日期和重复地标，不生成运动', () => {
  const ctx = scenario()
  ctx.send({ type: 'saveRoute', route: { ...route, checkedOn: null } })
  ctx.send({ type: 'saveRoute', route: { ...route, checkedOn: '2030-01-01' } })
  ctx.send({ type: 'saveRoute', route: { ...route, stops: ['起点', '起点'] } })
  ctx.send({ type: 'saveRoute', route })
  expect(snapshotSchema.parse(ctx.state).routes).toHaveLength(1)
  expect(ctx.state.activities).toHaveLength(0)
})
it('M06 学习发起预计十分钟，三分钟折返六分钟结束，刷新数据与首页、回顾、目标一致', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({
    type: 'startActivity',
    kind: 'walk',
    plannedSec: 600,
    route: { ...route, roundTrip: true },
  })
  ctx.set('14:03')
  ctx.send({ type: 'turnBack', activityId: 'a-2' })
  ctx.set('14:06')
  ctx.send({ type: 'turnBack', activityId: 'a-2' })
  ctx.send({
    type: 'confirmActivity',
    activityId: 'a-2',
    seconds: 360,
    source: 'timer',
    count: null,
    corrected: false,
  })
  const s = snapshotSchema.parse(ctx.state)
  const now = ctx.clock.now()
  expect(s.activities[0]).toMatchObject({
    plannedSec: 600,
    actualSec: 360,
    route: { turnSec: 180 },
  })
  expect(dailySummary(s, now)).toMatchObject({ moveSec: 360, breakCount: 1 })
  expect(weeklyMovement(s, now)).toMatchObject({ seconds: 360, count: 1 })
  expect(movementReview(s, now, now, 'week', 'walk')).toMatchObject({ seconds: 360, count: 1 })
  expect(s.runtime.suspendedStudyId).toBe('s-1')
})
