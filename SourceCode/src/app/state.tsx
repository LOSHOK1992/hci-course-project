import {
  createContext,
  useContext,
  useState,
  useReducer,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import { initialState, type Snapshot, type Place } from '../domain/model'
import { reducer } from '../domain/reducer'
import type { Action, Command } from '../domain/commands'
import type { Services, ContextHint } from '../ports'
import { closeSpan } from '../domain/time'
import { resolveHint, currentActivity } from '../domain/selectors'

type AdviceChoice = { key: string; offset: number; until?: number; inconvenient?: boolean }
type History = { current: Snapshot; undo?: Snapshot }
// Only the current snapshot reaches storage. Never roll back a later edit.
function withUndo(history: History, action: Action | Snapshot | 'undo' | 'dismiss'): History {
  if (action === 'dismiss') return { current: history.current }
  if (action === 'undo') return { current: history.undo ?? history.current }
  if ('schemaVersion' in action) return { current: action }
  const { command } = action
  const current = reducer(history.current, action)
  if (command.type === 'visibility' || command.type === 'studyView' || command.type === 'setSound')
    return { current, undo: history.undo && reducer(history.undo, action) }
  if (command.type === 'deleteRecord' || (command.type === 'checkIn' && command.answer === null))
    return { current, undo: history.current }
  return { current }
}

type Value = {
  reachDraft: { current: { id: string; count: number } | null }
  state: Snapshot
  send: (command: Command) => string
  services: Services
  restoredId?: string
  place?: Place
  choosePlace: (place?: Place) => void
  minutes?: number
  chooseMinutes: (minutes?: number) => void
  choice?: AdviceChoice
  setChoice: (value?: AdviceChoice) => void
  undoDelete?: () => void
  dismissUndo: () => void
  clear: () => void
}
const AppContext = createContext<Value | null>(null)
export function useApp() {
  const value = useContext(AppContext)
  if (!value) throw new Error('缺少 AppProvider')
  return value
}
export function useNow() {
  const {
    services: { clock },
  } = useApp()
  const [now, setNow] = useState(() => clock.now())
  useEffect(() => {
    const update = () => setNow(clock.now())
    const timer = setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [clock])
  return now
}

function load(services: Services) {
  try {
    const snapshot = services.store.load() ?? initialState()
    const reach = currentActivity(snapshot)
    if (reach?.kind === 'reach' && reach.status === 'active') {
      closeSpan(reach.runningSpans, snapshot.savedAt)
      reach.status = 'paused'
    }
    // A crashed tab gives no evidence of visibility after the last saved event.
    if (snapshot.sound && (snapshot.sound.preview || snapshot.sound.until <= services.clock.now()))
      delete snapshot.sound
    closeSpan(snapshot.studyViews, snapshot.savedAt)
    closeSpan(snapshot.studyAway, snapshot.savedAt)
    return { snapshot, blocked: false }
  } catch {
    return { snapshot: initialState(), blocked: true }
  }
}
export function AppProvider({ services, children }: { services: Services; children: ReactNode }) {
  // Keep unconfirmed totals across in-app navigation, outside the persisted snapshot.
  const reachDraft = useRef<{ id: string; count: number } | null>(null)
  const [boot, setBoot] = useState(() => load(services))
  const [{ current: state, undo }, dispatch] = useReducer(withUndo, { current: boot.snapshot })
  const [choice, setChoice] = useState<AdviceChoice>()
  const [failed, setFailed] = useState(false)
  const [manual, setManual] = useState<ContextHint | null>(null)
  const [hint, setHint] = useState<ContextHint | null>(null)
  const persisted = useRef(boot.snapshot)
  const send = useCallback(
    (command: Command) => {
      if (
        [
          'startActivity',
          'startStudy',
          'closeDay',
          'checkIn',
          'tryAnother',
          'preferences',
        ].includes(command.type)
      )
        setChoice(undefined)
      if (command.type === 'startActivity' || command.type === 'startStudy')
        setManual((prev) => (prev ? { ...prev, availableSec: undefined } : prev))
      const id = services.newId()
      dispatch({ command, stamp: { now: services.clock.now(), id } })
      return id
    },
    [services],
  )
  const save = useCallback(() => {
    if (boot.blocked || persisted.current === state) return
    try {
      services.store.save(state)
      persisted.current = state
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [state, services, boot.blocked])
  useEffect(save, [save])
  useEffect(() => {
    const controller = new AbortController()
    services.context
      .read(services.clock.now(), controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setHint(value)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [services])
  useEffect(() => {
    const visibility = () => send({ type: 'visibility', hidden: document.hidden })
    if (!document.hidden && boot.snapshot.runtime.lastHiddenAt !== undefined) visibility()
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [boot, send])
  function clear() {
    try {
      reachDraft.current = null
      services.store.clear()
      const snapshot = initialState()
      persisted.current = snapshot
      dispatch(snapshot)
      setBoot({ snapshot, blocked: false })
      setFailed(false)
      setManual(null)
      setChoice(undefined)
      setHint(null)
    } catch {
      setFailed(true)
    }
  }
  function retryRead() {
    if (state !== boot.snapshot && !window.confirm('重新读取会替换本次临时记录，是否继续？')) return
    const next = load(services)
    if (!next.blocked) {
      persisted.current = next.snapshot
      dispatch(next.snapshot)
      setBoot(next)
      setFailed(false)
    }
  }
  const current = resolveHint(manual, hint, services.clock.now())
  const place = current?.place
  const minutes = current?.availableSec ? Math.floor(current.availableSec / 60) : undefined
  function chooseContext(place?: Place, minutes?: number) {
    setChoice(undefined)
    setManual({
      place,
      availableSec: minutes ? minutes * 60 : undefined,
      observedAt: services.clock.now(),
      expiresAt: Number.MAX_SAFE_INTEGER,
      source: 'manual',
      reasons: ['手动选择'],
    })
  }
  return (
    <AppContext.Provider
      value={{
        reachDraft,
        state,
        send,
        services,
        restoredId: boot.snapshot.runtime.activeRef?.id,
        place,
        choosePlace: (v) => chooseContext(v, minutes),
        minutes,
        chooseMinutes: (v) => chooseContext(place, v),
        choice,
        setChoice,
        undoDelete: undo ? () => dispatch('undo') : undefined,
        dismissUndo: () => dispatch('dismiss'),
        clear,
      }}
    >
      <div data-reduced={state.preferences.reducedMotion}>
        {boot.blocked && (
          <div role="alert">
            原记录无法读取，已暂停自动保存以保护原数据。{' '}
            <button onClick={retryRead}>重新读取原记录</button>
          </div>
        )}
        {failed && (
          <div role="alert">
            本机存储操作失败，更改仅本次有效。 <button onClick={save}>重试保存</button>
          </div>
        )}
        {children}
      </div>
    </AppContext.Provider>
  )
}
