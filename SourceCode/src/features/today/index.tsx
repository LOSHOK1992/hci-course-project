import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import styles from './Today.module.css'
import { useApp, useNow } from '../../app/state'
import { dayKey, timeOf, timerText, campusTime, localInput } from '../../domain/time'
import { timeConflict, isManualWalk } from '../../domain/selectors/conflicts'
import { ConflictLink } from '../../ui/ConflictLink'
import { DeleteRecord, activitySource, useRecordReturn } from '../../ui/RecordActions'
import { ConfirmButton, Missing, Page, labels } from '../../ui/common'
import { ActivityFeedback, SwitchNote } from '../../ui/Feedback'
import { isMove, walkIssue } from '../../domain/selectors'
import { places } from '../../domain/model'
import { QuietPreference } from '../../ui/QuietPreference'
export { Today } from './Today'

export function Records() {
  const { id } = useParams()
  return <RecordDetail key={id} id={id} />
}
function RecordDetail({ id }: { id?: string }) {
  const now = useNow()
  const [from, setFrom] = useState<string>()
  const [to, setTo] = useState<string>()
  const origin = useLocation().state
  const { state, send } = useApp()
  const back = useRecordReturn()
  const a = state.activities.find((v) => v.id === id)
  if (!a || a.status !== 'confirmed') return <Missing to="/today" />
  const manual = isManualWalk(a)
  const start = from !== undefined ? campusTime(from) : a.startedAt
  const end = to !== undefined ? campusTime(to) : a.endedAt
  const period =
    manual && start !== null && end !== null && (start !== a.startedAt || end !== a.endedAt)
      ? { start, end }
      : undefined
  const issue =
    manual && start !== null && end !== null ? walkIssue(state, start, end, now, id) : undefined
  const conflict =
    issue && start !== null && end !== null ? timeConflict(state, start, end, now, id) : undefined
  const b = state.breaks.find((b) => b.id === a.breakId)
  const study = state.studies.find((s) => s.id === b?.studyId)
  const max =
    b?.mode === 'backfill'
      ? Math.floor(((b.windowEnd ?? b.windowStart) - b.windowStart) / 1000)
      : 86400
  return (
    <Page title="活动明细">
      <ActivityFeedback key={a.id} activity={a} />
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault()
          if (issue) return
          const data = new FormData(e.currentTarget)
          send({
            type: 'editActivity',
            ...(isMove(a)
              ? {
                  name: String(data.get('name') ?? ''),
                  count: data.get('count') ? Number(data.get('count')) : null,
                }
              : {}),
            activityId: a.id,
            period,
            seconds: period ? (period.end - period.start) / 1000 : Number(data.get('seconds')),
          })
          back(a.id, 'updated')
        }}
      >
        <h2>{labels[a.kind]}</h2>
        <p>
          {dayKey(a.startedAt ?? b?.windowStart ?? a.createdAt)}{' '}
          {timeOf(a.startedAt ?? b?.windowStart ?? a.createdAt)} –{' '}
          {dayKey(a.endedAt ?? b?.windowEnd ?? a.createdAt)}{' '}
          {timeOf(a.endedAt ?? b?.windowEnd ?? a.createdAt)} · {activitySource(a)}
        </p>
        {a.route && (
          <p>
            校园步行 ·{' '}
            {a.route.checkedOn ? '核对日期 ' + a.route.checkedOn : '内部演示，未实走核对'}
            <br />
            原计划 · {a.route.stops.join(' → ')}
            {a.route.roundTrip ? ' · 原路返回' : ''} · 预计 {a.plannedSec! / 60} 分钟
            {a.route.turnSec !== undefined && ' · 折返时已计时 ' + timerText(a.route.turnSec)}
          </p>
        )}
        {study && <p>关联学习 · {study.title}</p>}
        {isMove(a) ? (
          <>
            <label>
              活动名称
              <input name="name" maxLength={60} defaultValue={a.name} />
            </label>
            <label>
              动作次数（选填）
              <input type="number" name="count" min="0" max="999999" defaultValue={a.count ?? ''} />
            </label>
          </>
        ) : (
          a.name && <p>{a.name}</p>
        )}
        {manual && (
          <>
            <label>
              步行开始时间
              <input
                type="datetime-local"
                required
                max={localInput(now)}
                value={from ?? localInput(a.startedAt)}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              步行结束时间
              <input
                type="datetime-local"
                required
                max={localInput(now)}
                value={to ?? localInput(a.endedAt)}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
            {issue ? (
              <div role="alert">
                {issue}
                {conflict && <ConflictLink conflict={conflict} />}
              </div>
            ) : (
              <p>调整起止时间时，实际时长会按新时段重算。只改时长会保留原时段。</p>
            )}
          </>
        )}
        <label>
          实际时长（秒）
          {period ? (
            <input
              name="seconds"
              type="number"
              readOnly
              value={issue ? '' : (period.end - period.start) / 1000}
            />
          ) : (
            <input
              key="duration"
              name="seconds"
              type="number"
              required
              min="0"
              max={max}
              defaultValue={a.actualSec ?? ''}
            />
          )}
        </label>
        {state.runtime.pendingUndo?.activityId === a.id && (
          <p>保存更正后，在学习页撤销这段间歇需要再次确认。</p>
        )}
        <button disabled={!!issue}>保存更正</button>
      </form>
      <DeleteRecord record={a} />
      {origin?.panel === 'habits' || origin?.panel === 'weekly' ? (
        <Link to={'/today/' + origin.panel + (origin.search || '')}>
          {origin.panel === 'habits' ? '返回健康习惯' : '返回每周健康回顾'}
        </Link>
      ) : origin?.panel === 'movementReview' ? (
        <Link to={'/move/review' + origin.search}>返回运动回顾</Link>
      ) : origin?.panel === 'rhythm' ? (
        <Link to={'/rest/rhythm' + origin.search}>返回作息规律</Link>
      ) : origin?.panel === 'trends' ? (
        <Link to={'/today/trends' + origin.search}>返回健康趋势</Link>
      ) : origin?.panel === 'goal' ? (
        <Link to="/move" state={{ panel: 'goal' }}>
          返回本周目标
        </Link>
      ) : (
        <Link to="/today">返回今天</Link>
      )}
    </Page>
  )
}

