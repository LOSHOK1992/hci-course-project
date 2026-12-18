import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AudioLines,
  CloudRain,
  Wind,
  Volume2,
  VolumeX,
  Play,
  X,
  Square,
  ChevronRight,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { scenes, type SoundPlan } from '../../domain/model'
import { campusTime, dayKey, timeOf, timerText } from '../../domain/time'
import { dayMs } from '../../domain/selectors/progress'
import styles from './Sound.module.css'

type Status = 'idle' | 'starting' | 'playing' | 'blocked'
type Controls = {
  plan?: SoundPlan
  status: Status
  open: () => void
  start: (plan: SoundPlan) => void
  stop: () => void
  pause: () => void
  tune: (change: Partial<Pick<SoundPlan, 'volume' | 'muted' | 'fade'>>) => void
}
const SoundContext = createContext<Controls | null>(null)
export function useSound() {
  const controls = useContext(SoundContext)
  if (!controls) throw Error('缺少音景播放器')
  return controls
}
export function SoundProvider({ children }: { children: ReactNode }) {
  const {
    state,
    send,
    services: { clock, sound },
  } = useApp()
  const plan = state.sound
  const [audio] = useState(() => sound())
  const [status, setStatus] = useState<Status>('idle')
  const [open, setOpen] = useState(false)
  const pause = useCallback(() => {
    audio.stop()
    setStatus('idle')
  }, [audio])
  const stop = useCallback(() => {
    pause()
    send({ type: 'setSound' })
  }, [pause, send])
  function start(next: SoundPlan) {
    if (next.until <= clock.now()) {
      stop()
      return
    }
    send({ type: 'setSound', plan: next })
    setStatus('starting')
    void audio.play(
      next,
      () => clock.now(),
      (result) => {
        if (result === 'ended') stop()
        else setStatus(result)
      },
    )
  }
  function tune(change: Parameters<Controls['tune']>[0]) {
    if (!plan) return
    if (plan.until <= clock.now()) {
      stop()
      return
    }
    const next = { ...plan, ...change }
    audio.tune(next, clock.now())
    send({ type: 'setSound', plan: next })
  }
  useEffect(() => () => audio.dispose(), [audio])
  useEffect(() => {
    if (!plan) {
      pause()
      return
    }
    const check = () => {
      if (clock.now() >= plan.until) stop()
      else audio.tune(plan, clock.now())
    }
    const expire = window.setTimeout(stop, Math.max(0, plan.until - clock.now()))
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    window.addEventListener('pagehide', pause)
    return () => {
      window.clearTimeout(expire)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('pagehide', pause)
    }
  }, [plan, audio, clock, pause, stop])
  return (
    <SoundContext.Provider
      value={{ plan, status, start, stop, pause, tune, open: () => setOpen(true) }}
    >
      {children}
      {open && (
        <SoundPanel
          close={() => {
            if (plan?.preview) stop()
            setOpen(false)
          }}
        />
      )}
    </SoundContext.Provider>
  )
}

