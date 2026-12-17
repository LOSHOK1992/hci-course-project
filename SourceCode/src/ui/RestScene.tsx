import type { ReactNode } from 'react'
import { MoonStar, Sunrise } from 'lucide-react'
import { CampusHeader, Companion } from './Campus'
import campus from './Campus.module.css'
import styles from './RestScene.module.css'
import { timerText } from '../domain/time'

type Props = {
  now: number
  title: string
  heading: string
  morning?: boolean
  seconds?: number
  napping?: boolean
  children: ReactNode
}
export function RestScene({
  now,
  title,
  heading,
  morning = false,
  seconds,
  napping,
  children,
}: Props) {
  return (
    <div data-napping={napping} className={campus.page + ' ' + styles.rest}>
      <CampusHeader title={title} now={now} />
      <section
        className={campus.hero}
        data-scene={morning ? 'morning' : 'moonlake'}
        data-dim={seconds !== undefined}
      >
        <div className={campus.copy}>
          <span className={campus.chip}>
            {morning ? (
              <>
                <Sunrise size={16} />
                南理工 · 和平园晨光
              </>
            ) : (
              <>
                <MoonStar size={16} />
                南理工 · 紫霞湖畔
              </>
            )}
          </span>
          {seconds === undefined ? (
            <h2>{heading}</h2>
          ) : (
            <>
              <strong className={campus.time} role="timer">
                {timerText(seconds)}
              </strong>
              <p role="status">{heading}</p>
            </>
          )}
        </div>
        <Companion pose={morning ? 'idle' : 'sleepPrep'} />
      </section>
      {children}
    </div>
  )
}
