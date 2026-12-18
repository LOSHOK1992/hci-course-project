import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Wind, ArrowLeft, Volume2 } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy, prefersQuiet } from '../../domain/selectors'
import { BeforeFeeling } from '../../ui/Feedback'
import { CampusHeader } from '../../ui/Campus'
import { Ongoing } from '../../ui/common'
import { enableChime, playChime } from '../../ui/Session'
import campus from '../../ui/Campus.module.css'
import styles from './Breathing.module.css'

const rhythms = [
  { inhale: 2, exhale: 3 },
  { inhale: 3, exhale: 4 },
  { inhale: 4, exhale: 5 },
]
const cues = ['图形', '文字', '声音'] as const
type Cue = (typeof cues)[number]
type Segment = { start: number; end: number }
type Round = { start: number; trial: boolean; paused?: number; completed: Segment[] }
export function Breathing({ onReturn }: { onReturn?: (completed: boolean) => void } = {}) {
  const { state, services, place, send } = useApp()
  const now = useNow()
  const navigate = useNavigate()
  const [before, setBefore] = useState<string>()
  const origin = useLocation().state
  const study = currentStudy(state)
  const fromStudy = study && origin?.studyId === study.id
  const back = fromStudy ? '/study/' + study.id : origin?.windDown ? '/wind-down' : '/rest'
  const running = state.runtime.activeRef?.kind === 'study'
  const quiet =
    !!onReturn || prefersQuiet(state, place, now) || (state.windDowns[0]?.quietUntil ?? 0) > now
  const reduced =
    state.preferences.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [pace, setPace] = useState(1)
  const [cue, setCue] = useState<Cue>(() => (reduced || onReturn ? '文字' : '图形'))
  const [round, setRound] = useState<Round>()
  const { inhale, exhale } = rhythms[pace]!
  const duration = inhale + exhale
  const time = round ? Math.max(0, Math.floor(((round.paused ?? now) - round.start) / 1000)) : 0
  const target = round?.trial ? 1 : 5
  const prior =
    round?.completed.reduce((n, span) => n + (span.end - span.start) / (duration * 1000), 0) ?? 0
  const cycles = Math.min(target, prior + Math.floor(time / duration))
  const done = !!round && cycles === target
  function completedSpans() {
    if (!round) return []
    if (cycles === prior) return round.completed
    return [
      ...round.completed,
      { start: round.start, end: round.start + (cycles - prior) * duration * 1000 },
    ]
  }
  const paused = !!round?.paused && !done
  const playing = !!round && !done && !paused
  const current = time % duration
  const incoming = current < inhale
  const left = (incoming ? inhale : duration) - current
  const phase = incoming ? '吸气' : '呼气'
  const actualCue = cue === '声音' && quiet ? '文字' : cue
  const sound = actualCue === '声音'
  const clock = services.clock
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    if (!playing) return
    const hide = () => {
      if (document.hidden) setRound((old) => old && { ...old, paused: clock.now() })
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [clock, playing])
  useEffect(() => {
    if (playing && sound) playChime(incoming ? 660 : 440)
  }, [playing, sound, incoming, cycles])
  function start(trial: boolean, completed: Segment[] = []) {
    window.scrollTo(0, 0)
    if (sound) enableChime()
    if (running && study) send({ type: 'pauseStudy', studyId: study.id })
    if (trial) setBefore(undefined)
    setRound({ start: clock.now(), completed, trial })
  }
  const label = !round
    ? '准备好了吗？'
    : done
      ? round.trial
        ? '试练结束'
        : '练习完成'
      : paused
        ? '已暂停'
        : phase
  return (
    <div className={campus.page}>
      <CampusHeader title="呼吸引导" now={now} />
      {currentActivity(state) ? (
        <>
          <p>请先结束正在计时的活动。</p>
          <Ongoing />
        </>
      ) : (
        <>
          <section className={styles.lake} aria-label="呼吸节奏">
            <div className={styles.top}>
              <Wind size={18} />
              南理工 · 紫霞湖畔
            </div>
            <div
              className={styles.halo}
              data-visual={actualCue === '图形'}
              data-phase={playing ? (incoming ? 'in' : 'out') : 'idle'}
              style={{ transitionDuration: playing ? (incoming ? inhale : exhale) + 's' : '0s' }}
            />
            <div className={styles.center}>
              <strong aria-live="polite">{label}</strong>
              {playing && <span role="timer">{left} 秒</span>}
            </div>
            <div className={styles.bottom}>
              {round
                ? round.trial
                  ? '试练 · 1 个周期'
                  : '本轮 ' + Math.min(cycles + 1, target) + ' / ' + target + ' 个周期'
                : '按自然节奏呼吸，随时可以停下'}
            </div>
          </section>
          <section className={styles.controls}>
            {study && done && round?.trial && <BeforeFeeling value={before} onChange={setBefore} />}
            {study && done && !round?.trial && (
              <>
                <p>
                  已完成 5 个周期，共 {duration * 5} 秒。
                  {state.runtime.openBreakId
                    ? '将并入这次学习间歇，不重复计次。'
                    : '确认后计入一次学习间歇。'}
                </p>
                <button
                  onClick={() => {
                    const id = send({
                      type: 'confirmBreathing',
                      studyId: study.id,
                      spans: completedSpans(),
                      place,
                      before,
                    })
                    navigate('/study/' + study.id, {
                      replace: true,
                      state: { feedbackId: 'a-' + id },
                    })
                  }}
                >
                  确认记录并返回学习
                </button>
              </>
            )}
            <div className="row">
              {!round ? (
                <button onClick={() => start(true)}>试一个周期</button>
              ) : done ? (
                <button
                  className={study && !round.trial ? 'secondary' : undefined}
                  onClick={() => {
                    if (!round.trial) setBefore(undefined)
                    start(false)
                  }}
                >
                  {round.trial ? '继续练习 5 个周期' : '再练一轮'}
                </button>
              ) : paused ? (
                <button onClick={() => start(round.trial, completedSpans())}>从新周期继续</button>
              ) : (
                <button onClick={() => setRound({ ...round, paused: clock.now() })}>
                  暂停练习
                </button>
              )}
              {round && !done && (
                <button className="secondary" onClick={() => setRound(undefined)}>
                  停止练习
                </button>
              )}
              {onReturn ? (
                <button className="secondary" onClick={() => onReturn(done && !round?.trial)}>
                  {done && !round?.trial ? '完成并返回' : '退出引导'}
                </button>
              ) : (
                !(study && done && !round?.trial) && (
                  <Link to={back}>{done && !round?.trial ? '完成并返回' : '退出引导'}</Link>
                )
              )}
            </div>
            {study && !round && (
              <p>
                {running && '开始试练会暂停学习。'}正式完成 5
                个周期后可确认记录为学习间歇，试练或中途退出不计入。
              </p>
            )}
            {study && !running && (
              <Link to={'/study/' + study.id}>
                {done && !round?.trial && '不记录，'}返回学习任务 · {study.title}
              </Link>
            )}
            {done && round?.trial && <p>这个节奏舒服吗？可以继续，也可以换个节奏再试。</p>}
            <b>呼吸节奏</b>
            <div className={styles.tabs} role="group" aria-label="呼吸节奏选择">
              {rhythms.map((r, i) => (
                <button
                  key={i}
                  aria-pressed={i === pace}
                  onClick={() => {
                    if (i !== pace) {
                      setRound(undefined)
                      setPace(i)
                    }
                  }}
                >
                  吸 {r.inhale} 秒<br />呼 {r.exhale} 秒
                </button>
              ))}
            </div>
            <small>更换节奏会结束当前轮次，请先试一个新周期。</small>
            <b>提示方式</b>
            <div className={styles.tabs} role="group" aria-label="提示方式">
              {cues.map((v) => (
                <button
                  key={v}
                  disabled={v === '声音' && quiet}
                  aria-pressed={v === actualCue}
                  onClick={() => {
                    if (v === '声音') enableChime()
                    setCue(v)
                  }}
                >
                  {v === '声音' && <Volume2 size={16} />}
                  {v}
                </button>
              ))}
            </div>
            <p>
              {quiet
                ? '当前为静音场景，仅提供图形和文字。'
                : sound
                  ? '吸气高音，呼气低音。若浏览器未播放声音，请跟随文字。'
                  : actualCue === '图形'
                    ? '圆环扩大时吸气，缩小时呼气。'
                    : '按文字提示自然呼吸，不需要跟上每一秒。'}
            </p>
          </section>
        </>
      )}
      {onReturn ? (
        <button className="secondary" onClick={() => onReturn(done && !round?.trial)}>
          <ArrowLeft size={16} />
          返回放松流程
        </button>
      ) : (
        <Link to={back}>
          <ArrowLeft size={16} />{' '}
          {fromStudy ? '返回学习' : back === '/rest' ? '返回休息' : '返回睡前收尾'}
        </Link>
      )}
    </div>
  )
}
