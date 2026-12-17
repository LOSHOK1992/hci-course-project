import { initialState } from '../../src/domain/model'
import type { Command } from '../../src/domain/commands'
import { reducer } from '../../src/domain/reducer'
import { campusTime } from '../../src/domain/time'

export const at = (time: string) => campusTime('2026-12-17T' + time)
export const start = {
  type: 'startStudy',
  title: '复习图 3',
  intervalSec: 3000,
  seated: true,
} as const
export function scenario() {
  let n = 0
  let snapshot = initialState()
  let now = at('14:00')
  return {
    clock: { now: () => now },
    get state() {
      return snapshot
    },
    set(time: string) {
      now = time.includes('T') ? campusTime(time) : at(time)
    },
    send(command: Command) {
      snapshot = reducer(snapshot, { stamp: { id: String(++n), now }, command })
      return snapshot
    },
  }
}
export function libraryReturn() {
  const ctx = scenario()
  ctx.send(start)
  ctx.set('14:47')
  ctx.send({ type: 'visibility', hidden: true })
  ctx.set('14:52')
  ctx.send({ type: 'visibility', hidden: false })
  return ctx
}
