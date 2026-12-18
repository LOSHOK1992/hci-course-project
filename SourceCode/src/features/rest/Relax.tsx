import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, AudioLines, ChevronRight, MoonStar, Pause, Play, Wind, X } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { routines, scenes, type Relaxation, type SoundPlan } from '../../domain/model'
import { currentActivity, currentStudy } from '../../domain/selectors'
import { timeOf, timerText } from '../../domain/time'
import { RestScene } from '../../ui/RestScene'
import { Breathing } from './Breathing'
import { useSound } from './SoundPlayer'
import styles from './Relax.module.css'

const modes = ['静态文字', '暗色画面', '仅声音'] as const
type Mode = (typeof modes)[number]
const icons = [MoonStar, Wind, AudioLines]
const steps = {
  简短引导: [
    ['安顿下来', '找一个舒服的姿势，把手机放在容易够到的位置。'],
    ['松开肩膀', '放松双手，让肩膀自然落下，按自己的节奏呼吸。'],
    ['把今天放下', '还有没做完的事也没关系，留到明天再想。'],
  ],
  呼吸练习: [
    ['留一点空间', '先安静一会儿。下一步可以按自己的节奏试练呼吸。'],
    ['跟着呼吸', '先试一个周期，再完成五个周期，也可以跳过。'],
    ['回到自然节奏', '不用再跟随提示，慢慢把注意力放回周围。'],
  ],
  环境音: [
    ['听听周围', '可以选择一个音景，也可以静静听身边的声音。'],
    ['停留一会儿', '让声音留在背景里，不需要一直盯着屏幕。'],
    ['准备休息', '放下手机。音景会在你设定的时间停止。'],
  ],
} as const
type Step = { index: number; until: number; paused?: number }

function stepLength(routine: Relaxation['routine'], minutes: number, index: number) {
  if (routine === '呼吸练习') return index === 1 ? 0 : (minutes * 60 - 50) * 500
  return minutes * 1000 * (index === 1 ? 30 : 15)
}

