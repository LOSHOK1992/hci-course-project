import { Link, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { BookOpen, Pause, Play } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import {
  currentStudy,
  currentActivity,
  currentReminder,
  studySeconds,
} from '../../domain/selectors'
import { Page, Missing, Ongoing, TimerCard } from '../../ui/common'
import { useLaunch } from '../../ui/useLaunch'
import { timeOf, elapsed, timerText } from '../../domain/time'
import type { StudyCommand } from '../../domain/commands'

export function Study() {
  const { state, send } = useApp()
  const navigate = useNavigate()
  return (
    <Page title="学习">
      <Ongoing />
      {!currentActivity(state) && !currentStudy(state) && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const id = send({
              type: 'startStudy',
              title: String(data.get('title')),
              intervalSec: Number(data.get('interval')) * 60,
              seated: data.has('seated'),
            })
            navigate('/study/s-' + id)
          }}
        >
          <h2>
            <BookOpen /> 开始一段学习
          </h2>
          <label>
            学习任务
            <input name="title" maxLength={80} placeholder="例如，复习人机交互第三章" />
          </label>
          <label>
            休息提醒间隔（分钟）
            <input
              name="interval"
              type="number"
              min="1"
              max="180"
              required
              defaultValue={state.preferences.intervalSec / 60}
            />
          </label>
          <label className="row">
            <input name="seated" type="checkbox" />
            我正坐着
          </label>
          <button>开始学习</button>
        </form>
      )}
    </Page>
  )
}

export function StudySession() {
  const { id } = useParams()
  const { state, send } = useApp()
  const now = useNow()
  const navigate = useNavigate()
  const launch = useLaunch()
  const study = currentStudy(state)
  const reminder = currentReminder(state)
  const [choices, setChoices] = useState(false)
  const undo = state.runtime.pendingUndo
  const b = state.breaks.find((v) => v.id === undo?.breakId)
  if (!study || study.id !== id) return <Missing to="/study" />
  if (currentActivity(state))
    return (
      <Page title={study.title}>
        <Ongoing />
      </Page>
    )
  const seated = study.seatedSpans.at(-1)
  const running = state.runtime.activeRef?.kind === 'study'
  const due =
    running &&
    reminder &&
    now >= reminder.dueAt &&
    reminder.state !== 'muted' &&
    (state.windDowns[0]?.quietUntil ?? 0) <= now
  function respond(choice: Extract<StudyCommand, { type: 'respondReminder' }>['choice']) {
    if (reminder) send({ type: 'respondReminder', reminderId: reminder.id, choice })
  }
  return (
    <Page title="学习">
      <TimerCard title={study.title} seconds={studySeconds(state, study, now)}>
        <p>
          {!running
            ? '已暂停'
            : due
              ? '到了休息时间'
              : reminder?.state === 'scheduled'
                ? '下次提醒 ' + timeOf(reminder.dueAt)
                : '本次已静音'}
        </p>
        <div className="row">
          <button
            onClick={() => send({ type: running ? 'pauseStudy' : 'resumeStudy', studyId: id })}
          >
            {running ? (
              <>
                <Pause size={17} />
                暂停学习
              </>
            ) : (
              <>
                <Play size={17} />
                继续学习
              </>
            )}
          </button>
          <button
            className="secondary"
            onClick={() => {
              send({ type: 'endStudy', studyId: id })
              navigate('/today')
            }}
          >
            结束学习
          </button>
        </div>
        {running && (
          <button className="secondary" onClick={() => send({ type: 'toggleSeat', studyId: id })}>
            {seated?.end === null
              ? '本段坐着 ' + timerText(elapsed([seated], now)) + ' · 已起身'
              : '我正坐着'}
          </button>
        )}
      </TimerCard>
      {due && (
        <section className="panel">
          {reminder.hiddenAt !== undefined ? (
            <>
              <h2>刚才休息过吗？</h2>
              <div className="row">
                <button onClick={() => respond('walked')}>起身走了走</button>
                <button className="secondary" onClick={() => respond('studying')}>
                  还在学习
                </button>
                <button className="secondary" onClick={() => respond('skip')}>
                  跳过
                </button>
              </div>
            </>
          ) : reminder.state === 'deferred' && !choices ? (
            <button onClick={() => setChoices(true)}>这题做完了</button>
          ) : (
            <>
              <h2>有空时歇一会</h2>
              <div className="row">
                <button onClick={() => setChoices(true)}>现在休息</button>
                <button className="secondary" onClick={() => respond('later')}>
                  5 分钟后
                </button>
                <button className="secondary" onClick={() => respond('defer')}>
                  做完这题
                </button>
                <button className="secondary" onClick={() => respond('mute')}>
                  本次静音
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {b && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            send({
              type: 'backfillWalk',
              breakId: b.id,
              seconds: Number(new FormData(e.currentTarget).get('minutes')) * 60,
            })
          }}
        >
          <h2>
            已记 1 次间歇{b.deductSec !== null ? ' · 步行 ' + b.deductSec / 60 + ' 分钟' : ''}
          </h2>
          <label>
            实际步行分钟数
            <input
              name="minutes"
              type="number"
              min="0"
              max={Math.floor(((b.windowEnd ?? now) - b.windowStart) / 60000)}
              required
            />
          </label>
          <div className="row">
            <button>补时长</button>
            <button
              type="button"
              className="secondary"
              onClick={() => send({ type: 'undoBreak', breakId: b.id })}
            >
              撤销间歇
            </button>
          </div>
        </form>
      )}
      <section className="panel">
        <label>
          进度便签
          <input
            key={study.id}
            maxLength={200}
            defaultValue={study.note}
            onBlur={(e) => send({ type: 'saveNote', studyId: id, note: e.target.value })}
            placeholder="回来后从哪里继续？"
          />
        </label>
        {choices && <h2>想怎么休息？</h2>}
        <div className="row">
          <button className={choices ? '' : 'secondary'} onClick={() => launch('break', 3)}>
            离屏短休 3 分钟
          </button>
          <Link className="button secondary" to="/move">
            走一走
          </Link>
          <Link to="/wind-down">明天继续</Link>
        </div>
      </section>
    </Page>
  )
}
