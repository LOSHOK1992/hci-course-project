import { useState } from 'react'
import { ChevronDown, MapPin, Sprout } from 'lucide-react'
import { useApp } from '../app/state'
import type { Place } from '../domain/model'
import { dayTitle } from '../domain/time'
import { AvatarSlot, placeNames } from './common'
import mark from './mark.svg'
import styles from './Campus.module.css'

export function CampusHeader({ now, title }: { now: number; title: string }) {
  const { place, choosePlace, state, send } = useApp()
  return (
    <header className={styles.header}>
      <h1 aria-label={title}>
        <span className={styles.brand}>
          <img src={mark} alt="" />
          {title === '今天' ? '校园健康管家' : title}
        </span>
        <span className={styles.title}>{title}</span>
      </h1>
      <div className={styles.tools}>
        <span className={styles.date}>{dayTitle(now)}</span>
        {title !== '今天' && !state.preferences.showAvatar && (
          <button
            className={styles.show}
            aria-label="显示杉团"
            title="显示杉团"
            onClick={() => send({ type: 'preferences', patch: { showAvatar: true } })}
          >
            <Sprout size={19} />
          </button>
        )}
        <label className={styles.place}>
          <MapPin size={16} />
          {place ? placeNames[place] : '选择场景'}
          <ChevronDown size={14} />
          <select
            aria-label="选择场景"
            value={place ?? ''}
            onChange={(e) => choosePlace((e.target.value || undefined) as Place | undefined)}
          >
            <option value="">未选择</option>
            {Object.entries(placeNames).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  )
}

export function Companion({ pose }: { pose?: 'study' | 'move' | 'sleepPrep' | 'idle' }) {
  const { state } = useApp()
  const [replay, setReplay] = useState(0)
  return (
    state.preferences.showAvatar && (
      <div className={styles.companion}>
        <AvatarSlot key={replay} pose={pose} />
        {!state.preferences.reducedMotion && (
          <button
            className={styles.replay}
            aria-label="重播杉团动作"
            onClick={() => setReplay((n) => n + 1)}
          />
        )}
      </div>
    )
  )
}
