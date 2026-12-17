import { it, expect } from 'vitest'
import { at, libraryReturn, scenario, start } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { reducer } from '../../src/domain/reducer'
import {
  currentReminder,
  dailySummary,
  studySeconds,
  windDownDue,
} from '../../src/domain/selectors'
import { campusTime } from '../../src/domain/time'

it('A1 返回时固定区间，再切后台、重载和延迟确认都不能增加补记时间', () => {
  const ctx = libraryReturn()
  ctx.set('14:53')
  ctx.send({ type: 'visibility', hidden: true })
  ctx.set('14:54')
  ctx.send({ type: 'visibility', hidden: false })
  const restored = snapshotSchema.parse(JSON.parse(JSON.stringify(ctx.state)))
  const now = at('14:55')
  let state = reducer(restored, {
    command: { type: 'respondReminder', choice: 'walked', reminderId: 'r-1' },
    stamp: { id: 'w', now },
  })
  const b = state.breaks[0]!
  expect(b.windowEnd).toBe(at('14:52'))
  expect(b.windowStart).toBe(at('14:47'))
  const backfill = { type: 'backfillWalk', breakId: b.id, seconds: 420 } as const
  state = reducer(state, { command: backfill, stamp: { id: 'too-long', now } })
  state = reducer(state, {
    command: { type: 'editActivity', activityId: state.activities[0]!.id, seconds: 301 },
    stamp: { id: 'edit', now },
  })
  expect(state.activities[0]?.actualSec).toBeNull()
  state = reducer(state, { command: { ...backfill, seconds: 300 }, stamp: { id: 'valid', now } })
  expect(studySeconds(state, state.studies[0]!, now)).toBe(50 * 60)
  state = reducer(state, {
    command: { type: 'undoBreak', breakId: b.id },
    stamp: { id: 'undo', now },
  })
  expect(studySeconds(state, state.studies[0]!, now)).toBe(55 * 60)
  expect(state.activities).toHaveLength(0)
})

it.each(['asleepAt', 'awakeAt'] as const)(
  'A2 补记另一晚保留 %s 草稿，补全原时间点才移除',
  (field) => {
    const ctx = scenario()
    const tonight = {
      type: 'saveSleep',
      asleepAt: campusTime('2026-12-16T23:00'),
      awakeAt: at('07:00'),
    } as const
    ctx.send({ type: 'saveDraft', [field]: tonight[field] })
    ctx.send({ type: 'saveDraft', awakeAt: campusTime('2026-12-14T07:00') })
    expect(ctx.state.sleepDraft?.[field]).toBe(tonight[field])
    ctx.send({
      type: 'saveSleep',
      asleepAt: campusTime('2026-12-13T23:00'),
      awakeAt: campusTime('2026-12-14T07:00'),
    })
    expect(ctx.state.sleepDraft?.[field]).toBe(tonight[field])
    ctx.send(tonight)
    expect(ctx.state.sleepDraft).toBeUndefined()
    expect(ctx.state.sleep).toHaveLength(2)
  },
)

it('A3 新建和更正不接受未来醒来时间，边界与长时段按实际时刻判断', () => {
  const ctx = scenario()
  const now = ctx.clock.now()
  const valid = {
    type: 'saveSleep',
    asleepAt: campusTime('2026-12-16T15:00'),
    awakeAt: now,
  } as const
  ctx.send({ ...valid, awakeAt: now + 1 })
  expect(ctx.state.sleep).toHaveLength(0)
  ctx.send(valid)
  expect(ctx.state.sleep).toHaveLength(1)
  ctx.send({ ...valid, recordId: ctx.state.sleep[0]!.id, awakeAt: at('21:00') })
  expect(dailySummary(ctx.state, now).sleepSec).toBe(23 * 3600)
  ctx.send({ type: 'saveDraft', awakeAt: now + 1 })
  expect(ctx.state.sleepDraft).toBeUndefined()
  ctx.send({ type: 'saveDraft', asleepAt: now })
  expect(ctx.state.sleepDraft?.asleepAt).toBe(now)
})

it('A4 静音随学习任务保留，显式恢复后重新计算间隔', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.set('14:50')
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'mute' })
  ctx.send({ type: 'pauseStudy', studyId: 's-1' })
  ctx.set('14:55')
  ctx.send({ type: 'resumeStudy', studyId: 's-1' })
  expect(currentReminder(ctx.state)?.state).toBe('muted')
  ctx.send({ type: 'restoreReminder', studyId: 's-1' })
  expect(currentReminder(ctx.state)?.dueAt).toBe(at('15:45'))
})

it('A5 学习提醒与收尾同时到点时优先学习，结束后重新判断', () => {
  const ctx = scenario()
  ctx.send({ type: 'preferences', patch: { closeTime: '14:50' } })
  ctx.send(start)
  ctx.set('14:50')
  expect(windDownDue(ctx.state, ctx.clock.now())).toBe(false)
  ctx.send({ type: 'respondReminder', reminderId: 'r-2', choice: 'later' })
  ctx.set('14:51')
  expect(windDownDue(ctx.state, ctx.clock.now())).toBe(false)
  ctx.send({ type: 'endStudy', studyId: ctx.state.studies[0]!.id })
  expect(windDownDue(ctx.state, ctx.clock.now())).toBe(true)
})

it('A5 学习提醒比收尾晚几秒时不闪现收尾，单独到点仍提示', () => {
  const ctx = scenario()
  ctx.send({ type: 'preferences', patch: { closeTime: '14:01' } })
  ctx.send({ ...start, intervalSec: 75 })
  ctx.set('14:01')
  expect(windDownDue(ctx.state, ctx.clock.now())).toBe(false)
  ctx.send({ type: 'preferences', patch: { closeTime: '14:00' } })
  expect(windDownDue(ctx.state, ctx.clock.now())).toBe(true)
})

it('A1 旧版待确认数据缺少返回时间时，只补到已知的到点时刻', () => {
  const ctx = libraryReturn()
  const old = snapshotSchema.parse(ctx.state)
  delete old.reminders[0]!.returnedAt
  const state = reducer(old, {
    command: { type: 'respondReminder', choice: 'walked', reminderId: 'r-1' },
    stamp: { id: 'w', now: at('14:55') },
  })
  expect(state.breaks[0]?.windowEnd).toBe(at('14:50'))
})
