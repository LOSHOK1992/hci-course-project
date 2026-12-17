import { expect, it } from 'vitest'
import { scenario, start, at } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { dayKey, campusTime } from '../../src/domain/time'
import { dailySummary } from '../../src/domain/selectors'
import {
  goalsAt,
  startOfWeek,
  trendDays,
  weeklyMovement,
} from '../../src/domain/selectors/progress'

it('学习自评只有明确选择才写入，重复点击去重，和当日自评独立', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({ type: 'checkIn', phase: 'daily', answer: '状态不错' })
  ctx.send({ type: 'recordFatigue', studyId: 's-1', tags: [] })
  expect(ctx.state.checkIns).toHaveLength(1)
  for (let i = 0; i < 2; i++)
    ctx.send({ type: 'recordFatigue', studyId: 's-1', tags: ['肩颈不适', '眼睛疲劳', '肩颈不适'] })
  expect(ctx.state.checkIns).toHaveLength(2)
  expect(ctx.state.checkIns[0]).toMatchObject({ phase: 'study', tags: ['眼睛疲劳', '肩颈不适'] })
  expect(ctx.state.runtime.activeRef?.id).toBe('s-1')
  expect(dailySummary(ctx.state, ctx.clock.now()).feedback?.answer).toBe('状态不错')
})
it('按建议开始活动只生成一条活动前感受，编辑清除旧标签，放弃活动清理关联', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({
    type: 'startActivity',
    kind: 'break',
    plannedSec: 60,
    fatigue: ['眼睛疲劳', '注意力下降'],
  })
  expect(ctx.state.checkIns).toHaveLength(1)
  const activityId = ctx.state.activities[0]!.id
  expect(ctx.state.checkIns[0]).toMatchObject({
    phase: 'before',
    studyId: 's-1',
    activityId,
    answer: '眼睛疲劳、注意力下降',
  })
  ctx.send({ type: 'checkIn', activityId, phase: 'before', answer: '眼睛累' })
  expect(ctx.state.checkIns[0]?.tags).toEqual([])
  ctx.send({ type: 'discardActivity', activityId })
  expect(ctx.state.checkIns).toHaveLength(0)
})
it('南京时间周一零点生效，跨年和刷新后保留暂停状态，过期计划不再覆盖新目标', () => {
  const ctx = scenario()
  const monday = campusTime('2026-12-21T00:00')
  expect(dayKey(startOfWeek(campusTime('2027-01-03T23:59')))).toBe('2026-12-28')
  ctx.send({ type: 'setGoal', goal: { unit: 'count', target: 0 }, nextWeek: false })
  expect(ctx.state.movementGoal).toBeUndefined()
  ctx.send({ type: 'setGoal', goal: { unit: 'count', target: 3 }, nextWeek: false })
  ctx.send({ type: 'setGoal', goal: { unit: 'minutes', target: 40 }, nextWeek: true })
  ctx.send({ type: 'pauseGoal', paused: true })
  const saved = snapshotSchema.parse(JSON.parse(JSON.stringify(ctx.state)))
  expect(goalsAt(saved, monday - 1)?.current.target).toBe(3)
  expect(goalsAt(saved, monday)).toEqual({
    current: { unit: 'minutes', target: 40, startsOn: monday },
    paused: true,
  })
  ctx.send({ type: 'cancelNextGoal' })
  expect(goalsAt(ctx.state, monday)?.current.target).toBe(3)
})
it('目标和趋势从同一活动实时派生，排除短休和跨周记录，保留未知与真实零值', () => {
  const ctx = scenario()
  ctx.send({
    type: 'logWalk',
    start: campusTime('2026-12-13T23:50'),
    end: campusTime('2026-12-13T23:58'),
  })
  ctx.send({ type: 'logWalk', start: at('12:00'), end: at('12:10') })
  const id = ctx.state.activities[0]!.id
  ctx.send({ type: 'startActivity', kind: 'nap', plannedSec: 300 })
  ctx.send({
    type: 'confirmActivity',
    activityId: ctx.state.activities[0]!.id,
    seconds: 300,
    count: null,
    source: 'timer',
    corrected: false,
  })
  ctx.send({ type: 'saveSleep', asleepAt: campusTime('2026-12-16T23:50'), awakeAt: at('07:10') })
  const now = ctx.clock.now()
  expect(weeklyMovement(ctx.state, now)).toMatchObject({ count: 1, seconds: 600 })
  expect(trendDays(ctx.state, now)[5]?.values).toEqual({ breaks: null, move: null, sleep: null })
  ctx.send(start)
  ctx.send({ type: 'endStudy', studyId: ctx.state.studies[0]!.id })
  ctx.send({ type: 'editActivity', activityId: id, seconds: 0 })
  expect(trendDays(ctx.state, now)[6]?.values).toEqual({ breaks: 0, move: 0, sleep: 26400 })
  ctx.send({ type: 'deleteRecord', kind: 'activity', id })
  expect(weeklyMovement(ctx.state, now).count).toBe(0)
  expect(trendDays(ctx.state, now)[6]?.values.move).toBeNull()
})
