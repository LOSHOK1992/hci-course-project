import { Link } from 'react-router-dom'
import type { TimeConflict } from '../domain/selectors/conflicts'
import { localInput } from '../domain/time'
import { activePath } from '../domain/selectors'
import { useApp } from '../app/state'
import { labels } from './common'

export function ConflictLink({ conflict, origin }: { conflict: TimeConflict; origin?: unknown }) {
  const { state } = useApp()
  const { kind, id, start, end } = conflict
  const active = kind === 'activity' && conflict.activity.status !== 'confirmed'
  const label =
    kind === 'activity' ? labels[conflict.activity.kind] : kind === 'reading' ? '纸质阅读' : '睡眠'
  const path =
    kind === 'reading'
      ? '/study/usage?reading=' + encodeURIComponent(id)
      : kind === 'sleep'
        ? '/sleep?id=' + encodeURIComponent(id)
        : active
          ? (activePath(state) ?? '/today')
          : '/records/' + encodeURIComponent(id)
  return (
    <p>
      重叠记录 ·{' '}
      <Link to={path} state={origin}>
        {active ? '返回' : '查看与修改'}
        {label} · {localInput(start).replace('T', ' ')} – {localInput(end).replace('T', ' ')}
      </Link>
    </p>
  )
}
