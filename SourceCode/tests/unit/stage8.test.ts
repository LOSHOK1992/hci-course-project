import { it, expect } from 'vitest'
import { usageDay } from '../../src/domain/selectors/usage'
import { at, scenario, start, libraryReturn } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { dailySummary, studySeconds } from '../../src/domain/selectors'
import { campusTime } from '../../src/domain/time'

it('L05 补记纸质阅读独立保留，重复、未来和与活动冲突的记录被拒绝', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.set('14:30')
  const reading = { type: 'logReading', start: at('13:55'), end: at('14:15') } as const
  ctx.send(reading)
  ctx.send(reading)
  ctx.send({ ...reading, end: at('14:31') })
  ctx.send({ type: 'logWalk', start: at('13:45'), end: at('13:55') })
  ctx.send({ ...reading, start: at('13:40'), end: at('13:54') })
  expect(ctx.state.readings).toHaveLength(1)
  expect(ctx.state.studyViews).toHaveLength(0)
  expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(1800)
})
it('L08 压力来源默认私密，不生成日常状态或建议，结束任务后仍可撤回首页展示和删除', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({ type: 'logStress', studyId: 's-1', reason: '  私人事项  ', shared: false })
  const row = snapshotSchema.parse(ctx.state).stress[0]!
  expect(row).toMatchObject({ reason: '私人事项', shared: false })
  expect(ctx.state.checkIns).toHaveLength(0)
  expect(ctx.state.suggestions).toHaveLength(0)
  ctx.send({ type: 'endStudy', studyId: 's-1' })
  ctx.send({ type: 'shareStress', id: row.id, shared: true })
  expect(ctx.state.stress[0]!.shared).toBe(true)
  ctx.send({ type: 'shareStress', id: row.id, shared: false })
  ctx.send({ type: 'deleteStress', id: row.id })
  expect(ctx.state.stress).toHaveLength(0)
})
it('L07 呼吸和跟做共享一次暂停，活动仅累计完成段，排除暂停和重复提交', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({ type: 'pauseStudy', studyId: 's-1' })
  ctx.set('14:01')
  ctx.send({
    type: 'confirmBreathing',
    studyId: 's-1',
    spans: [{ start: at('14:00'), end: at('14:00') + 35000 }],
  })
  const command = {
    type: 'confirmStretch',
    studyId: 's-1',
    posture: '坐姿',
    spans: [
      { start: at('14:01'), end: at('14:01') + 4000 },
      { start: at('14:02'), end: at('14:02') + 6000 },
    ],
  } as const
  const save = () => ctx.send({ ...command, spans: [...command.spans] })
  save()
  expect(ctx.state.activities).toHaveLength(1)
  ctx.set('14:03')
  save()
  save()
  expect(ctx.state.activities).toHaveLength(2)
  expect(ctx.state.activities[0]).toMatchObject({
    kind: 'stretch',
    actualSec: 10,
    breakId: ctx.state.activities[1]!.breakId,
  })
  expect(dailySummary(ctx.state, ctx.clock.now())).toMatchObject({ breakCount: 1, moveSec: 0 })
})
it('L05 阅读与计时取并集，跨日分割，缺少可见记录的旧日期显示未知', () => {
  const ctx = scenario()
  ctx.set('23:50')
  ctx.send(start)
  ctx.send({ type: 'studyView', visible: true })
  ctx.set('23:55')
  ctx.send({ type: 'studyView', visible: false })
  ctx.set('2026-12-18T00:10')
  ctx.send({ type: 'studyView', visible: true })
  ctx.send({ type: 'logReading', start: at('23:40'), end: campusTime('2026-12-18T00:05') })
  const day = (d: string) => usageDay(ctx.state, d, ctx.clock.now())
  expect(day('2026-12-17')).toMatchObject({ learning: 1200, visible: 300, extra: 600 })
  expect(day('2026-12-18')).toMatchObject({ learning: 600, visible: 0, extra: 0 })
  expect(day('2026-12-16').visible).toBeNull()
  ctx.send({ type: 'deleteReading', id: ctx.state.readings[0]!.id })
  expect(day('2026-12-17').learning).toBe(600)
})
it('L05 跳过保持未知，补步行只扣本人确认的时长', () => {
  for (const choice of ['skip', 'walked'] as const) {
    const ctx = libraryReturn()
    ctx.send({ type: 'respondReminder', choice, reminderId: 'r-1' })
    if (choice === 'walked')
      ctx.send({ type: 'backfillWalk', breakId: ctx.state.breaks[0]!.id, seconds: 180 })
    const day = usageDay(ctx.state, '2026-12-17', ctx.clock.now())
    expect(day.learning).toBe(choice === 'skip' ? 3120 : 2940)
    expect(day.items.some((i) => i.kind === 'unknown')).toBe(choice === 'skip')
  }
})

it('L05 旧版数据升级后可保留原始可见记录，不把两次观测之间的空白当作离开', () => {
  const ctx = scenario()
  const upgraded = snapshotSchema.parse({
    ...ctx.state,
    studyViews: [
      { start: at('12:00'), end: at('12:10') },
      { start: at('13:00'), end: at('13:10') },
    ],
    readings: undefined,
    stress: undefined,
    studyAway: undefined,
  })
  const day = usageDay(upgraded, '2026-12-17', ctx.clock.now())
  expect(day.visible).toBe(1200)
  expect(day.items.map((item) => item.kind)).toEqual(['visible', 'visible'])
  expect(upgraded.stress).toEqual([])
})

it('L05 跨午夜的补记步行按区间分摊，奇数秒不丢失也不重复扣除', () => {
  const ctx = scenario()
  ctx.set('23:10')
  ctx.send(start)
  ctx.set('23:59')
  ctx.send({ type: 'visibility', hidden: true })
  ctx.set('2026-12-18T00:02')
  ctx.send({ type: 'visibility', hidden: false })
  ctx.send({ type: 'respondReminder', choice: 'walked', reminderId: 'r-1' })
  ctx.send({ type: 'backfillWalk', breakId: ctx.state.breaks[0]!.id, seconds: 101 })
  const day = (date: string) => usageDay(ctx.state, date, ctx.clock.now()).timer
  expect(day('2026-12-17')).toBe(3000 - 33)
  expect(day('2026-12-18')).toBe(120 - 68)
  expect(day('2026-12-17') + day('2026-12-18')).toBe(
    studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now()),
  )
})

it('L07 未完成一步或与任务不符的跟做不生成活动和间歇', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({ type: 'pauseStudy', studyId: 's-1' })
  ctx.set('14:01')
  for (const [studyId, ms] of [
    ['s-1', 9999],
    ['s-1', 10001],
    ['s-2', 10000],
  ] as const) {
    ctx.send({
      type: 'confirmStretch',
      studyId,
      posture: '站姿',
      spans: [{ start: at('14:00'), end: at('14:00') + ms }],
    })
  }
  expect(ctx.state.activities).toHaveLength(0)
  expect(ctx.state.breaks).toHaveLength(0)
})
