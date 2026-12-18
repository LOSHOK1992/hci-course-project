import { it, expect } from 'vitest'
import { level, texture } from '../../src/adapters/soundscape'
import { snapshotSchema, scenes, type SoundPlan } from '../../src/domain/model'
import { scenario, at } from '../fixtures/scenario'

const plan: SoundPlan = {
  scene: '雨声',
  preview: false,
  volume: 40,
  muted: false,
  until: at('14:02'),
  fade: 10,
}
it('R07 只在所选的最后十秒淡出，静音、直接停止与截止优先', () => {
  expect(level(plan, plan.until - 15000)).toBe(0.4)
  expect(level(plan, plan.until - 5000)).toBeCloseTo(0.2)
  expect(level({ ...plan, muted: true }, plan.until - 10000)).toBe(0)
  expect(level({ ...plan, fade: 0 }, plan.until - 100)).toBe(0.4)
  expect(level({ ...plan, fade: 0 }, plan.until)).toBe(0)
  expect(level({ ...plan, fade: 30 }, plan.until - 15000)).toBeCloseTo(0.2)
  expect(level({ ...plan, preview: true }, plan.until - 500)).toBeCloseTo(0.2)
})
it('R07 三种自制音景无削波且具有不同的频谱特征', () => {
  const energy = scenes.map((scene) => {
    const sound = texture(scene)
    let power = 0,
      change = 0,
      peak = 0
    for (let i = 0; i < sound.length; i++) {
      const sample = sound[i]!
      peak = Math.max(peak, Math.abs(sample))
      power += sample ** 2
      change += (sample - sound[(i + 1) % sound.length]!) ** 2
    }
    expect(peak).toBeLessThan(1)
    expect(Math.sqrt(power / sound.length)).toBeGreaterThan(0.04)
    return change / power
  })
  expect(energy[1]!).toBeLessThan(energy[0]!)
  expect(energy[0]!).toBeLessThan(energy[2]!)
})
it('R07 过期与无效计划不覆盖当前音景，停止后不留下自动播放请求', () => {
  const ctx = scenario()
  ctx.send({ type: 'setSound', plan })
  ctx.send({ type: 'setSound', plan: { ...plan, until: at('13:59') } })
  ctx.send({ type: 'setSound', plan: { ...plan, volume: 101 } })
  expect(snapshotSchema.parse(ctx.state).sound).toEqual(plan)
  ctx.send({ type: 'setSound' })
  expect(ctx.state.sound).toBeUndefined()
  expect(ctx.state.sleep).toEqual([])
})
it('R05 完成后可跨天修改或撤回感受，不改变静音、睡眠草稿或晨间自评', () => {
  const ctx = scenario()
  ctx.send({ type: 'closeDay', note: '明天再看', quietUntil: at('14:00') + 16 * 3600000 })
  ctx.send({ type: 'finishRelax', routine: '简短引导' })
  const id = ctx.state.relaxations[0]!.id
  ctx.set('2026-12-18T07:00')
  ctx.send({ type: 'relaxFeedback', id, answer: '放松些了' })
  expect(snapshotSchema.parse(ctx.state).relaxations[0]?.answer).toBe('放松些了')
  ctx.send({ type: 'relaxFeedback', id })
  expect(ctx.state.relaxations[0]?.answer).toBeUndefined()
  expect(ctx.state.windDowns[0]?.note).toBe('明天再看')
  expect(ctx.state.sleep).toHaveLength(0)
  expect(ctx.state.sleepDraft).toBeUndefined()
  expect(ctx.state.mornings).toHaveLength(0)
})
