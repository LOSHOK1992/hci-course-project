import { it, expect, describe } from 'vitest'
import { at, libraryReturn, scenario, start } from '../fixtures/scenario'
import {
  currentReminder,
  dailySummary,
  studySeconds,
  selectAvatarView,
  resolveHint,
} from '../../src/domain/selectors'
import { snapshotSchema } from '../../src/domain/model'
import { campusTime } from '../../src/domain/time'
import { ManualCounter } from '../../src/adapters/defaults'

describe('学习与运动共用同一段记录', () => {
  it('T01 补记三分钟后可撤销，重复返回不再询问', () => {
    const ctx = libraryReturn()
    const { send } = ctx
    const original = ctx.state
    const current = () => currentReminder(ctx.state)
    const sec = () => studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())
    expect(current()?.hiddenAt).toBe(at('14:47'))
    send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
    expect(ctx.state.activities[0]?.actualSec).toBeNull()
    send({ type: 'backfillWalk', breakId: 'b-4', seconds: 301 })
    expect(sec()).toBe(52 * 60)
    send({ type: 'backfillWalk', breakId: 'b-4', seconds: 180 })
    expect(current()?.dueAt).toBe(at('15:42'))
    expect(sec()).toBe(49 * 60)
    expect(dailySummary(ctx.state, ctx.clock.now())).toMatchObject({ moveSec: 180, breakCount: 1 })
    expect(snapshotSchema.safeParse(ctx.state).success).toBe(true)
    expect(original.breaks).toHaveLength(0)
    send({ type: 'undoBreak', breakId: 'b-4' })
    send({ type: 'visibility', hidden: false })
    expect(current()?.hiddenAt).toBeUndefined()
    expect(current()?.dueAt).toBe(at('14:50'))
    expect(sec()).toBe(52 * 60)
    expect(ctx.state.activities).toEqual([])
  })
  it.each(['studying', 'skip'] as const)('返回选择 %s 时不创建活动', (choice) => {
    const ctx = libraryReturn()
    ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice })
    expect(ctx.state.breaks).toHaveLength(0)
    expect(currentReminder(ctx.state)?.hiddenAt).toBeUndefined()
  })
  it('跳过只关闭本次核实，不补记、不静音，下个间隔仍会提醒', () => {
    const ctx = libraryReturn()
    ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'skip' })
    ctx.send({ type: 'visibility', hidden: false })
    expect(ctx.state.activities).toHaveLength(0)
    expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(52 * 60)
    expect(currentReminder(ctx.state)).toMatchObject({ state: 'scheduled', dueAt: at('15:42') })
    expect(selectAvatarView(ctx.state, at('15:41')).reminder).toBe('none')
    expect(selectAvatarView(ctx.state, at('15:42')).reminder).toBe('due')
  })
  it('T02 主动暂停只扣一次，两项活动共享间歇，重复结算幂等', () => {
    const ctx = scenario()
    const { send, set } = ctx
    send(start)
    set('14:10')
    send({ type: 'startActivity', kind: 'break', plannedSec: 180 })
    set('14:13')
    const save = {
      type: 'confirmActivity',
      activityId: 'a-2',
      seconds: 180,
      count: null,
      source: 'timer',
      corrected: false,
    } as const
    send(save)
    send({ ...save, seconds: 999 })
    send({ type: 'startActivity', kind: 'walk', plannedSec: 600 })
    set('14:19')
    send({ ...save, activityId: 'a-5', seconds: 360 })
    send({ type: 'resumeStudy', studyId: 's-1' })
    set('14:20')
    expect(ctx.state.activities).toHaveLength(2)
    expect(ctx.state.activities[1]?.actualSec).toBe(180)
    expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(660)
    expect(dailySummary(ctx.state, ctx.clock.now())).toMatchObject({ moveSec: 360, breakCount: 1 })
  })
  it('T03 延后提醒并保留便签', () => {
    const ctx = scenario()
    ctx.send(start)
    ctx.set('14:50')
    ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'defer' })
    ctx.send({ type: 'saveNote', studyId: 's-1', note: '读图 3' })
    expect(selectAvatarView(ctx.state, ctx.clock.now())).toMatchObject({
      reminder: 'deferred',
      activity: 'study',
    })
    expect(ctx.state.studies[0]?.note).toBe('读图 3')
  })
})
it('T04 午休实际值与计划、夜间作息独立', () => {
  const ctx = scenario()
  ctx.send({ type: 'startActivity', kind: 'nap', plannedSec: 1200 })
  ctx.set('14:35')
  ctx.send({
    type: 'confirmActivity',
    activityId: 'a-1',
    seconds: 1500,
    count: null,
    source: 'timer',
    corrected: true,
  })
  const summary = dailySummary(ctx.state, ctx.clock.now())
  expect(summary.activities[0]?.actualSec).toBe(1500)
  expect(summary.sleepSec + summary.moveSec).toBe(0)
})
it('T05 跨午夜归入醒来日，重叠作息不会重复写入', () => {
  const ctx = scenario()
  ctx.send({ type: 'closeDay', note: '图3', quietUntil: at('23:00') })
  const awakeAt = campusTime('2026-12-18T07:10')
  ctx.set('2026-12-18T07:10')
  const save = { type: 'saveSleep', asleepAt: at('23:50'), awakeAt } as const
  ctx.send(save)
  ctx.send(save)
  expect(dailySummary(ctx.state, at('23:55')).sleepSec).toBe(0)
  expect(dailySummary(ctx.state, awakeAt).sleepSec).toBe(26400)
})
it('T06 有效手选优先，过期推测作废', () => {
  const hint = {
    source: 'inferred',
    place: 'dorm',
    reasons: [],
    observedAt: 1,
    expiresAt: 100,
  } as const
  expect(resolveHint(null, hint, 100)).toBeNull()
  expect(resolveHint({ ...hint, source: 'manual', place: 'library' }, hint, 10)?.place).toBe(
    'library',
  )
})
it('T07 计数器提供总数，停止后不更新', async () => {
  const counter = new ManualCounter()
  const samples: number[] = []
  const controller = new AbortController()
  await counter.start(
    'a',
    (e) => {
      if (e.type === 'sample') samples.push(e.count)
    },
    controller.signal,
  )
  ;[1, 2, 2, 3].forEach((n) => counter.input(n))
  controller.abort()
  counter.input(4)
  counter.stop()
  expect(samples.at(-1)).toBe(3)
})
