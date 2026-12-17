import { it, expect } from 'vitest'
import { at, libraryReturn, scenario, start } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { reducer } from '../../src/domain/reducer'
import {
  currentReminder,
  dailySummary,
  durationInfo,
  studySeconds,
  windDownDue,
} from '../../src/domain/selectors'
import { trendDays } from '../../src/domain/selectors/progress'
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

it('B1 区分未学习、完整零次、跳过核实，已有的间歇仍计数', () => {
  const empty = scenario()
  const latest = (ctx: ReturnType<typeof scenario>) => trendDays(ctx.state, ctx.clock.now(), 1)[0]!
  expect(latest(empty).values.breaks).toBeNull()
  empty.send(start)
  empty.send({ type: 'endStudy', studyId: 's-1' })
  expect(latest(empty).values.breaks).toBe(0)
  expect(latest(empty).summary.unverified).toHaveLength(0)

  const ctx = libraryReturn()
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'skip' })
  ctx.send({ type: 'endStudy', studyId: 's-1' })
  expect(latest(ctx).values.breaks).toBe(0)
  expect(latest(ctx).summary.unverified).toMatchObject([
    { hiddenAt: at('14:47'), returnedAt: at('14:52') },
  ])
  ctx.send(start)
  ctx.send({ type: 'startActivity', kind: 'break', plannedSec: 60 })
  ctx.set('14:53')
  ctx.send({
    type: 'confirmActivity',
    activityId: ctx.state.activities[0]!.id,
    seconds: 60,
    count: null,
    source: 'timer',
    corrected: false,
  })
  expect(latest(ctx).values.breaks).toBe(1)
  expect(latest(ctx).summary.unverified).toHaveLength(1)
  ctx.set('2026-12-18T08:00')
  expect(latest(ctx).summary.unverified).toHaveLength(0)
})

it('B2 只接受暂停学习中完成的五个呼吸周期，重复确认和同一暂停内其他活动不多算', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({ type: 'pauseStudy', studyId: 's-1' })
  const from = at('14:00')
  const spans = [
    { start: from, end: from + 14000 },
    { start: from + 30000, end: from + 51000 },
  ]
  const command = { type: 'confirmBreathing', studyId: 's-1', spans, before: '有点紧张' } as const
  ctx.send(command)
  expect(ctx.state.activities).toHaveLength(0)
  ctx.set('14:01')
  ctx.send({ ...command, spans: spans.slice(0, 1) })
  expect(ctx.state.activities).toHaveLength(0)
  ctx.send(command)
  ctx.send(command)
  expect(ctx.state.activities).toHaveLength(1)
  expect(ctx.state.activities[0]).toMatchObject({
    kind: 'breathing',
    actualSec: 35,
    status: 'confirmed',
  })
  expect(ctx.state.checkIns[0]).toMatchObject({
    activityId: ctx.state.activities[0]!.id,
    phase: 'before',
    answer: '有点紧张',
  })
  expect(dailySummary(ctx.state, ctx.clock.now())).toMatchObject({
    breakCount: 1,
    moveSec: 0,
    sleepSec: 0,
  })
  ctx.send({ type: 'startActivity', kind: 'walk', plannedSec: null })
  ctx.set('14:02')
  ctx.send({
    type: 'confirmActivity',
    activityId: ctx.state.activities[0]!.id,
    seconds: 60,
    count: null,
    source: 'timer',
    corrected: false,
  })
  expect(snapshotSchema.parse(ctx.state).breaks).toHaveLength(1)
  ctx.send({ type: 'deleteRecord', kind: 'activity', id: ctx.state.activities[1]!.id })
  expect(ctx.state.checkIns).toHaveLength(0)
  expect(dailySummary(ctx.state, ctx.clock.now()).breakCount).toBe(1)
})

it('B3 时长来源和次数来源分别保存，改次数不标记时长，改时长仍能查到原计时', () => {
  const ctx = scenario()
  ctx.send({ type: 'startActivity', kind: 'walk', plannedSec: null })
  ctx.set('14:02')
  ctx.send({
    type: 'confirmActivity',
    activityId: 'a-1',
    seconds: 120,
    count: 3,
    source: 'timer',
    countSource: 'manual',
    corrected: false,
  })
  const row = () => snapshotSchema.parse(ctx.state).activities[0]!
  expect(row()).toMatchObject({ source: 'timer', countSource: 'manual', durationCorrected: false })
  ctx.send({ type: 'editActivity', activityId: 'a-1', seconds: 120, count: 5 })
  expect(row()).toMatchObject({ countCorrected: true, durationCorrected: false })
  ctx.send({ type: 'editActivity', activityId: 'a-1', seconds: 90, count: 5 })
  expect(row()).toMatchObject({
    source: 'timer',
    durationCorrected: true,
    countSource: 'manual',
    countCorrected: true,
  })
  expect(row().runningSpans).toEqual([{ start: at('14:00'), end: at('14:02') }])
})

it.each(['studying', 'walked'] as const)('B1 已核实为 %s 的区间不会再标为未知', (choice) => {
  const ctx = libraryReturn()
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice })
  ctx.send({ type: 'endStudy', studyId: 's-1' })
  const summary = dailySummary(ctx.state, ctx.clock.now())
  expect(summary.unverified).toHaveLength(0)
  expect(summary.breakCount).toBe(choice === 'walked' ? 1 : 0)
})

it('B3 旧版手填次数的计时记录与纯手动补记可区分', () => {
  const ctx = scenario()
  ctx.send({ type: 'logWalk', start: at('13:58'), end: at('14:00') })
  const manual = ctx.state.activities[0]!
  expect(durationInfo(manual)).toEqual({ timed: false, original: null, changed: false })
  const legacy = {
    ...manual,
    count: 3,
    runningSpans: [{ start: at('13:58'), end: at('14:00') }],
  }
  expect(durationInfo(legacy)).toEqual({ timed: true, original: 120, changed: false })
  expect(durationInfo({ ...legacy, actualSec: 90, corrected: true })).toEqual({
    timed: true,
    original: 120,
    changed: true,
  })
})
