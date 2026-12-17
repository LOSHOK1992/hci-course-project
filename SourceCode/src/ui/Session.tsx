import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useApp, useNow } from '../app/state'
import { currentActivity, currentStudy, prefersQuiet, activePath } from '../domain/selectors'
import { elapsed, dayKey, timeOf } from '../domain/time'
import type { Activity, Snapshot } from '../domain/model'
import styles from './Session.module.css'

let sound: AudioContext | undefined
export function enableChime() {
  try {
    sound ??= new AudioContext()
    void sound.resume().catch(() => {})
  } catch {
    /* Visual prompts remain available. */
  }
}
export function playChime(frequency = 660) {
  if (!sound || sound.state !== 'running' || document.hidden) return false
  const tone = sound.createOscillator()
  const volume = sound.createGain()
  const at = sound.currentTime
  tone.frequency.value = frequency
  volume.gain.setValueAtTime(0, at)
  volume.gain.linearRampToValueAtTime(0.08, at + 0.03)
  volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.7)
  tone.connect(volume).connect(sound.destination)
  tone.start(at)
  tone.stop(at + 0.75)
  return true
}
export function RestSound() {
  const { state, send, place } = useApp()
  const now = useNow()
  const quiet = prefersQuiet(state, place) || (state.windDowns[0]?.quietUntil ?? 0) > now
  return (
    <label className={styles.sound}>
      <input
        type="checkbox"
        checked={!quiet && !!state.preferences.restSound}
        disabled={quiet}
        onChange={(e) => {
          if (e.target.checked) enableChime()
          send({ type: 'preferences', patch: { restSound: e.target.checked } })
        }}
      />
      {quiet ? '静音中 · 仅文字提醒' : '到点轻响一声（仅前台）'}
    </label>
  )
}
export function restRemaining(activity: Activity, now: number) {
  return activity.deadline
    ? Math.ceil((activity.deadline - now) / 1000)
    : (activity.plannedSec ?? 0) - elapsed(activity.runningSpans, now)
}
export function windDownDue(state: Snapshot, now: number) {
  const time = state.preferences.closeTime
  const last = state.windDowns[0]
  return Boolean(
    time &&
    timeOf(now) >= time &&
    (!last || (last.quietUntil <= now && dayKey(last.closedAt) !== dayKey(now))),
  )
}
export function SessionNotice() {
  const { state, place } = useApp()
  const now = useNow()
  const { pathname } = useLocation()
  const a = currentActivity(state)
  const quiet = (state.windDowns[0]?.quietUntil ?? 0) > now
  const done = a && (a.kind === 'nap' || a.kind === 'break') && restRemaining(a, now) <= 0
  const sounded = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!done || !a) {
      sounded.current = undefined
      return
    }
    if (sounded.current === a.id) return
    sounded.current = a.id
    if (
      a.chime &&
      !quiet &&
      !prefersQuiet(state, place) &&
      !document.hidden &&
      restRemaining(a, now) >= -2
    )
      playChime()
  }, [done, a, now, quiet, state, place])
  const path = activePath(state)
  if (done && path && path !== pathname && pathname !== '/today')
    return (
      <Link className="notice" to={path}>
        {a.kind === 'nap' ? '午休' : '短休'}时间到了 · 核对记录
      </Link>
    )
  if (
    a ||
    quiet ||
    !windDownDue(state, now) ||
    pathname === '/wind-down' ||
    pathname === '/settings' ||
    pathname === '/sleep' ||
    pathname.includes('records/')
  )
    return null
  if (!currentStudy(state) && pathname === '/today') return null
  return (
    <Link className="notice" to="/wind-down">
      {state.preferences.closeTime} · 到睡前收尾时间了，给明天留句话
    </Link>
  )
}
