import { useApp, useNow } from '../app/state'
import { activeTrial } from '../domain/selectors'
import { dayKey, timeOf } from '../domain/time'
import type { Place } from '../domain/model'
import { placeNames } from './common'

export function QuietPreference({ place }: { place: Place }) {
  const { state, send } = useApp()
  const quiet = state.preferences.quietPlaces
  const trial = activeTrial(state, place, useNow())
  return (
    <label className="row">
      <input
        type="checkbox"
        checked={!!trial || quiet.includes(place)}
        onChange={(e) =>
          trial
            ? send({ type: 'quietTrial', place, action: 'restore' })
            : send({
                type: 'preferences',
                patch: {
                  quietPlaces: e.target.checked
                    ? [...quiet, place]
                    : quiet.filter((p) => p !== place),
                },
              })
        }
      />
      {placeNames[place]}优先安静活动
      {trial && (
        <small>
          试用至 {dayKey(trial.end)} {timeOf(trial.end)}，取消勾选可提前恢复
        </small>
      )}
    </label>
  )
}
