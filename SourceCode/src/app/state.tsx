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
import { resolveHint } from '../domain/selectors'

type Value = {
  state: Snapshot
  send: (command: Command) => string
  services: Services
  place?: Place
  choosePlace: (place?: Place) => void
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
    return { snapshot: services.store.load() ?? initialState(), blocked: false }
  } catch {
    return { snapshot: initialState(), blocked: true }
  }
}
export function AppProvider({ services, children }: { services: Services; children: ReactNode }) {
  const [boot, setBoot] = useState(() => load(services))
  const [state, dispatch] = useReducer(
    (s: Snapshot, a: Action | Snapshot) => ('schemaVersion' in a ? a : reducer(s, a)),
    boot.snapshot,
  )
  const [failed, setFailed] = useState(false)
  const [manual, setManual] = useState<ContextHint | null>(null)
  const [hint, setHint] = useState<ContextHint | null>(null)
  const persisted = useRef(boot.snapshot)
  const send = useCallback(
    (command: Command) => {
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
      services.store.clear()
      const snapshot = initialState()
      persisted.current = snapshot
      dispatch(snapshot)
      setBoot({ snapshot, blocked: false })
      setFailed(false)
      setManual(null)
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
  function choosePlace(place?: Place) {
    setManual({
      place,
      observedAt: services.clock.now(),
      expiresAt: Number.MAX_SAFE_INTEGER,
      source: 'manual',
      reasons: ['手动选择'],
    })
  }
  const place = resolveHint(manual, hint, services.clock.now())?.place
  return (
    <AppContext.Provider value={{ state, send, services, place, choosePlace, clear }}>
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
