import { useNavigate } from 'react-router-dom'
import { useApp } from '../app/state'
import { enableChime } from './Session'
import { currentActivity, isMove, prefersQuiet } from '../domain/selectors'
import type { Activity, TimedKind, FatigueLabel, WalkPlan } from '../domain/model'

// Shared start action for study, movement and nap entry points.
export function useLaunch() {
  const { state, send, place, services } = useApp()
  const navigate = useNavigate()
  return (
    kind: TimedKind,
    minutes: number,
    before?: string,
    options?: {
      route?: WalkPlan
      suggestionId?: string
      name?: string
      exercise?: Activity['exercise']
      deadline?: number
      fatigue?: FatigueLabel[]
    },
  ) => {
    if (currentActivity(state)) return
    const now = services.clock.now()
    if (
      options?.deadline !== undefined &&
      (options.deadline <= now || options.deadline - now > 180 * 60000)
    )
      return
    const chime =
      (kind === 'break' || kind === 'nap') &&
      !!state.preferences.restSound &&
      !prefersQuiet(state, place, now) &&
      (state.windDowns[0]?.quietUntil ?? 0) <= now
    if (chime) enableChime()
    const id = send({
      type: 'startActivity',
      kind,
      plannedSec: minutes * 60,
      place,
      before,
      ...options,
      chime,
    })
    navigate('/' + (isMove({ kind }) ? 'move' : kind) + '/a-' + id, {
      state: { startedId: 'a-' + id },
    })
  }
}
