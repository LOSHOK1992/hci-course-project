import { useApp } from '../app/state'
import type { Place } from '../domain/model'
import { placeNames } from './common'

export function QuietPreference({ place }: { place: Place }) {
  const { state, send } = useApp()
  const quiet = state.preferences.quietPlaces
  return (
    <label className="row">
      <input
        type="checkbox"
        checked={quiet.includes(place)}
        onChange={(e) =>
          send({
            type: 'preferences',
            patch: {
              quietPlaces: e.target.checked ? [...quiet, place] : quiet.filter((p) => p !== place),
            },
          })
        }
      />
      {placeNames[place]}优先安静活动
    </label>
  )
}
