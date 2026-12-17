import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Pause, Play, RotateCcw, SkipForward, Square } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { currentActivity, currentStudy } from '../../domain/selectors'
import { elapsedMs, timerText } from '../../domain/time'
import { CampusHeader } from '../../ui/Campus'
import { Ongoing } from '../../ui/common'
import { BeforeFeeling } from '../../ui/Feedback'
import campus from '../../ui/Campus.module.css'
import study from './Study.module.css'
import styles from './Stretch.module.css'

const steps = [
  { name: '放松双肩', tip: '双臂自然放松，让肩膀轻轻落下。' },
  { name: '向后展肩', tip: '双手放松，双肩小幅向后展开，再放松。' },
  { name: '向两侧看', tip: '保持肩膀放松，缓慢看看左边，再看看右边，回到中间。' },
]
type Slice = { start: number; end: number }
type Round = {
  index: number
  started: number | null
  done: Slice[]
  current: Slice[]
  slow: boolean
}
const initial: Round = { index: 0, started: null, done: [], current: [], slow: false }
const stepMs = (r: Round) => (r.slow ? 15000 : 10000)
const spent = (r: Round, time: number) =>
  elapsedMs(r.current, time) + (r.started === null ? 0 : Math.max(0, time - r.started))
// Advance on timestamps instead of counting renders. Pauses split the current step into slices.
function advance(r: Round, time: number) {
  while (r.started !== null && r.index < steps.length && spent(r, time) >= stepMs(r)) {
    const end = r.started + stepMs(r) - elapsedMs(r.current, time)
    r = {
      ...r,
      index: r.index + 1,
      done: [...r.done, ...r.current, { start: r.started, end }],
      current: [],
      started: r.index + 1 === steps.length ? null : end,
    }
  }
  return r
}
function pause(r: Round, time: number) {
  const next = advance(r, time)
  if (next.started === null) return next
  return {
    ...next,
    started: null,
    current:
      time > next.started ? [...next.current, { start: next.started, end: time }] : next.current,
  }
}

