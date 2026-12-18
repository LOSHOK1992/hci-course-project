import { useState } from 'react'
import { HeartPulse, RefreshCw, ChevronDown } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { fatigueLabels, type FatigueLabel } from '../../domain/model'
import { prefersQuiet } from '../../domain/selectors'
import { Choices } from '../../ui/Feedback'
import styles from '../../ui/Feedback.module.css'
import { useLaunch } from '../../ui/useLaunch'

const suggestions = {
  眼睛疲劳: { kind: 'break', name: '远眺', minutes: 1, tip: '先把视线移开屏幕，看看远处。' },
  肩颈不适: {
    kind: 'other',
    name: '桌旁放松',
    minutes: 2,
    tip: '在座位上换个舒服的姿势，放松肩膀。',
  },
  注意力下降: {
    kind: 'walk',
    name: '起身走走',
    minutes: 3,
    tip: '暂时离开书桌，沿熟悉的路走一小段。',
  },
  闭眼: { kind: 'break', name: '闭眼短休', minutes: 3, tip: '放下手机，安静地歇一会儿。' },
} as const

export function Fatigue({ studyId }: { studyId: string }) {
  const { state, send, place } = useApp()
  const launch = useLaunch()
  const [open, setOpen] = useState(false)
  const [tags, setTags] = useState<FatigueLabel[]>([])
  const [index, setIndex] = useState(0)
  const [saved, setSaved] = useState(false)
  const quiet = prefersQuiet(state, place, useNow())
  const ordered = [...new Set([...tags, '闭眼' as const, ...fatigueLabels])]
  const options = ordered.map((key) => suggestions[key]).filter((v) => !quiet || v.kind !== 'walk')
  const choice = options[index % options.length]!
  function close() {
    setOpen(false)
    setIndex(0)
    setTags([])
  }
  return (
    <div className={styles.before} data-feelings>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        onClick={() => {
          setSaved(false)
          if (open) close()
          else setOpen(true)
        }}
      >
        <HeartPulse size={17} />
        有点累<span>自评</span>
        <ChevronDown size={16} />
      </button>
      {saved && <p role="status">已记下感受，学习计时继续。</p>}
      {open && (
        <>
          <p>现在有什么感觉？可多选，再点一次取消。</p>
          <Choices
            options={fatigueLabels}
            group="学习疲劳自评"
            selected={tags}
            choose={(value) => {
              const tag = value as FatigueLabel
              setTags(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag])
              setIndex(0)
            }}
          />
          {tags.length > 0 && (
            <>
              <div role="status">
                <b>
                  {choice.name} · {choice.minutes} 分钟
                </b>
                <p>
                  {choice.tip}
                  {quiet ? ' 已优先选择安静活动。' : ''}
                </p>
              </div>
              <button
                className={styles.fatigueStart}
                onClick={() =>
                  launch(choice.kind, choice.minutes, undefined, {
                    name: choice.name,
                    fatigue: tags,
                  })
                }
              >
                开始{choice.name}
              </button>
              <div className="row">
                <button type="button" className={styles.link} onClick={() => setIndex(index + 1)}>
                  <RefreshCw size={15} />
                  换一个
                </button>
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => {
                    send({ type: 'recordFatigue', studyId, tags })
                    close()
                    setSaved(true)
                  }}
                >
                  只记录
                </button>
              </div>
            </>
          )}
          <button type="button" className={styles.link} onClick={close}>
            跳过自评
          </button>
        </>
      )}
    </div>
  )
}
