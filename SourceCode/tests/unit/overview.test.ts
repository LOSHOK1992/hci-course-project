// @vitest-environment jsdom
import { it, expect } from 'vitest'
import { scenario, start, libraryReturn } from '../fixtures/scenario'
import { dailySummary, studySeconds } from '../../src/domain/selectors'
import { initialState, snapshotSchema } from '../../src/domain/model'
import { localSnapshot, SNAPSHOT_KEY } from '../../src/adapters/storage'

it('删除最后一个关联活动才移除间歇，保留仍在进行的计时', () => {
  const ctx = scenario()
  const { send, set } = ctx
  const summary = () => dailySummary(ctx.state, ctx.clock.now())
  send(start)
  set('14:05')
  send({ type: 'startActivity', kind: 'break', plannedSec: 60 })
  const save = {
    type: 'confirmActivity',
    activityId: 'a-2',
    seconds: 60,
    count: null,
    source: 'timer',
    corrected: false,
  } as const
  set('14:06')
  send(save)
  send({ type: 'startActivity', kind: 'walk', plannedSec: 120 })
  set('14:08')
  send({ ...save, activityId: 'a-4', seconds: 120 })
  send({ type: 'deleteRecord', kind: 'activity', id: 'a-2' })
  expect(summary()).toMatchObject({ breakCount: 1, moveSec: 120 })
  send({ type: 'startActivity', kind: 'other', plannedSec: 180 })
  send({ type: 'deleteRecord', kind: 'activity', id: 'a-4' })
  expect(ctx.state.breaks[0]?.confirmedAt).toBeNull()
  expect(summary().breakCount).toBe(0)
  expect(snapshotSchema.safeParse(ctx.state).success).toBe(true)
  send({ type: 'deleteRecord', kind: 'activity', id: 'a-7' })
  expect(ctx.state.activities).toHaveLength(1)
  send({ ...save, activityId: 'a-7' })
  expect(summary().breakCount).toBe(1)
  send({ type: 'deleteRecord', kind: 'activity', id: 'a-7' })
  expect(ctx.state.breaks).toHaveLength(0)
  expect(ctx.state.runtime.openBreakId).toBeUndefined()
  expect(snapshotSchema.safeParse(ctx.state).success).toBe(true)
})

it('删除补记恢复扣除的时间并清理关联反馈和撤销入口', () => {
  const ctx = libraryReturn()
  const { send } = ctx
  send({ type: 'respondReminder', reminderId: 'r-1', choice: 'walked' })
  send({ type: 'backfillWalk', breakId: 'b-4', seconds: 180 })
  send({ type: 'checkIn', phase: 'after', activityId: 'a-4', answer: '没变化' })
  send({ type: 'deleteRecord', kind: 'activity', id: 'a-4' })
  expect(ctx.state.runtime.pendingUndo).toBeUndefined()
  expect(ctx.state.checkIns).toHaveLength(0)
  expect(studySeconds(ctx.state, ctx.state.studies[0]!, ctx.clock.now())).toBe(52 * 60)
  expect(dailySummary(ctx.state, ctx.clock.now())).toMatchObject({ moveSec: 0, breakCount: 0 })
})

it('旧版自动勾选不视为主动偏好，保留原有健康记录与显示设置', () => {
  const ctx = scenario()
  ctx.send(start)
  const snapshot = ctx.state
  delete snapshot.preferences.quietConfigured
  snapshot.preferences.quietPlaces = ['library']
  snapshot.preferences.reducedMotion = true
  const store = localSnapshot()
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot))
  expect(initialState().preferences.quietPlaces).toEqual([])
  expect(store.load()?.preferences).toMatchObject({ quietPlaces: [], reducedMotion: true })
  expect(store.load()?.studies).toEqual(snapshot.studies)
  store.clear()
})
