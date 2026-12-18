import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useApp } from '../../app/state'
import type { Activity } from '../../domain/model'
import { timerText } from '../../domain/time'
import { Choices } from '../../ui/Feedback'
import styles from './Reach.module.css'

export function ReachReview({
  activity,
  count,
  seconds,
  onReturn,
  onExit,
  onAgain,
}: {
  activity: Activity
  count?: number
  seconds: number
  onReturn: () => void
  onExit: (saved: boolean) => void
  onAgain: () => void
}) {
  const { send } = useApp()
  const plan = activity.challenge
  const [answer, setAnswer] = useState(count === undefined ? '' : String(count))
  const [duration, setDuration] = useState(String(Math.min(86400, seconds)))
  const [after, setAfter] = useState<string>()
  const total = answer === '' ? null : Number(answer)
  const actual = Number(duration)
  const corrected = count !== undefined && total !== count
  const detectedBy = activity.countSource === 'sensor' ? '手机传感器识别' : '相机识别'
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault()
        const again = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'again'
        send({
          type: 'confirmActivity',
          activityId: activity.id,
          seconds: actual,
          count: total,
          source: 'timer',
          corrected: actual !== seconds,
          countSource:
            count === undefined ? 'manual' : activity.countSource === 'sensor' ? 'sensor' : 'pose',
          countCorrected: corrected,
        })
        if (after) send({ type: 'checkIn', activityId: activity.id, phase: 'after', answer: after })
        if (again) onAgain()
        else onExit(true)
      }}
    >
      {plan ? (
        <div className={styles.summary}>
          <h2>本轮挑战</h2>
          <b>
            {total === null
              ? '次数待核对'
              : (total >= plan.target ? '目标达成' : '已完成') +
                ' · ' +
                total +
                ' / ' +
                plan.target +
                ' 次'}{' '}
            · {timerText(Math.max(0, Math.floor(actual)))}
          </b>
          <p>本轮感受 · {after ?? '选填'}</p>
          <Choices
            after
            value={after}
            choose={(value) => setAfter(value === after ? undefined : value)}
          />
        </div>
      ) : (
        <h2>核对记录</h2>
      )}
      <label>
        实际时长（秒）
        <input
          name="seconds"
          required
          type="number"
          min="0"
          max="86400"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
        />
      </label>
      <label htmlFor="reach-count">动作次数</label>
      <div className={styles.stepper}>
        <button
          aria-label="减少一次"
          type="button"
          className="secondary"
          disabled={!total || total <= 0}
          onClick={() => setAnswer(String(Number(answer) - 1))}
        >
          <Minus />
        </button>
        <input
          id="reach-count"
          type="number"
          min="0"
          max="999999"
          required={count !== undefined}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
        />
        <button
          aria-label="增加一次"
          type="button"
          className="secondary"
          disabled={Number(answer) >= 999999}
          onClick={() => setAnswer(String(Number(answer) + 1))}
        >
          <Plus />
        </button>
      </div>
      <p>
        {count !== undefined
          ? detectedBy + ' ' + count + ' 次' + (corrected ? ' · 本人修正' : '，请核对后保存。')
          : '没有可恢复的传感器次数，可手动填写或留空。'}
      </p>
      <button>保存记录</button>
      {plan && (
        <button value="again" className="secondary">
          保存并再来一轮
        </button>
      )}
      <div className="row">
        {(!plan || (count ?? 0) < plan.target) && (
          <button type="button" className="secondary" onClick={onReturn}>
            返回计时
          </button>
        )}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            send({ type: 'discardActivity', activityId: activity.id })
            onExit(false)
          }}
        >
          放弃记录
        </button>
      </div>
    </form>
  )
}