const icons = { 雨声: CloudRain, 风声: Wind, 白噪音: AudioLines }
function summary(plan: SoundPlan, status: Status, now: number) {
  const remaining = timerText(Math.ceil((plan.until - now) / 1000))
  const label =
    status === 'blocked'
      ? '播放受阻'
      : status === 'idle'
        ? '已暂停'
        : status === 'starting'
          ? '启动中'
          : plan.muted || !plan.volume
            ? '已静音'
            : plan.preview
              ? '试听'
              : '播放中'
  return label + ' · ' + remaining
}
export function SoundEntry() {
  const { open } = useSound()
  return (
    <button className={styles.entry} onClick={open}>
      <AudioLines size={21} />
      <span>
        自然环境音与白噪音<small>雨声、风声 · 定时淡出</small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
export function MiniPlayer() {
  const { status, plan, start, tune, stop, open } = useSound()
  const {
    services: { clock },
  } = useApp()
  const now = Math.max(useNow(), clock.now())
  if (!plan || plan.preview || plan.until <= now) return null
  const Icon = icons[plan.scene]
  const retry = status === 'idle' || status === 'blocked'
  return (
    <section aria-label="迷你播放器" className={styles.mini}>
      <button className={styles.info} onClick={open} aria-label={'调整音景 · ' + plan.scene}>
        <Icon size={21} />
        <span>
          {plan.scene}
          <small>{summary(plan, status, now)}</small>
        </span>
      </button>
      {retry ? (
        <button onClick={() => start(plan)} aria-label="手动播放">
          <Play size={18} />
        </button>
      ) : (
        <button
          aria-label={plan.muted ? '取消静音' : '音景静音'}
          onClick={() => tune({ muted: !plan.muted })}
        >
          {plan.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
      )}
      <button aria-label="停止音景" onClick={stop}>
        <Square size={16} />
      </button>
    </section>
  )
}

function SoundPanel({ close }: { close: () => void }) {
  const {
    services: { clock },
  } = useApp()
  const { plan, status, start, stop, tune } = useSound()
  const now = Math.max(useNow(), clock.now())
  const dialog = useRef<HTMLDialogElement>(null)
  const [scene, setScene] = useState<SoundPlan['scene']>(plan?.scene ?? '雨声')
  const [volume, setVolume] = useState(plan?.volume ?? 25)
  const [fade, setFade] = useState<SoundPlan['fade']>(plan?.fade ?? 10)
  const [minutes, setMinutes] = useState(plan && !plan.preview ? -1 : 15)
  const [custom, setCustom] = useState(timeOf(now + 30 * 60000))
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  function deadline(at: number) {
    if (minutes === -1) return plan?.until ?? 0
    if (minutes > 0) return at + minutes * 60000
    const time = campusTime(dayKey(at) + 'T' + custom)
    return time <= at ? time + dayMs : time
  }
  const until = deadline(now)
  const valid = Number.isFinite(until) && until > now
  const playing = plan && !plan.preview && status === 'playing'
  function play() {
    const until = deadline(clock.now())
    if (!Number.isFinite(until) || until <= clock.now()) return
    start({ scene, volume, fade, until, preview: false, muted: false })
    setMinutes(-1)
  }
  return (
    <dialog
      ref={dialog}
      className={styles.panel}
      aria-label="音景设置"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className={styles.line}>
        <h2>紫霞湖畔 · 音景</h2>
        <button aria-label="收起播放器" onClick={close}>
          <X size={19} />
        </button>
      </div>
      <p>点卡片试听 8 秒，会替换当前音景。仅在你操作后播放。</p>
      <div className={styles.scenes}>
        {scenes.map((name) => {
          const Icon = icons[name]
          return (
            <button
              key={name}
              aria-label={'试听' + name}
              aria-pressed={name === scene}
              onClick={() => {
                setScene(name)
                if (minutes === -1) setMinutes(15)
                start({
                  scene: name,
                  volume,
                  fade,
                  until: clock.now() + 8000,
                  preview: true,
                  muted: false,
                })
              }}
            >
              <Icon size={30} />
              {name}
            </button>
          )
        })}
      </div>
      <div className={styles.line}>
        <label className={styles.volume}>
          音量 {volume}%
          <input
            aria-label="音景音量"
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => {
              const volume = Number(e.target.value)
              setVolume(volume)
              tune({ volume })
            }}
          />
        </label>
        {plan && (
          <button
            aria-label={plan.muted ? '取消音景静音' : '音景静音'}
            onClick={() => tune({ muted: !plan.muted })}
          >
            {plan.muted ? <VolumeX /> : <Volume2 />}
          </button>
        )}
      </div>
      <div className={styles.settings}>
        <label>
          停止时间
          <select
            aria-label="停止时间"
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          >
            {minutes === -1 && <option value="-1">原定时间</option>}
            {[1, 5, 15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} 分钟后
              </option>
            ))}
            <option value="0">指定时间</option>
          </select>
        </label>
        <label>
          结束方式
          <select
            aria-label="结束方式"
            value={fade}
            onChange={(e) => {
              const fade = Number(e.target.value) as SoundPlan['fade']
              setFade(fade)
              tune({ fade })
            }}
          >
            <option value="0">直接停止</option>
            <option value="10">淡出 10 秒</option>
            <option value="30">淡出 30 秒</option>
          </select>
        </label>
      </div>
      {minutes === 0 && (
        <label>
          指定停止时刻
          <input type="time" value={custom} onChange={(e) => setCustom(e.target.value)} />
        </label>
      )}
      <p>
        {valid
          ? (dayKey(now) === dayKey(until) ? '今天 ' : '明天 ') + timeOf(until) + ' 停止'
          : '请选择新的停止时间'}{' '}
        · 锁屏或转到后台可能中断播放。
      </p>
      {plan && (
        <div className={styles.status} role="status">
          {plan.scene} · {summary(plan, status, now)}
        </div>
      )}
      {status === 'blocked' && <p role="alert">浏览器未能播放，请手动重试，或继续无声放松。</p>}
      <div className={styles.buttons}>
        <button disabled={!valid} onClick={play}>
          <Play size={16} />
          {status === 'blocked' || (plan && status === 'idle')
            ? '手动播放'
            : playing
              ? '应用并播放'
              : '播放'}
        </button>
        {plan && (
          <button
            onClick={() => {
              stop()
              if (minutes === -1) setMinutes(15)
            }}
          >
            停止
          </button>
        )}
        <button onClick={close}>收起</button>
      </div>
    </dialog>
  )
}
