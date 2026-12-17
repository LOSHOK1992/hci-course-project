import { it, expect } from 'vitest'
import { at, libraryReturn, scenario, start } from '../fixtures/scenario'
import { snapshotSchema } from '../../src/domain/model'
import { dailySummary, mergeWalk, studySeconds } from '../../src/domain/selectors'

it('更正关联步行后必须确认最新版本，撤销恢复净学习时间并清理反馈', () => {
  const ctx = libraryReturn()
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
  const { id: activityId, breakId } = ctx.state.activities[0]!
  ctx.send({ type: 'editActivity', activityId, seconds: 120 })
  const stale = ctx.state.activities[0]!.revision
  ctx.send({ type: 'editActivity', activityId, seconds: 180 })
  ctx.send({ type: 'checkIn', activityId, phase: 'after', answer: '轻松' })
  expect(ctx.state.checkIns).toHaveLength(1)
  const undo = { type: 'undoBreak', breakId: breakId! } as const
  ctx.send(undo)
  ctx.send({ ...undo, confirmedRevision: stale })
  expect(ctx.state.activities[0]!.actualSec).toBe(180)
  expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(49 * 60)
  ctx.send({ ...undo, confirmedRevision: ctx.state.activities[0]!.revision })
  expect(ctx.state.breaks).toHaveLength(0)
  expect(ctx.state.activities).toHaveLength(0)
  expect(ctx.state.checkIns).toHaveLength(0)
  expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(52 * 60)
  expect(snapshotSchema.safeParse(ctx.state).success).toBe(true)
})
it('跳过返回核实保留未知，未产生虚构间歇或恢复坐姿', () => {
  const ctx = libraryReturn()
  ctx.send({ type: 'respondReminder', reminderId: 'r-1', choice: 'skip' })
  expect(ctx.state.breaks).toHaveLength(0)
  expect(ctx.state.studies[0]!.seatedSpans.at(-1)?.end).toBe(at('14:47'))
  expect(ctx.state.reminders.at(-1)?.dueAt).toBe(at('15:42'))
})
it('合并步行保留原标识，不接受完全覆盖的重复输入、跨多条记录或被修正的时长', () => {
  const ctx = scenario()
  const log = { type: 'logWalk', start: at('12:10'), end: at('12:20') } as const
  ctx.send(log)
  const mergeId = ctx.state.activities[0]!.id
  const candidate = (start: string, end: string) =>
    mergeWalk(ctx.state, at(start), at(end), ctx.clock.now())
  expect(candidate('12:11', '12:19')).toBeUndefined()
  ctx.send({ ...log, start: at('12:15'), end: at('12:23'), mergeId })
  expect(ctx.state.activities).toHaveLength(1)
  expect(ctx.state.activities[0]!.id).toBe(mergeId)
  expect(dailySummary(ctx.state, ctx.clock.now()).moveSec).toBe(780)
  ctx.send({ ...log, start: at('12:30'), end: at('12:35') })
  expect(candidate('12:20', '12:31')).toBeUndefined()
  ctx.send({ type: 'editActivity', activityId: mergeId, seconds: 400 })
  expect(candidate('12:20', '12:25')).toBeUndefined()
  ctx.send({ ...log, mergeId, start: at('12:09') })
  expect(ctx.state.activities[1]!.actualSec).toBe(400)
})
it('固定起身时间不受延长影响，草稿只在完整作息保存后清除', () => {
  const ctx = scenario()
  const nap = {
    type: 'startActivity',
    kind: 'nap',
    plannedSec: 900,
    deadline: at('14:06'),
  } as const
  ctx.send({ ...nap, deadline: at('17:01') })
  expect(ctx.state.activities).toHaveLength(0)
  ctx.send(nap)
  const activityId = ctx.state.activities[0]!.id
  ctx.send({ type: 'extendNap', activityId })
  expect(ctx.state.activities[0]!).toMatchObject({ plannedSec: 360, deadline: nap.deadline })
  ctx.send({ type: 'discardActivity', activityId })
  ctx.send({ type: 'saveDraft', awakeAt: at('07:00') })
  expect(ctx.state.sleep).toHaveLength(0)
  ctx.send({ type: 'saveSleep', asleepAt: at('08:00'), awakeAt: at('07:00') })
  expect(ctx.state.sleepDraft?.awakeAt).toBe(at('07:00'))
  ctx.send({ type: 'saveSleep', asleepAt: at('01:00'), awakeAt: at('07:00') })
  expect(ctx.state.sleepDraft).toBeUndefined()
  expect(ctx.state.sleep).toHaveLength(1)
})
it('误收尾恢复原便签并暂停，静音已经结束时不能重新打开旧任务', () => {
  const ctx = scenario()
  ctx.send(start)
  ctx.send({ type: 'saveNote', studyId: 's-1', note: '原便签' })
  ctx.set('14:10')
  const close = { type: 'closeDay', note: '明天的进度', quietUntil: at('15:00') } as const
  ctx.send(close)
  ctx.set('14:40')
  ctx.send({ type: 'undoClose', windDownId: ctx.state.windDowns[0]!.id })
  expect(ctx.state.studies[0]!).toMatchObject({ note: '原便签', endedAt: null })
  expect(ctx.state.runtime.suspendedStudyId).toBe('s-1')
  expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(600)
  ctx.send(close)
  ctx.set('15:01')
  ctx.send({ type: 'undoClose', windDownId: ctx.state.windDowns[0]!.id })
  expect(ctx.state.windDowns).toHaveLength(1)
  expect(snapshotSchema.safeParse(ctx.state).success).toBe(true)
})
