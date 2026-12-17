import { expect, it } from 'vitest'
import { libraryReturn, scenario, start, at } from '../fixtures/scenario'
import { dailySummary, pendingSwitch } from '../../src/domain/selectors'
import { snapshotSchema } from '../../src/domain/model'

const launch = {
  type: 'startActivity',
  kind: 'break',
  before: '眼睛累',
  plannedSec: 180,
  place: 'library',
} as const
const finish = {
  type: 'confirmActivity',
  activityId: 'a-1',
  seconds: 180,
  source: 'timer',
  count: null,
  corrected: false,
} as const
const after = { type: 'checkIn', phase: 'after', activityId: 'a-1', answer: '舒服些了' } as const
const change = { type: 'tryAnother', activityId: 'a-1', enabled: true } as const

it('活动前后独立保存，拒绝提前评价和无效记录，修改感受保留填写时间', () => {
  const ctx = scenario()
  ctx.send(launch)
  ctx.send(after)
  ctx.send({ ...after, activityId: 'absent' })
  expect(ctx.state.checkIns).toHaveLength(1)
  ctx.set('14:03')
  ctx.send(finish)
  ctx.send(after)
  ctx.send(after)
  ctx.set('14:06')
  ctx.send({ ...after, answer: '不确定' })
  const { checkIns } = snapshotSchema.parse(ctx.state)
  expect(checkIns).toHaveLength(2)
  expect(checkIns[0]).toMatchObject({
    phase: 'after',
    answer: '不确定',
    recordedAt: at('14:03'),
    updatedAt: at('14:06'),
  })
  expect(checkIns[1]).toMatchObject({ phase: 'before', answer: '眼睛累', recordedAt: at('14:00') })
  expect(dailySummary(ctx.state, ctx.clock.now()).feedback).toBeUndefined()
  ctx.send(change)
  ctx.send({ ...after, answer: null })
  expect(ctx.state.checkIns).toEqual([checkIns[1]])
  expect(pendingSwitch(ctx.state, 'library')).toBeUndefined()
})

it('当天自评只更新一次，清除旧版重复项后不回显，不影响其他日期或活动', () => {
  const ctx = scenario()
  ctx.send(launch)
  ctx.send(finish)
  ctx.send({ type: 'checkIn', phase: 'daily', answer: '状态不错' })
  ctx.send({ type: 'checkIn', phase: 'daily', answer: '有点紧张' })
  ctx.send(after)
  const summary = () => dailySummary(ctx.state, ctx.clock.now())
  expect(summary().feedback?.answer).toBe('有点紧张')
  expect(ctx.state.checkIns).toHaveLength(3)
  const daily = summary().feedback!
  ctx.state.checkIns.push(
    { ...daily, id: 'legacy' },
    { ...daily, id: 'yesterday', recordedAt: daily.recordedAt - 86400000 },
  )
  ctx.send({ type: 'checkIn', phase: 'daily', answer: null })
  expect(summary().feedback).toBeUndefined()
  expect(ctx.state.checkIns).toHaveLength(3)
  expect(dailySummary(ctx.state, ctx.clock.now() - 86400000).feedback?.id).toBe('yesterday')
})

it('换一种由本人选择，只影响同场景的下一次完成，放弃计时不消耗选择', () => {
  const ctx = scenario()
  ctx.send(launch)
  ctx.send(finish)
  ctx.send(after)
  const next = () => pendingSwitch(ctx.state, 'library')
  ctx.send({ type: 'preferences', patch: { quietPlaces: ['library'] } })
  expect(next()).toBeUndefined()
  ctx.send(change)
  expect(pendingSwitch(ctx.state, 'dorm')).toBeUndefined()
  expect(pendingSwitch(snapshotSchema.parse(ctx.state), 'library')?.kind).toBe('other')
  ctx.send({ ...change, enabled: false })
  expect(next()).toBeUndefined()
  ctx.send(change)
  ctx.send({ ...launch, place: 'dorm' })
  ctx.send({ ...finish, activityId: ctx.state.activities[0]!.id })
  ctx.send(launch)
  ctx.send({ type: 'discardActivity', activityId: ctx.state.activities[0]!.id })
  expect(next()?.kind).toBe('other')
  expect(ctx.state.checkIns).toHaveLength(3)
  ctx.send({ ...launch, kind: 'other' })
  ctx.send({ ...finish, activityId: ctx.state.activities[0]!.id })
  expect(next()).toBeUndefined()
  expect(ctx.state.checkIns.find((c) => c.phase === 'after')?.answer).toBe(after.answer)
})

it('撤销补记同时移除关联反馈和换一种选择，便签不自动生成自评', () => {
  const ctx = libraryReturn()
  ctx.send({ type: 'saveNote', studyId: 's-1', note: '我有点紧张' })
  expect(ctx.state.checkIns).toHaveLength(0)
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
  const activityId = ctx.state.activities[0]!.id
  ctx.send({ ...after, activityId })
  ctx.send({ ...change, activityId })
  ctx.send({ type: 'undoBreak', breakId: ctx.state.breaks[0]!.id })
  expect(ctx.state.checkIns).toHaveLength(0)
  expect(ctx.state.studies[0]?.title).toBe(start.title)
})
