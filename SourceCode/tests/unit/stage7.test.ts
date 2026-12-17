import { it, expect } from 'vitest'
import { at, scenario } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { rhythmWeek } from '../../src/domain/selectors/rhythm'
import { dailySummary } from '../../src/domain/selectors'
import { campusTime } from '../../src/domain/time'

const date = '2026-12-17'
const energy = { type: 'morning', date, field: 'energy', score: 4 } as const
const night = {
  type: 'saveSleep',
  asleepAt: campusTime('2026-12-16T23:50'),
  awakeAt: at('07:10'),
} as const

it('R08 只答一项，独立修改与清除，不覆盖日常自评', () => {
  const ctx = scenario()
  ctx.send({ type: 'checkIn', phase: 'daily', answer: '眼睛累' })
  ctx.send(energy)
  const today = () => dailySummary(ctx.state, at('14:00'))
  expect(today().morning).toEqual({ date, energy: 4 })
  expect(today().sleep).toHaveLength(0)
  ctx.send({ ...energy, field: 'quality', score: 2 })
  ctx.send({ ...energy, score: 3 })
  ctx.send({ ...energy, score: null })
  expect(today().morning).toEqual({ date, quality: 2 })
  expect(today().feedback?.answer).toBe('眼睛累')
  ctx.send({ ...energy, field: 'quality', score: null })
  expect(today().morning).toBeUndefined()
})
it('R08 先评后补作息，草稿与缺失日不生成虚构睡眠', () => {
  const ctx = scenario()
  ctx.send(energy)
  ctx.send({ type: 'saveDraft', asleepAt: night.asleepAt })
  expect(dailySummary(ctx.state, at('14:00')).sleepSec).toBe(0)
  ctx.send(night)
  const saved = snapshotSchema.parse(JSON.parse(JSON.stringify(ctx.state)))
  expect(dailySummary(saved, at('14:00'))).toMatchObject({
    sleepSec: 26400,
    morning: { energy: 4 },
  })
  expect(saved.sleepDraft).toBeUndefined()
})
it('R08 跨日修改作息不移动感受，拒绝未来日期、错误日期与无效等级', () => {
  const ctx = scenario()
  ctx.send(energy)
  ctx.send(night)
  ctx.send({ ...energy, date: '2026-12-18' })
  ctx.send({ ...energy, date: '2026-02-30' })
  ctx.send({ ...energy, score: 6 })
  ctx.set('2026-12-18T10:00')
  ctx.send({
    ...night,
    recordId: ctx.state.sleep[0]!.id,
    asleepAt: at('23:00'),
    awakeAt: campusTime('2026-12-18T07:10'),
  })
  expect(ctx.state.mornings).toEqual([{ date, energy: 4 }])
  expect(dailySummary(ctx.state, ctx.clock.now()).morning).toBeUndefined()
  expect(dailySummary(ctx.state, at('14:00')).sleep).toHaveLength(0)
})

it('R04 以醒来日对齐跨午夜区间，午休单列，分段睡眠按日期计晚数', () => {
  const ctx = scenario()
  ctx.send(night)
  ctx.send({ type: 'saveSleep', asleepAt: at('07:30'), awakeAt: at('08:00') })
  ctx.send({ type: 'preferences', patch: { sleepTarget: { bed: '23:00', wake: '07:00' } } })
  ctx.send({ type: 'startActivity', kind: 'nap', plannedSec: 1200 })
  ctx.set('14:20')
  ctx.send({
    type: 'confirmActivity',
    activityId: ctx.state.activities[0]!.id,
    seconds: 1200,
    count: null,
    corrected: false,
    source: 'timer',
  })
  const week = rhythmWeek(ctx.state, at('14:20'))
  expect(week.targetHours).toEqual([-1, 7])
  expect(week.complete).toBe(1)
  expect(week.days[6]!.seconds).toBe(28200)
  const bars = week.days[6]!.bars
  expect(bars[0]?.from).toBeCloseTo(-1 / 6)
  expect(bars[0]?.to).toBeCloseTo(7 + 1 / 6)
  expect(bars[2]).toMatchObject({ nap: true, from: 14 })
  expect(week.days[5]!.bars).toHaveLength(0)
})
it('旧快照可继续使用，空白历史不会变成晨间自评或建议采纳', () => {
  const ctx = scenario()
  ctx.send(night)
  const legacy = JSON.parse(JSON.stringify(ctx.state))
  delete legacy.mornings
  delete legacy.studyViews
  delete legacy.suggestions
  expect(snapshotSchema.parse(legacy)).toMatchObject({
    mornings: [],
    studyViews: [],
    suggestions: [],
    sleep: [{ awakeAt: night.awakeAt }],
  })
})
it('H06 更换运动种类不算完成原建议，一次建议只关联一次启动', () => {
  const ctx = scenario()
  ctx.send({ type: 'suggestion', choice: 'accept', kind: 'other', place: 'library' })
  const cmd = {
    type: 'startActivity',
    plannedSec: 60,
    suggestionId: '1',
    place: 'library',
  } as const
  ctx.send({ ...cmd, kind: 'walk' })
  expect(ctx.state.suggestions[0]?.activityId).toBeUndefined()
  ctx.send({ type: 'discardActivity', activityId: 'a-2' })
  ctx.send({ ...cmd, kind: 'other' })
  ctx.send({ type: 'discardActivity', activityId: 'a-4' })
  ctx.send({ ...cmd, kind: 'other' })
  expect(ctx.state.suggestions[0]?.activityId).toBe('a-4')
})
