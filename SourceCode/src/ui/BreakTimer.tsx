import type { ComponentProps } from 'react'
import { useApp } from '../app/state'
import { Moon } from 'lucide-react'
import { Companion } from './Campus'
import type { TimerCard } from './common'
import { timerText } from '../domain/time'
import campus from './Campus.module.css'

export function BreakTimer({
  title,
  seconds,
  children,
  far,
}: ComponentProps<typeof TimerCard> & { far?: boolean }) {
  const { state } = useApp()
  return (
    <div className={campus.page}>
      <section
        className={campus.hero}
        data-scene="break"
        data-night="true"
        data-fade={seconds > 0 && !state.preferences.reducedMotion}
      >
        <div className={campus.copy}>
          <span className={campus.chip}>
            <Moon size={16} />
            {title}
          </span>
          <strong role="timer" className={campus.time}>
            {timerText(seconds)}
          </strong>
          <p>
            {seconds > 0
              ? far
                ? '放下手机，看看远处。'
                : '放下手机，闭眼歇一会儿。'
              : '休息结束，准备好再继续。'}
          </p>
        </div>
        <Companion />
      </section>
      <div className="panel">{children}</div>
    </div>
  )
}
