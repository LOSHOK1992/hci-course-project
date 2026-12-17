import { it, expect } from 'vitest'
import { at, libraryReturn, scenario, start } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { dailySummary } from '../../src/domain/selectors'

it('手动步行以实际结束时间归档，重复提交与未来时段均被拦截', () => {
  const ctx = scenario()
  const walk = { type: 'logWalk', start: at('12:00'), end: at('12:08') } as const
  ctx.send(walk)
  ctx.send(walk)
  ctx.send({ ...walk, end: at('14:01') })
  ctx.send({ ...walk, start: at('12:09'), end: at('14:01') })
  expect(ctx.state.activities).toHaveLength(1)
  expect(ctx.state.activities[0]).toMatchObject({ endedAt: at('12:08'), source: 'manual' })
  expect(dailySummary(ctx.state, ctx.clock.now())).toMatchObject({ moveSec: 480, breakCount: 0 })
  expect(snapshotSchema.safeParse(ctx.state).success).toBe(true)
})

it('补记不与学习计时或离屏补记重复计算', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.set('14:10')
  ctx.send({ type: 'logWalk', start: at('14:02'), end: at('14:07') })
  expect(ctx.state.activities).toHaveLength(0)
  const back = libraryReturn()
  back.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
  back.send({ type: 'logWalk', start: at('14:48'), end: at('14:50') })
  expect(back.state.activities).toHaveLength(1)
})
