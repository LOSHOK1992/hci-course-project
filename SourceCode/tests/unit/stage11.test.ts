import { it, expect } from 'vitest'
import { scenario, at, start, libraryReturn } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { habitProgress, weeklyReport } from '../../src/domain/selectors/growth'
import { prefersQuiet } from '../../src/domain/selectors'
import { dayMs } from '../../src/domain/selectors/progress'

const config = { behavior: '自习时主动休息一次', days: 3, target: 1, place: 'library' } as const
const goal = { type: 'setHabit', config } as const
const walk = { type: 'startActivity', kind: 'walk', plannedSec: 180, place: 'library' } as const
const confirm = {
  type: 'confirmActivity',
  seconds: 120,
  count: null,
  source: 'timer',
  corrected: false,
} as const
const accept = { type: 'suggestion', choice: 'accept', kind: 'walk', place: 'library' } as const
it('旧快照保留活动，不从未采集的建议推断接受或试用', () => {
  const c = scenario()
  c.send(walk)
  c.set('14:02')
  c.send({ ...confirm, activityId: 'a-1' })
  const loaded = snapshotSchema.parse({
    ...c.state,
    habits: undefined,
    quietTrials: undefined,
    suggestions: undefined,
  })
  expect(loaded.activities).toHaveLength(1)
  expect(loaded.habits).toEqual([])
  expect(loaded.quietTrials).toEqual([])
  expect(weeklyReport(loaded, c.clock.now(), 'all').accepted).toEqual([])
})
it('H05 同日两条步行只点亮一次，删除最后一条才回退，午休单独计算', () => {
  const c = scenario()
  c.send({ ...goal, config: { ...config, behavior: '每天步行一次' } })
  const progress = () => habitProgress(c.state, c.state.habits[0]!, c.clock.now())
  for (const time of ['14:02', '14:04']) {
    c.send(walk)
    c.set(time)
    c.send({ ...confirm, activityId: c.state.activities[0]!.id })
  }
  expect(progress().dates[0]?.activities).toHaveLength(2)
  expect(progress().count).toBe(1)
  for (const count of [1, 0]) {
    c.send({ type: 'deleteRecord', kind: 'activity', id: c.state.activities[0]!.id })
    expect(progress().count).toBe(count)
  }
  c.send({ ...goal, config: { ...config, behavior: '午休一次' } })
  c.send({ ...walk, kind: 'nap' })
  c.set('14:06')
  c.send({ ...confirm, activityId: c.state.activities[0]!.id })
  expect(progress().achieved).toBe(true)
})
it('H05 学习间歇确认后按场景点亮，手动和自动同日只计一次，移除来源回退', () => {
  const c = scenario()
  c.send(goal)
  const h = () => habitProgress(c.state, c.state.habits[0]!, c.clock.now())
  const manual = { type: 'markHabit', id: 'habit-1', date: '2026-12-17', checked: true } as const
  c.send(manual)
  c.send(manual)
  c.send(start)
  c.send(walk)
  expect(h().dates[0]?.activities).toHaveLength(0)
  c.set('14:02')
  const activityId = c.state.activities[0]!.id
  c.send({ ...confirm, activityId })
  expect(h().count).toBe(1)
  c.send({ ...manual, checked: false })
  expect(h().achieved).toBe(true)
  c.send(manual)
  expect(c.state.habits[0]?.manual).toHaveLength(0)
  c.send({ type: 'deleteRecord', kind: 'activity', id: activityId })
  expect(h().count).toBe(0)
  expect(h().achieved).toBe(false)
})
it('H05 未绑定学习、场景不符、暂停和未来日期均不点亮', () => {
  const c = scenario()
  c.send(goal)
  c.send(walk)
  c.send({ ...confirm, activityId: 'a-2' })
  c.send(start)
  c.send({ ...walk, place: 'dorm' })
  c.send({ ...confirm, activityId: 'a-5' })
  c.send({ type: 'markHabit', date: '2026-12-18', checked: true, id: 'habit-1' })
  c.send({ type: 'pauseHabit', id: 'habit-1' })
  c.send(walk)
  c.set('14:02')
  c.send({ ...confirm, activityId: 'a-8' })
  c.send({ type: 'markHabit', date: '2026-12-17', checked: true, id: 'habit-1' })
  c.set('14:03')
  c.send({ type: 'resumeHabit', id: 'habit-1' })
  expect(habitProgress(c.state, c.state.habits[0]!, c.clock.now()).count).toBe(0)
})
it('H05 核实离开记录和撤销间歇同步，延续周期不重复使用同一天', () => {
  const c = libraryReturn()
  c.send(goal)
  c.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked', place: 'library' })
  const h = () => habitProgress(c.state, c.state.habits[0]!, c.clock.now())
  expect(h().count).toBe(1)
  c.send({ type: 'undoBreak', breakId: c.state.breaks[0]!.id })
  expect(h().count).toBe(0)
  const id = c.state.habits[0]!.id
  c.send({ type: 'markHabit', date: '2026-12-17', checked: true, id })
  c.send({ type: 'nextHabit', id })
  expect(h().dates[0]?.date).toBe('2026-12-18')
  expect(h().count).toBe(0)
  expect(snapshotSchema.parse(c.state).habits).toHaveLength(2)
})
it('H06 接受后放弃仅计接受，未采纳的自发步行和换一项不计完成', () => {
  const c = scenario()
  c.send(accept)
  c.send({ ...walk, suggestionId: '1' })
  c.send({ type: 'discardActivity', activityId: 'a-2' })
  c.send(walk)
  c.send({ ...confirm, activityId: 'a-4' })
  c.send({ ...accept, choice: 'replace' })
  const report = weeklyReport(c.state, at('14:00'), 'library')
  expect(report.accepted).toHaveLength(1)
  expect(report.completed).toHaveLength(0)
  expect(report.other).toHaveLength(1)
  expect(weeklyReport(c.state, at('14:00'), 'dorm').accepted).toHaveLength(0)
})
it('H06 周日接受、周一完成，按接受周关联唯一反馈，删除后回退', () => {
  const c = scenario()
  c.set('2026-12-20T23:59')
  c.send(accept)
  c.send({ ...walk, suggestionId: '1' })
  c.set('2026-12-21T00:01')
  c.send({ ...confirm, activityId: 'a-2' })
  const report = () => weeklyReport(snapshotSchema.parse(c.state), at('14:00'), 'all')
  c.send({ type: 'checkIn', activityId: 'a-2', phase: 'before', answer: '想动一动' })
  expect(report().responded).toHaveLength(0)
  for (const answer of ['没变化', '舒服些了'])
    c.send({ type: 'checkIn', activityId: 'a-2', phase: 'after', answer })
  expect(report().responded).toMatchObject([{ feedback: '舒服些了' }])
  expect(weeklyReport(c.state, c.clock.now(), 'all').accepted).toHaveLength(0)
  c.send({ type: 'deleteRecord', kind: 'activity', id: 'a-2' })
  expect(report().accepted).toHaveLength(1)
  expect(report().completed).toHaveLength(0)
  expect(report().responded).toHaveLength(0)
})
it('H06 睡前收尾与撤销只影响对应完成，不暴露私密便签', () => {
  const c = scenario()
  c.send({ ...accept, kind: 'night' })
  c.send({ type: 'closeDay', quietUntil: at('15:00'), note: '私人内容', suggestionId: '1' })
  const report = () => weeklyReport(c.state, c.clock.now(), 'library')
  expect(report().completed).toHaveLength(1)
  expect(JSON.stringify(report())).not.toContain('私人内容')
  c.send({ type: 'undoClose', windDownId: 'w-2' })
  expect(report().completed).toHaveLength(0)
})
it('H06 试用不覆盖长期偏好，跨周刷新到期、主动恢复和长期保留分开', () => {
  const c = scenario()
  c.send({ type: 'preferences', patch: { quietPlaces: ['classroom'] } })
  const trial = { type: 'quietTrial', place: 'library', action: 'start' } as const
  c.send(trial)
  const state = snapshotSchema.parse(c.state)
  const end = at('14:00') + 7 * dayMs
  expect(prefersQuiet(state, 'library', end - 1)).toBe(true)
  expect(prefersQuiet(state, 'library', end)).toBe(false)
  expect(prefersQuiet(state, 'dorm', at('14:00'))).toBe(false)
  expect(prefersQuiet(state, 'classroom', end)).toBe(true)
  c.send({ ...trial, action: 'restore' })
  expect(prefersQuiet(c.state, 'library')).toBe(false)
  c.send(trial)
  c.send({ ...trial, action: 'keep' })
  expect(c.state.quietTrials).toHaveLength(0)
  expect(prefersQuiet(c.state, 'library', end)).toBe(true)
})
