import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { Side } from '../../domain/reach'
import styles from './Training.module.css'
import cards from './Explore.module.css'

const steps = ['双手入框', '抬手触达', '回到起始位']

// Mirror the selected arm on the same side as the camera preview.
function Example({ side, raised }: { side: Side; raised: boolean }) {
  return (
    <svg viewBox="0 0 200 148" aria-hidden="true" className={styles.scene}>
      <rect width="200" height="148" rx="16" fill="#e4f5ea" />
      <circle cx="155" cy="29" r="16" fill="#ffe7a9" />
      <path
        fill="#c5e8d5"
        d="M0 105 Q32 69 90 101 T200 91 V132 Q200 148 184 148 H16 Q0 148 0 132Z"
      />
      {[20, 169, 183].map((x, i) => (
        <g key={x} transform={'translate(' + x + ' ' + (i === 1 ? 13 : 0) + ')'}>
          <path d="M0 84V120" stroke="#74a78f" strokeWidth="4" />
          <path d="M0 45Q-23 104 0 102Q23 104 0 45" fill={i === 2 ? '#78b59c' : '#99ceb1'} />
        </g>
      ))}
      <ellipse cx="100" cy="139" rx="46" ry="5" fill="#96c6ae" />
      <path
        stroke="#214a49"
        strokeWidth="14"
        strokeLinecap="round"
        d="M91 104L87 132M109 104L113 132"
      />
      <path stroke="#fff" strokeWidth="8" strokeLinecap="round" d="M87 135H80M113 135H120" />
      <path d="M80 76 Q100 64 120 76 L124 108 Q100 115 76 108Z" fill="#197c64" />
      <path d="M91 76 Q100 88 109 76" stroke="#f4edcc" strokeWidth="4" fill="none" />
      <path d="M95 96 Q95 86 107 87 Q107 98 95 96" fill="#ddf99d" />
      <g transform={side === 'left' ? 'translate(200 0) scale(-1 1)' : undefined}>
        <circle
          cx="138"
          cy="39"
          r="13"
          stroke="#bb751c"
          strokeDasharray="4 3"
          strokeWidth="2"
          fill={raised ? '#ffd765' : '#fff7d8'}
        />
        <path
          d="M80 80 L68 95 L66 113"
          stroke="#298875"
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="66" cy="114" r="7" fill="#ffc694" />
        <g className={styles.arm} style={{ transform: 'rotate(' + (raised ? -115 : 0) + 'deg)' }}>
          <path d="M120 80 L133 98" stroke="#258771" strokeWidth="13" strokeLinecap="round" />
          <g
            className={styles.forearm}
            style={{ transform: 'rotate(' + (raised ? -37 : 0) + 'deg)' }}
          >
            <path d="M133 98 L137 120" stroke="#ffc893" strokeWidth="10" strokeLinecap="round" />
            <circle cx="137" cy="120" r="8" fill="#ffc893" stroke="#d6853c" strokeWidth="2" />
          </g>
        </g>
      </g>
      <circle cx="100" cy="46" r="28" fill="#284846" />
      <rect x="76" y="34" width="48" height="38" rx="19" fill="#ffdbb3" />
      <path d="M75 46 Q75 17 100 20 Q127 21 125 47 Q110 46 98 35 Q90 45 75 46" fill="#284846" />
      <path d="M99 23 Q77 22 83 9 Q97 8 99 23 M99 23 Q101 7 116 8 Q116 22 99 23" fill="#53a46d" />
      <g fill="#234944">
        <circle cx="90" cy="51" r="2.6" />
        <circle cx="110" cy="51" r="2.6" />
      </g>
      <path
        d="M95 59Q100 65 105 59"
        stroke="#93422c"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  )
}
export function ReachGuide({ side, reduced }: { side: Side; reduced: boolean }) {
  const [still, setStill] = useState(
    () => reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [play, setPlay] = useState(0)
  const [slow, setSlow] = useState(false)
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (still || step === 2) return
    const id = window.setTimeout(() => setStep(step + 1), slow ? 2800 : 1550)
    return () => window.clearTimeout(id)
  }, [step, still, play, slow])
  function replay() {
    setStill(false)
    setStep(0)
    setPlay((n) => n + 1)
  }
  return (
    <section className={styles.lesson} aria-label="动作示范">
      <div className={styles.heading}>
        <b>
          {side === 'left' ? '左手' : '右手'} · {still ? '静态分步图' : '镜像示范'}
        </b>
        <button
          type="button"
          className="secondary"
          onClick={() => (still ? replay() : setStill(true))}
        >
          {still ? '镜像示范' : '静态分步'}
        </button>
      </div>
      <div className={styles.frames} data-static={still} data-slow={slow}>
        {(still ? [0, 1, 2] : [step]).map((n) => (
          <div key={still ? n : 'mirror'}>
            <Example raised={n === 1} side={side} />
            <span>
              {n + 1} · {steps[n]}
            </span>
          </div>
        ))}
      </div>
      <div className={cards.filters}>
        <button onClick={replay}>
          <RotateCcw size={16} />
          重播示范
        </button>
        <button
          aria-pressed={slow}
          onClick={() => {
            setSlow(!slow)
            replay()
          }}
        >
          慢放
        </button>
      </div>
      <small>跟着同侧手做，触达后稍停，放回肩下。示范与试做均不计次。</small>
    </section>
  )
}
