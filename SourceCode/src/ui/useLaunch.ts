import { useNavigate } from 'react-router-dom'
import { useApp } from '../app/state'
import { currentActivity, isMove } from '../domain/selectors'
import type { Activity } from '../domain/model'

// Shared start action for study, movement and nap entry points.
export function useLaunch() {
  const { state, send, place } = useApp()
  const navigate = useNavigate()
  return (kind: Activity['kind'], minutes: number, before?: string) => {
    if (currentActivity(state)) return
    const id = send({ type: 'startActivity', kind, plannedSec: minutes * 60, place, before })
    navigate('/' + (isMove({ kind }) ? 'move' : kind) + '/a-' + id)
  }
}
