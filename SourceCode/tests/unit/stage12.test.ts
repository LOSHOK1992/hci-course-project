import { expect, it } from 'vitest'
import { at, scenario, start, libraryReturn } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { usageDay } from '../../src/domain/selectors/usage'
import { habitProgress } from '../../src/domain/selectors/growth'
import { mergeWalk } from '../../src/domain/selectors'

const sleep = { type: 'saveSleep', asleepAt: at('00:00'), awakeAt: at('07:00') } as const
const walk = { type: 'logWalk', start: at('03:00'), end: at('03:10') } as const
const read = { type: 'logReading', start: at('06:10'), end: at('06:40') } as const
const later = { ...walk, start: at('07:00'), end: at('07:10') }
const config = { behavior: '每天步行一次', days: 7, target: 1 } as const
const setHabit = { type: 'setHabit', config } as const
const date = '2026-12-17'

it('P2 睡眠与阅读、步行互斥，双向录入、包含与局部重叠均拒绝，单点草稿保留', () => {
  for (const c of [read, walk]) {
    const ctx = scenario()
    ctx.send(c)
    ctx.send({ type: 'saveDraft', asleepAt: sleep.asleepAt })
    ctx.send(sleep)
    ctx.send({ ...sleep, asleepAt: c.end - 1 })
    expect(ctx.state.sleep).toHaveLength(0)
    expect(ctx.state.sleepDraft?.asleepAt).toBe(sleep.asleepAt)
  }
  const ctx = scenario()
  ctx.send(sleep)
  ctx.send(walk)
  ctx.send(read)
  expect(ctx.state.activities).toHaveLength(0)
  expect(ctx.state.readings).toHaveLength(0)
  ctx.send(later)
  ctx.send({ ...read, start: later.end, end: at('07:30') })
  expect(ctx.state.activities).toHaveLength(1)
  expect(ctx.state.readings).toHaveLength(1)
})
it('P2 修改时仅排除自己，冲突时保留原记录，合并步行不能跨入睡眠', () => {
  const ctx = scenario()
  ctx.send(sleep)
  const recordId = ctx.state.sleep[0]!.id
  ctx.send(later)
  const activityId = ctx.state.activities[0]!.id
  ctx.send({ ...read, start: at('07:15'), end: at('07:30') })
  const readingId = ctx.state.readings[0]!.id
  ctx.send({ ...sleep, recordId, awakeAt: at('07:31') })
  ctx.send({ ...read, recordId: readingId })
  ctx.send({ ...read, recordId: readingId, start: at('07:09'), end: at('07:18') })
  const edit = { type: 'editActivity', activityId, seconds: 600 } as const
  ctx.send({ ...edit, period: { start: at('06:55'), end: at('07:05') } })
  ctx.send({ ...edit, period: { start: at('07:10'), end: at('07:20') } })
  expect(mergeWalk(ctx.state, at('06:58'), at('07:08'), ctx.clock.now())).toBeUndefined()
  expect(ctx.state.activities[0]).toMatchObject({ startedAt: later.start, revision: 1 })
  expect(ctx.state.readings[0]?.start).toBe(at('07:15'))
  expect(ctx.state.sleep[0]?.awakeAt).toBe(sleep.awakeAt)
  ctx.send({ ...sleep, recordId, awakeAt: at('06:55') })
  ctx.send({ ...edit, period: { start: at('06:55'), end: at('07:05') } })
  ctx.send({ ...read, recordId: readingId, start: at('07:05'), end: at('07:30') })
  expect(ctx.state.activities[0]).toMatchObject({ startedAt: at('06:55'), id: activityId })
  expect(ctx.state.readings[0]).toMatchObject({ start: at('07:05'), id: readingId })
  expect(ctx.state.sleep[0]).toMatchObject({ awakeAt: at('06:55'), id: recordId })
})
it('P2 阅读与学习计时仍取并集，核实起身时也不能重复计入阅读时段', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.set('14:20')
  ctx.send({ ...read, start: at('13:55'), end: at('14:15') })
  expect(usageDay(ctx.state, date, ctx.clock.now()).learning).toBe(1500)
  const back = libraryReturn()
  back.send({ ...read, start: at('14:48'), end: at('14:50') })
  back.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
  expect(back.state.activities).toHaveLength(0)
  expect(back.state.reminders[0]?.hiddenAt).toBe(at('14:47'))
})
it('P3 历史周期仅能撤销补记，有自动来源时仍点亮，不修改下一轮', () => {
  for (const automatic of [false, true]) {
    const ctx = scenario()
    ctx.send(setHabit)
    const id = ctx.state.habits[0]!.id
    const mark = { type: 'markHabit', id, date, checked: true } as const
    ctx.send(mark)
    if (automatic) ctx.send(walk)
    ctx.send({ type: 'nextHabit', id })
    const current = ctx.state.habits[0]
    ctx.send({ ...mark, checked: false })
    ctx.send(mark)
    const old = ctx.state.habits[1]!
    expect(old.manual).toEqual([])
    expect(habitProgress(ctx.state, old, ctx.clock.now()).achieved).toBe(automatic)
    expect(ctx.state.habits[0]).toEqual(current)
  }
})
it('P4 原周期调整保留暂停和来源，次日生效时零点边界仅属于下一轮', () => {
  const ctx = scenario()
  ctx.send(setHabit)
  ctx.send(walk)
  const id = ctx.state.habits[0]!.id
  ctx.send({ type: 'pauseHabit', id })
  ctx.set('14:08')
  ctx.send({ ...setHabit, config: { ...config, days: 3 } })
  expect(ctx.state.habits).toHaveLength(1)
  expect(ctx.state.habits[0]).toMatchObject({ id, days: 3, pauses: [{ end: null }] })
  ctx.send({ type: 'resumeHabit', id })
  ctx.send({ ...setHabit, tomorrow: true })
  ctx.send({ ...setHabit, config: { ...config, days: 14 } })
  const counts = () => {
    const state = snapshotSchema.parse(ctx.state)
    return state.habits.map((h) => habitProgress(state, h, ctx.clock.now()).count)
  }
  expect(counts()).toEqual([0, 1])
  ctx.set('2026-12-18T00:00')
  ctx.send({ ...walk, start: at('23:55'), end: ctx.clock.now() })
  expect(counts()).toEqual([1, 1])
  expect(ctx.state.habits[0]?.days).toBe(14)
})
it('P4 缩短至已过日期时次日生效，更换行为再切回和旧快照不会重复使用同一活动', () => {
  const ctx = scenario()
  ctx.send(setHabit)
  ctx.send(walk)
  ctx.send({ ...setHabit, config: { ...config, behavior: '午休一次' } })
  ctx.set('14:02')
  ctx.send(setHabit)
  const state = snapshotSchema.parse(ctx.state)
  expect(state.habits.map((h) => habitProgress(state, h, ctx.clock.now()).count)).toEqual([0, 0, 1])
  ctx.set('2026-12-21T12:00')
  ctx.send({ ...setHabit, config: { ...config, days: 3 } })
  expect(ctx.state.habits[0]?.start).toBe(ctx.clock.now() + 12 * 3600000)
})

it('P4 升级前已存在的同日重叠周期按旧周期结束时间划分', () => {
  const ctx = scenario()
  ctx.send(setHabit)
  ctx.send(walk)
  const state = snapshotSchema.parse(ctx.state)
  const old = state.habits[0]!
  state.habits.unshift({ ...old, id: 'habit-replaced', days: 3 })
  old.end = ctx.clock.now()
  expect(state.habits.map((h) => habitProgress(state, h, ctx.clock.now()).count)).toEqual([0, 1])
})