export default function Relax() {
  const {
    state,
    send,
    services: { clock },
  } = useApp()
  const now = useNow()
  const navigate = useNavigate()
  const sound = useSound()
  const [routine, setRoutine] = useState<Relaxation['routine']>('简短引导')
  const [mode, setMode] = useState<Mode>('静态文字')
  const [scene, setScene] = useState<SoundPlan['scene']>(sound.plan?.scene ?? '雨声')
  const [minutes, setMinutes] = useState(1)
  const [step, setStep] = useState<Step>()
  const [breathing, setBreathing] = useState(false)
  const [leaving, setLeaving] = useState<'exit' | 'done'>()
  const resumeSound = useRef<number | undefined>(undefined)
  const wind = state.windDowns[0]
  const current = steps[routine]
  const index = step?.index ?? 0
  const [title, tip] = current[index]!
  const isBreath = routine === '呼吸练习' && index === 1
  const paused = step?.paused !== undefined
  const started = !!step
  const left = step ? Math.max(0, Math.ceil((step.paused ?? step.until - clock.now()) / 1000)) : 0
  const hasSound = !!sound.plan && !sound.plan.preview && sound.plan.until > now
  const audioOnly =
    mode === '仅声音' &&
    hasSound &&
    sound.status === 'playing' &&
    !sound.plan?.muted &&
    !!sound.plan?.volume
  const dim = mode === '暗色画面' || mode === '仅声音'
  const startScene =
    (mode === '仅声音' || routine === '环境音') &&
    (!hasSound || sound.status !== 'playing' || sound.plan?.muted || !sound.plan?.volume)
  function go(i: number) {
    if (i === 3) {
      finish(true)
      return
    }
    const duration = stepLength(routine, minutes, i)
    setStep({
      index: i,
      until: clock.now() + duration,
      paused: paused && duration > 0 ? duration : undefined,
    })
  }
  function start() {
    if (startScene) {
      sound.start({
        scene,
        until: clock.now() + minutes * 60000,
        volume: sound.plan?.volume || 25,
        muted: false,
        fade: 10,
        preview: false,
      })
    }
    go(0)
  }
  function pause() {
    if (!step || paused) return
    setStep({ ...step, paused: Math.max(0, step.until - clock.now()) })
    if (sound.plan && sound.status === 'playing') {
      resumeSound.current = sound.plan.until
      sound.pause()
    }
  }
  function resume() {
    if (!step || step.paused === undefined) return
    setStep({ index, until: clock.now() + step.paused })
    if (
      sound.plan &&
      sound.status === 'idle' &&
      sound.plan.until === resumeSound.current &&
      sound.plan.until > clock.now()
    )
      sound.start(sound.plan)
    resumeSound.current = undefined
  }
  const recorded = useRef(false)
  const back = useCallback(
    (done: boolean) => {
      if (done && !recorded.current) {
        recorded.current = true
        send({ type: 'finishRelax', routine })
      }
      navigate('/wind-down', { replace: true, state: { relaxed: done } })
    },
    [send, routine, navigate],
  )
  function finish(done: boolean) {
    if (hasSound) {
      if (step && !paused) setStep({ ...step, paused: Math.max(0, step.until - clock.now()) })
      setLeaving(done ? 'done' : 'exit')
    } else back(done)
  }
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [breathing, index, leaving, started])
  useEffect(() => {
    if (leaving === 'done' && !hasSound && !recorded.current) back(true)
  }, [leaving, hasSound, back])
  useEffect(() => {
    if (!step || paused || isBreath || leaving || breathing) return
    const hide = () => {
      if (document.hidden) setStep({ ...step, paused: Math.max(0, step.until - clock.now()) })
    }
    document.addEventListener('visibilitychange', hide)
    const id = window.setTimeout(
      () => {
        if (document.hidden) {
          hide()
          return
        }
        if (index < 2) {
          const next = index + 1
          const duration = stepLength(routine, minutes, next)
          setStep({ index: next, until: clock.now() + duration })
        } else setLeaving('done')
      },
      Math.max(0, step.until - clock.now()),
    )
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.clearTimeout(id)
    }
  }, [step, paused, index, clock, routine, minutes, isBreath, leaving, breathing])
  if (!wind || currentStudy(state) || currentActivity(state))
    return <Navigate replace to="/wind-down" />
  if (breathing)
    return (
      <Breathing
        onReturn={(completed) => {
          setBreathing(false)
          if (completed) go(2)
        }}
      />
    )
  if (leaving) {
    const done = leaving === 'done'
    return (
      <RestScene now={now} title="安静放松" heading={done ? '今晚辛苦了' : '先到这里'}>
        <section className={styles.card}>
          {hasSound && sound.plan ? (
            <>
              <h2>要保留当前音景吗？</h2>
              <p>
                {sound.plan.scene} · 原定 {timeOf(sound.plan.until)} 停止。放松结束不会写入睡眠。
              </p>
              <button
                onClick={() => {
                  if (sound.plan && sound.status !== 'playing') sound.start(sound.plan)
                  back(done)
                }}
              >
                保留音景并返回
              </button>
              <button className="secondary" onClick={sound.open}>
                调整停止时间
              </button>
              <button
                className="secondary"
                onClick={() => {
                  sound.stop()
                  back(done)
                }}
              >
                停止音景并返回
              </button>
            </>
          ) : (
            <>
              <p>醒来后再记录实际睡眠。{done && '放松感受也可以明天再填。'}</p>
              <button onClick={() => back(done)}>返回安静页</button>
            </>
          )}
          {!done && (
            <button className="secondary" onClick={() => setLeaving(undefined)}>
              取消退出
            </button>
          )}
        </section>
      </RestScene>
    )
  }
  if (!step)
    return (
      <RestScene title="安静放松" heading="慢慢放下今天" now={now}>
        <section className={styles.card} aria-label="放松预览">
          <h2>留几分钟给自己</h2>
          <div className={styles.tabs} role="group" aria-label="可用时长">
            {[1, 3, 5].map((value) => (
              <button
                key={value}
                aria-pressed={minutes === value}
                onClick={() => setMinutes(value)}
              >
                {value} 分钟
              </button>
            ))}
          </div>
          <div className={styles.tabs} role="group" aria-label="放松方式">
            {routines.map((r, i) => {
              const Icon = icons[i]!
              return (
                <button
                  key={r}
                  aria-pressed={routine === r}
                  onClick={() => {
                    setRoutine(r)
                    if (r === '呼吸练习' && mode === '仅声音') setMode('静态文字')
                  }}
                >
                  <Icon size={22} />
                  {r}
                </button>
              )
            })}
          </div>
          <div className={styles.preview}>
            {current.map(([label], i) => (
              <div key={label}>
                <b>{i + 1}</b>
                {label}
                <span>
                  {routine === '呼吸练习' && i === 1
                    ? '试练 + 5 个周期'
                    : stepLength(routine, minutes, i) / 1000 + ' 秒'}
                </span>
              </div>
            ))}
          </div>
          <div className={styles.tabs} role="group" aria-label="呈现方式">
            {modes.map((m) => (
              <button
                key={m}
                disabled={m === '仅声音' && routine === '呼吸练习'}
                aria-pressed={m === mode}
                onClick={() => setMode(m)}
              >
                {m}
              </button>
            ))}
          </div>
          {routine === '呼吸练习' && <p>夜间呼吸使用无声提示，实际用时随节奏变化。</p>}
          {mode === '仅声音' && <p>仅听环境音，无旁白。未能播放时会显示文字。</p>}
          {startScene && (
            <div className={styles.tabs} role="group" aria-label="引导音景">
              {scenes.map((s) => (
                <button key={s} aria-pressed={scene === s} onClick={() => setScene(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <button className="secondary" onClick={sound.open}>
            <AudioLines size={18} />
            {hasSound ? '调整音景' : '试听或开启音景'}
          </button>
          <button onClick={start}>
            <Play size={17} />
            {startScene ? '开始并播放' + scene : '开始放松'}
          </button>
          <button className="secondary" onClick={() => finish(false)}>
            返回安静页
          </button>
        </section>
      </RestScene>
    )
  return (
    <section className={styles.stage} data-dark={dim} aria-label="睡前放松引导">
      <div className={styles.line}>
        <span>紫霞湖畔 · {index + 1} / 3</span>
        <button onClick={() => finish(false)}>
          <X size={17} />
          退出放松
        </button>
      </div>
      <div className={styles.focus}>
        <MoonStar size={42} />
        <h1 aria-live="polite">{audioOnly ? sound.plan?.scene : title}</h1>
        {!audioOnly && <p>{tip}</p>}
        {!isBreath && <strong role="timer">{timerText(left)}</strong>}
        {sound.status === 'blocked' && (
          <>
            <p role="alert">播放受阻，可以继续无声放松。</p>
            <button onClick={sound.stop}>改为无声</button>
          </>
        )}
        {isBreath ? (
          <button className={styles.main} onClick={() => setBreathing(true)}>
            <Wind size={22} />
            进入呼吸练习
          </button>
        ) : (
          <button className={styles.main} onClick={paused ? resume : pause}>
            {paused ? <Play /> : <Pause />}
            {paused ? '继续放松' : '暂停引导'}
          </button>
        )}
      </div>
      <div className={styles.controls}>
        <button disabled={index === 0} onClick={() => go(index - 1)}>
          <ArrowLeft size={16} />
          上一步
        </button>
        <button onClick={sound.open}>音景</button>
        <button onClick={() => go(index + 1)}>
          {index === 2 ? '完成放松' : isBreath ? '跳过' : '下一步'}
          <ChevronRight size={16} />
        </button>
      </div>
      {paused && <p>引导已暂停，音景的停止时刻保持不变。</p>}
    </section>
  )
}
