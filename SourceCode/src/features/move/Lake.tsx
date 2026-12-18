import type { ReactNode } from 'react'
import { Flag, Waves } from 'lucide-react'
import { CampusHeader, Companion } from '../../ui/Campus'
import { labels } from '../../ui/common'
import { timerText } from '../../domain/time'
import type { Activity } from '../../domain/model'
import campus from '../../ui/Campus.module.css'
import styles from './Move.module.css'

type LakeProps = {
  now: number
  activity?: Activity
  seconds?: number
  heading?: string
  children: ReactNode
}
export function Lake({ now, activity, seconds = 0, heading, children }: LakeProps) {
  return (
    <div className={campus.page}>
      <CampusHeader now={now} title="运动" />
      <section
        className={campus.hero + ' ' + styles.lake}
        data-scene="lake"
        aria-label="紫霞湖与三迎桥"
      >
        <div className={campus.copy}>
          <span className={campus.chip}>
            <Waves size={16} />
            {activity
              ? (activity.kind === 'other' && activity.name
                  ? activity.name
                  : labels[activity.kind]) +
                ' · ' +
                (activity.status === 'active' ? '计时中' : '已暂停')
              : '南理工 · 紫霞湖与三迎桥'}
          </span>
          {activity ? (
            <strong className={campus.time} role="timer">
              {timerText(seconds)}
            </strong>
          ) : (
            <h2>{heading}</h2>
          )}
        </div>
        <Companion pose="move" />
      </section>
      {children}
    </div>
  )
}

export function MoveProgress({
  activity,
  seconds,
  review = false,
}: {
  activity: Activity
  seconds: number
  review?: boolean
}) {
  const goal = activity.plannedSec
  const turn = activity.route?.turnSec
  if (!goal) return <p>已计时 {timerText(seconds)}</p>
  return (
    <div className={styles.progress}>
      <div className={styles.line}>
        <b>
          <Flag size={18} />
          {turn === undefined ? '计划' : '原计划'} {goal / 60} 分钟
        </b>
        <span role={seconds >= goal && !review ? 'status' : undefined}>
          {review
            ? '计时 ' + timerText(seconds)
            : turn !== undefined
              ? '折返后已走 ' + timerText(seconds - turn)
              : seconds >= goal
                ? '已达计划，可继续运动'
                : '还剩 ' + timerText(goal - seconds)}
        </span>
      </div>
      <progress aria-label="运动进度" max={goal} value={Math.min(seconds, goal)} />
    </div>
  )
}