function Pose({ index, seated }: { index: number; seated: boolean }) {
  return (
    <svg
      className={styles.illustration}
      viewBox="0 0 320 205"
      role="img"
      aria-label={(seated ? '坐姿' : '站姿') + steps[index]!.name + '示范'}
    >
      <defs>
        <marker id="guide-tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
          <path d="M0 0L4 2L0 4" fill="#ad591d" />
        </marker>
      </defs>
      <circle cx="160" cy="102" r="91" fill="#fcfbec" />
      <circle cx="74" cy="47" r="20" fill="#ffde98" />
      <g fill="#b5dfc9">
        <path d="M47 171V94Q14 131 47 171M47 167Q66 108 85 122Q90 149 47 167" />
        <path d="M277 174Q240 152 247 127Q280 142 277 174M277 173Q263 113 290 103Q307 146 277 173" />
      </g>
      <ellipse cx="160" cy="191" rx="105" ry="7" fill="#c9e4d6" />
      {seated && (
        <g stroke="#a67954" strokeWidth="7" strokeLinecap="round">
          <path d="M121 147h78M128 148v38M192 148v38" />
          <rect x="121" y="82" width="78" height="55" rx="12" fill="#dcaf7d" />
        </g>
      )}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d={
            seated
              ? 'M149 135L138 147L137 184M171 135L182 147L183 184'
              : 'M149 121L144 183M171 121L176 183'
          }
          stroke="#335067"
          strokeWidth="18"
        />
        <path
          d={seated ? 'M137 185h-10M183 185h10' : 'M144 185h-10M176 185h10'}
          stroke="#1c3d45"
          strokeWidth="10"
        />
        <path
          d={
            index === 1
              ? 'M135 89L108 103L102 128M185 89L212 103L218 128'
              : 'M136 91L125 115L124 142M184 91L195 115L196 142'
          }
          stroke="#efbb93"
          strokeWidth="12"
        />
        <path
          d={
            index === 1
              ? 'M150 81L123 88L112 99M170 81L197 88L208 99'
              : 'M150 81L134 91L128 104M170 81L186 91L192 104'
          }
          stroke="#19846d"
          strokeWidth="19"
        />
      </g>
      <path d="M135 88Q160 63 185 88L188 135Q160 144 132 135Z" fill="#27997c" />
      <path d="M151 65v14q9 13 18 0V65" fill="#e9ad87" />
      <g transform={index === 2 ? 'translate(-4 0)' : ''}>
        <circle cx="160" cy="49" r="27" fill="#254241" />
        <circle cx="160" cy="54" r="22" fill="#ffd4ae" />
        <path d="M136 49Q139 19 165 28Q189 32 183 52L167 39Q158 49 136 49" fill="#254241" />
        <g transform={index === 2 ? 'translate(-8 0)' : ''} fill="#203e40">
          <circle cx="152" cy="55" r="2" />
          <circle cx="168" cy="55" r="2" />
          <path d="M156 63q4 4 8 0" stroke="#984d3e" strokeWidth="2" fill="none" />
        </g>
      </g>
      <g
        stroke="#ad591d"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
        markerEnd="url(#guide-tip)"
      >
        {index === 0 ? (
          <>
            <path d="M105 69q-10 15-9 32" />
            <path d="M215 69q10 15 9 32" />
          </>
        ) : index === 1 ? (
          <>
            <path d="M126 71L93 78" />
            <path d="M194 71L227 78" />
          </>
        ) : (
          <>
            <path d="M127 54Q112 51 99 38" />
            <path d="M193 54Q208 51 221 38" />
          </>
        )}
      </g>
    </svg>
  )
}
export function Stretch() {
  const { state, send, services, place } = useApp()
  const now = useNow()
  const navigate = useNavigate()
  const session = currentStudy(state)
  const [seated, setSeated] = useState(true)
  const [preview, setPreview] = useState(0)
  const [before, setBefore] = useState<string>()
  const [round, setRound] = useState<Round>()
  const clock = services.clock
  const live = round && advance(round, now)
  const done = !!live && live.index === steps.length
  const index = live && !done ? live.index : preview
  const running = !!live && live.started !== null
  const posture = seated ? '坐姿' : '站姿'
  const back = session ? '/study/' + session.id : '/study'
  const seconds = live ? elapsedMs(live.done, now) / 1000 : 0
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        const at = clock.now()
        setRound((r) => r && pause(r, at))
      }
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [clock])
  function start() {
    if (session && state.runtime.activeRef?.kind === 'study')
      send({ type: 'pauseStudy', studyId: session.id })
    setRound({ ...initial, started: clock.now() })
  }
  function finish() {
    if (!live) return
    const next = advance(live, clock.now())
    setRound({ ...next, index: steps.length, started: null, current: [] })
  }
  function save() {
    if (!live || !done || !seconds) return
    const id = send({
      type: 'confirmStretch',
      studyId: session?.id,
      posture,
      place,
      before,
      spans: live.done,
    })
    navigate(session ? back : '/today', { replace: true, state: { feedbackId: 'a-' + id } })
  }
  return (
    <div className={campus.page}>
      <CampusHeader title="肩颈放松" now={now} />
      {currentActivity(state) ? (
        <Ongoing />
      ) : (
        <>
          {!live && (
            <Link to={back}>
              <ArrowLeft size={16} /> 返回学习
            </Link>
          )}
          <section className={study.surface} aria-label="肩颈放松练习">
            {done ? (
              <div className={styles.finish}>
                <Check size={36} />
                <h2>本次跟做结束</h2>
                <strong>{timerText(seconds)}</strong>
                <p>{posture} · 仅统计完整跟做的步骤，跳过、暂停和中途停止的步骤不计入。</p>
                {session && seconds > 0 && (
                  <p>
                    {state.runtime.openBreakId
                      ? '与本次间歇合并，不重复计次。'
                      : '保存后计为一次学习间歇。'}
                  </p>
                )}
                {seconds > 0 && <button onClick={save}>保存已完成部分</button>}
                <Link to={back} replace className="button secondary">
                  {seconds ? '放弃记录' : '返回学习'}
                </Link>
              </div>
            ) : (
              <>
                {!live && (
                  <div className={styles.tabs} role="group" aria-label="跟做姿势">
                    {[true, false].map((v) => (
                      <button
                        key={String(v)}
                        aria-pressed={seated === v}
                        onClick={() => setSeated(v)}
                      >
                        {v ? '坐着' : '站着'}
                      </button>
                    ))}
                  </div>
                )}
                <div className={styles.stage}>
                  <Pose seated={seated} index={index} />
                  <div className={styles.copy}>
                    <small>
                      南理工 · 图书馆窗边 {posture} / {live ? '跟做' : '示范'}
                    </small>
                    <h2 aria-live="polite">
                      {index + 1} / 3 {steps[index]!.name}
                    </h2>
                    <p>
                      {seated ? '坐稳，双脚落地。' : '双脚自然分开站稳。'}
                      {steps[index]!.tip}
                    </p>
                    {live && (
                      <strong role="timer">
                        {Math.ceil((stepMs(live) - spent(live, now)) / 1000)} 秒
                        {!running && ' · 已暂停'}
                      </strong>
                    )}
                    <small>
                      {index < steps.length - 1
                        ? '下一步 · ' + steps[index + 1]!.name
                        : '最后一步 · 完成后核对时长'}
                    </small>
                  </div>
                </div>
                {live ? (
                  <div className={styles.actions}>
                    <button
                      onClick={() =>
                        setRound(
                          running ? pause(live, clock.now()) : { ...live, started: clock.now() },
                        )
                      }
                    >
                      {running ? <Pause size={17} /> : <Play size={17} />}
                      {running ? '暂停跟做' : '继续跟做'}
                    </button>
                    <button className={styles.stop} onClick={finish}>
                      <Square size={15} />
                      立即停止
                    </button>
                    <button
                      className="secondary"
                      onClick={() => setRound({ ...live, current: [], started: null })}
                    >
                      <RotateCcw size={16} />
                      重看本步
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        setRound({
                          ...live,
                          index: index + 1,
                          current: [],
                          started: running && index + 1 < steps.length ? clock.now() : null,
                        })
                      }
                    >
                      <SkipForward size={16} />
                      跳过本步
                    </button>
                    <button
                      className="secondary"
                      disabled={live.slow}
                      onClick={() => setRound({ ...live, slow: true })}
                    >
                      {live.slow ? '已放慢 · 每步 15 秒' : '放慢节奏'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className={styles.tabs} role="group" aria-label="分步示范">
                      {steps.map((item, i) => (
                        <button
                          key={item.name}
                          aria-pressed={i === index}
                          onClick={() => setPreview(i)}
                        >
                          {item.name}
                        </button>
                      ))}
                    </div>
                    <BeforeFeeling value={before} onChange={setBefore} />
                    <button onClick={start}>
                      <Play size={16} />
                      开始跟做
                    </button>
                  </>
                )}
                <p>
                  按舒适幅度跟做，有不适就停止。
                  {!live
                    ? '每步 10 秒，从第一步开始，预览不计时。' +
                      (session ? '开始后学习保持暂停。' : '')
                    : '切到后台自动暂停。离开前请先停止并保存，刷新会结束本次练习。'}
                </p>
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}