function Archive() {
  const { state } = useApp()
  const { state: origin } = useLocation()
  const returned = origin?.panel === 'archive'
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (returned)
      (ref.current?.querySelector('[data-updated="true"]') ?? ref.current)?.scrollIntoView?.({
        block: 'center',
      })
  }, [returned])
  const rows = [
    ...state.activities
      .filter((a) => a.status === 'confirmed')
      .map((a) => ({
        id: a.id,
        name: [labels[a.kind], a.name].filter(Boolean).join(' · '),
        at: a.endedAt ?? a.createdAt,
        to: '/records/' + a.id,
      })),
    ...state.sleep.map((s) => ({
      id: s.id,
      name: '夜间睡眠',
      at: s.awakeAt,
      to: '/sleep?id=' + s.id,
    })),
  ].sort((a, b) => b.at - a.at)
  return (
    <details ref={ref} className={styles.archive} open={returned}>
      <summary>管理活动与睡眠记录 · {rows.length} 条</summary>
      <p>点开记录可核对、修改或删除。</p>
      {rows.map((row) => (
        <Link
          key={row.id}
          data-updated={returned && row.id === origin.recordId}
          to={row.to}
          state={{ panel: 'archive' }}
        >
          <span>{row.name}</span>
          <time>
            {dayKey(row.at)} {timeOf(row.at)}
          </time>
        </Link>
      ))}
    </details>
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
        {[undefined, ...places].map((place) => (
          <SwitchNote key={place ?? 'none'} place={place} />
        ))}
        <label>
          默认休息间隔（分钟）
          <input
            type="number"
            min="1"
            max="180"
            defaultValue={prefs.intervalSec / 60}
            onBlur={(e) => {
              const n = Number(e.target.value)
              if (Number.isInteger(n) && n >= 1 && n <= 180) {
                if (n * 60 !== prefs.intervalSec)
                  send({ type: 'preferences', patch: { intervalSec: n * 60 } })
              } else e.target.value = String(prefs.intervalSec / 60)
            }}
          />
        </label>
        <h2>场景偏好</h2>
        {places.map((place) => (
          <QuietPreference key={place} place={place} />
        ))}
        <button
          className="secondary"
          onClick={() => {
            for (const trial of state.quietTrials)
              send({ type: 'quietTrial', place: trial.place, action: 'restore' })
            send({ type: 'preferences', patch: { quietPlaces: [] } })
          }}
        >
          恢复默认
        </button>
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
        <label className="row">
          <input
            type="checkbox"
            checked={prefs.showAvatar}
            onChange={(e) => send({ type: 'preferences', patch: { showAvatar: e.target.checked } })}
          />
          在首页显示杉团（学习、运动、休息页同步）
        </label>
      </section>
      <section className="panel">
        <h2>本机数据</h2>
        <p>学习、运动与作息仅保存在当前浏览器。请在同一个标签页中使用。</p>
        <Archive />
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
