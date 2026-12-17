import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Sun,
  MapPin,
  ChevronDown,
  BookOpen,
  Footprints,
  Moon,
  ArrowRight,
  Coffee,
  Activity,
  Plus,
  Smile,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import {
  activePath,
  currentActivity,
  currentStudy,
  dailySummary,
  selectAvatarView,
} from '../../domain/selectors'
import { dayTitle, timeOf, dayKey, timerText } from '../../domain/time'
import type { Place } from '../../domain/model'
import { ConfirmButton, Jump, Missing, Page, labels, placeNames } from '../../ui/common'
import styles from './Today.module.css'

export function Today() {
  const { state, place, choosePlace, send } = useApp()
  const now = useNow()
  const summary = dailySummary(state, now)
  const [feedback, setFeedback] = useState(false)
  const [reason, setReason] = useState(false)
  const activity = currentActivity(state)
  const study = currentStudy(state)
  const path = activePath(state)
  const view = selectAvatarView(state, now)
  const last = state.windDowns[0]
  const navigate = useNavigate()
  const lastStudy = state.studies.find((v) => v.id === last?.studyId)
  const moving = place === 'dorm' || summary.feedback?.answer === '想动一动'
  const short =
    summary.feedback?.answer === '眼睛累' ||
    (place === 'library' && state.preferences.quietPlaces.includes('library'))
  const heading = activity
    ? labels[activity.kind] + (activity.status === 'paused' ? '已暂停' : '中')
    : study
      ? (state.runtime.activeRef ? '学习中 · ' : '已暂停 · ') + study.title
      : view.muted
        ? '今晚，好好休息'
        : short
          ? '让眼睛休息一会儿'
          : moving
            ? '起来活动一下吧'
            : '今天，感觉怎么样？'
  const sub = activity
    ? '可以随时返回查看进度。'
    : study
      ? view.reminder === 'due'
        ? '到了休息时间，做完这题再歇一会。'
        : study.note || '按自己的节奏来，记得适时休息。'
      : view.muted
        ? '提醒已静音至 ' + timeOf(last!.quietUntil)
        : short
          ? '放下屏幕，给自己一点空闲。'
          : moving
            ? '用几分钟走一走，换换心情。'
            : '花几秒钟，看看自己现在的状态。'
  const firstSleep = summary.sleep[0]
  const stats = [
    {
      title: '学习间歇',
      value: summary.breakCount || '—',
      unit: '次',
      icon: Coffee,
      tone: 'mint',
      to: '/study',
    },
    {
      title: '运动时长',
      value: summary.movement.some((v) => v.actualSec !== null)
        ? Math.round(summary.moveSec / 60)
        : '—',
      unit: '分钟',
      icon: Activity,
      tone: 'peach',
      to: '/move',
    },
    {
      title: '昨夜睡眠',
      value: firstSleep ? Number((summary.sleepSec / 3600).toFixed(1)) : '—',
      unit: '小时',
      icon: Moon,
      tone: 'lavender',
      to: firstSleep ? '/sleep?id=' + firstSleep.id : '/sleep',
    },
  ]
  return (
    <Page
      title="今天"
      aside={
        <div className={styles.tools}>
          <span>{dayTitle(now)}</span>
          <label className={styles.place}>
            <MapPin size={16} />
            {place ? placeNames[place] : '选择场景'}
            <ChevronDown size={14} />
            <select
              aria-label="选择场景"
              value={place ?? ''}
              onChange={(e) => choosePlace((e.target.value || undefined) as Place | undefined)}
            >
              <option value="">未选择</option>
              {Object.entries(placeNames).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      }
    >
      <section className={styles.hero}>
        <div className={styles.copy}>
          <span className={styles.kicker}>
            <Sun size={18} /> {place ? placeNames[place] : '校园日常'}
          </span>
          <h2>{heading}</h2>
          <p>{sub}</p>
          {path ? (
            <Link className="button" to={path}>
              返回{activity ? '活动' : '学习'}
              <ArrowRight size={16} />
            </Link>
          ) : view.muted ? (
            <Link className="button" to="/sleep">
              记录睡眠
            </Link>
          ) : short || moving ? (
            <div className="row">
              {short ? (
                <button
                  onClick={() => {
                    const id = send({ type: 'startActivity', kind: 'break', plannedSec: 180 })
                    navigate('/break/a-' + id)
                  }}
                >
                  离屏短休
                </button>
              ) : (
                <Link className="button" to="/move">
                  去运动
                </Link>
              )}
              <button className="secondary" onClick={() => setReason(!reason)}>
                为什么推荐
              </button>
            </div>
          ) : (
            <button onClick={() => setFeedback(!feedback)} aria-expanded={feedback}>
              <Smile size={17} />
              记录感受
            </button>
          )}
        </div>
      </section>
      {reason && !path && !view.muted && (short || moving) && (
        <p className="notice">
          本次依据 · {place ? placeNames[place] : ''} {summary.feedback?.answer}
          ，修改场景或感受即可调整。
        </p>
      )}
      {last &&
        !path &&
        last.studyId &&
        !state.studies.some((v) => v.previousId === last.studyId) && (
          <div className="notice">
            <span>上次进度 · {last.note || lastStudy?.title}</span>
            <button
              onClick={() => {
                const id = send({
                  type: 'startStudy',
                  title: lastStudy?.title ?? '自习',
                  previousId: lastStudy?.id,
                  intervalSec: state.preferences.intervalSec,
                  seated: false,
                })
                navigate('/study/s-' + id)
              }}
            >
              继续上次任务
            </button>
          </div>
        )}
      {(feedback || summary.feedback) && (
        <section className="panel">
          <div className="row">
            <h2>现在的感受</h2>
            {['状态不错', '眼睛累', '想动一动', '有点紧张'].map((answer) => (
              <button
                key={answer}
                className={summary.feedback?.answer === answer ? '' : 'secondary'}
                onClick={() => {
                  send({ type: 'checkIn', answer })
                  setFeedback(false)
                }}
              >
                {answer}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className={styles.section}>
        <h2>今日概览</h2>
        {!feedback && !summary.feedback && (short || moving) && (
          <button className="secondary" onClick={() => setFeedback(true)}>
            记录感受
          </button>
        )}
      </div>
      <div className={styles.stats}>
        {stats.map(({ icon: Icon, ...item }) => (
          <Link className={styles.stat} key={item.title} to={item.to}>
            <span className={'icon ' + item.tone}>
              <Icon size={21} />
            </span>
            <div>
              <small>{item.title}</small>
              {item.value !== '—' && <strong>{item.value}</strong>}{' '}
              {item.value === '—' ? '待记录' : item.unit}
            </div>
          </Link>
        ))}
      </div>
      <h2>快速开始</h2>
      <div className="grid">
        <Jump title="专注学习" to="/study" detail="设置学习与休息节奏" icon={BookOpen} />
        <Jump title="动一动" to="/move" detail="记录一次校园运动" icon={Footprints} tone="peach" />
        <Jump title="休息一下" to="/rest" detail="午休与睡眠记录" icon={Moon} tone="lavender" />
      </div>
      <div className={styles.section}>
        <h2>今日记录</h2>
        <Link to="/sleep">
          <Plus size={16} />
          补记睡眠
        </Link>
      </div>
      <div className={styles.records}>
        {summary.activities.map((a) => (
          <Link to={'/records/' + a.id} key={a.id}>
            <span>
              {timeOf(a.endedAt ?? a.createdAt)} · {labels[a.kind]}
            </span>
            <b>{a.actualSec === null ? '时长待补' : timerText(a.actualSec)}</b>
          </Link>
        ))}
        {summary.sleep.map((v) => (
          <Link to={'/sleep?id=' + v.id} key={v.id}>
            <span>{timeOf(v.awakeAt)} · 夜间睡眠</span>
            <b>{timerText((v.awakeAt - v.asleepAt) / 1000)}</b>
          </Link>
        ))}
        {!summary.activities.length && !firstSleep && (
          <p>今天还没有活动记录，完成后会显示在这里。</p>
        )}
      </div>
    </Page>
  )
}

export function Records() {
  const { id } = useParams()
  const { state, send } = useApp()
  const navigate = useNavigate()
  const a = state.activities.find((v) => v.id === id)
  if (!a) return <Missing to="/today" />
  const b = state.breaks.find((b) => b.id === a.breakId)
  const max =
    b?.mode === 'backfill'
      ? Math.floor(((b.windowEnd ?? b.windowStart) - b.windowStart) / 1000)
      : 86400
  return (
    <Page title="活动明细">
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault()
          send({
            type: 'editActivity',
            activityId: a.id,
            seconds: Number(new FormData(e.currentTarget).get('seconds')),
          })
          navigate('/today')
        }}
      >
        <h2>{labels[a.kind]}</h2>
        <p>
          {dayKey(a.createdAt)} ·{' '}
          {a.source === 'manual' ? '本人填写' : a.source === 'pose' ? '识别后确认' : '应用计时'}
          {a.corrected ? ' · 本人修正' : ''}
        </p>
        {a.count !== null && <p>动作次数 {a.count} 次</p>}
        <label>
          实际时长（秒）
          <input
            name="seconds"
            type="number"
            required
            min="0"
            max={max}
            defaultValue={a.actualSec ?? ''}
          />
        </label>
        {state.runtime.pendingUndo?.activityId === a.id && (
          <p>单独修改时长后，学习页将停止提供本次快速撤销。</p>
        )}
        <button>保存更正</button>
      </form>
      <Link to="/today">返回今天</Link>
    </Page>
  )
}

export function SettingsPage() {
  const { state, send, clear } = useApp()
  const navigate = useNavigate()
  const prefs = state.preferences
  return (
    <Page title="设置">
      <section className="panel">
        <h2>提醒与显示</h2>
        <label>
          默认休息间隔（分钟）
          <input
            type="number"
            min="1"
            max="180"
            defaultValue={prefs.intervalSec / 60}
            onBlur={(e) => {
              const n = Number(e.target.value)
              if (Number.isInteger(n) && n >= 1 && n <= 180)
                send({ type: 'preferences', patch: { intervalSec: n * 60 } })
              else e.target.value = String(prefs.intervalSec / 60)
            }}
          />
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={prefs.quietPlaces.includes('library')}
            onChange={(e) =>
              send({
                type: 'preferences',
                patch: { quietPlaces: e.target.checked ? ['library'] : [] },
              })
            }
          />
          图书馆优先安静活动
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={prefs.reducedMotion}
            onChange={(e) =>
              send({ type: 'preferences', patch: { reducedMotion: e.target.checked } })
            }
          />
          减少动态效果
        </label>
      </section>
      <section className="panel">
        <h2>本机数据</h2>
        <p>学习、运动与作息仅保存在当前浏览器。请在同一个标签页中使用。</p>
        <ConfirmButton
          label="清空本机记录"
          message="将清空本应用的全部记录和偏好，操作无法撤销。"
          confirm={() => {
            clear()
            navigate('/today')
          }}
        />
      </section>
      <Link to="/today">返回今天</Link>
    </Page>
  )
}
