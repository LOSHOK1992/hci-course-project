import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarDays, Leaf } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { places, type Place } from '../../domain/model'
import { activeTrial } from '../../domain/selectors'
import { weeklyReport, type Scene } from '../../domain/selectors/growth'
import { dayMs, startOfWeek } from '../../domain/selectors/progress'
import { campusTime, dayKey, timeOf } from '../../domain/time'
import { CampusHeader } from '../../ui/Campus'
import { ConfirmButton, placeNames } from '../../ui/common'
import campus from '../../ui/Campus.module.css'
import css from './Growth.module.css'

const metrics = {
  accepted: '接受建议',
  completed: '实际完成',
  responded: '留下感受',
  other: '其他选择',
}
const kinds = { break: '离屏短休', walk: '步行', other: '自由活动', night: '睡前收尾' }
const choices = {
  later: '稍后再说',
  dismiss: '关闭',
  inconvenient: '现在不方便',
  replace: '换一项',
  accept: '接受',
}
const stamp = (at: number) => dayKey(at) + ' ' + timeOf(at)
const locationName = (place?: Place) => (place ? placeNames[place] : '未选场景')
const options = places.map((p) => (
  <option key={p} value={p}>
    {placeNames[p]}
  </option>
))

function Trial({ place, now }: { place: Place; now: number }) {
  const { state, send } = useApp()
  const [notice, setNotice] = useState('')
  const permanent = state.preferences.quietPlaces.includes(place)
  const trial = activeTrial(state, place, now)
  const past = state.quietTrials.find((t) => t.place === place && t.end <= now)
  function choose(action: 'start' | 'restore' | 'keep') {
    send({ type: 'quietTrial', place, action })
    setNotice(action === 'restore' ? '已提前恢复原偏好。' : '')
  }
  return (
    <>
      <p>仅在{placeNames[place]}优先推荐离屏短休等安静活动，其他场景保持不变。</p>
      {permanent ? (
        <>
          <strong>已长期保留安静活动偏好</strong>
          <Link to="/settings">在设置中调整 ›</Link>
        </>
      ) : trial ? (
        <>
          <strong role="status">正在试用 · {placeNames[place]}</strong>
          <p>
            {stamp(trial.start)} 生效
            <br />
            {stamp(trial.end)} 自动恢复
          </p>
          <div className="row">
            <button onClick={() => choose('restore')}>提前恢复</button>
            <ConfirmButton
              label="长期保留"
              message={
                '确认后，' + placeNames[place] + '将一直优先推荐安静活动。可以在设置中取消。'
              }
              confirm={() => choose('keep')}
            />
          </div>
        </>
      ) : (
        <>
          {past && <strong>试用已于 {stamp(past.end)} 到期，已恢复原偏好。</strong>}
          <small>确认后立即生效，预计 {stamp(now + 7 * dayMs)} 自动恢复。可随时提前结束。</small>
          <div className="row">
            <button onClick={() => choose('start')}>试一周</button>
            <button className="secondary" onClick={() => setNotice('已保持原样，未调整偏好。')}>
              保持原样
            </button>
          </div>
        </>
      )}
      {notice && <small role="status">{notice}</small>}
    </>
  )
}
export default function Weekly() {
  const { state, place } = useApp()
  const now = Math.max(useNow(), state.savedAt)
  const [query, change] = useSearchParams()
  const anchor = campusTime(query.get('week') + 'T00:00')
  const scene: Scene =
    places.find((p) => p === query.get('scene')) ??
    (query.get('scene') === 'unknown' ? 'unknown' : 'all')
  const metric =
    (Object.keys(metrics) as (keyof typeof metrics)[]).find((m) => m === query.get('metric')) ??
    'accepted'
  const report = weeklyReport(
    state,
    Number.isFinite(anchor) && anchor > 0 ? Math.min(anchor, now) : now,
    scene,
  )
  const { start, end, responded, completed } = report
  const current = start === startOfWeek(now)
  const trialPlace =
    places.find((p) => p === query.get('trial')) ??
    (scene === 'all' || scene === 'unknown' ? (place ?? 'library') : scene)
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(query)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    change(next, { replace: true })
  }
  const feedback = new Map<string, number>()
  for (const { feedback: answer } of responded)
    if (answer) feedback.set(answer, (feedback.get(answer) ?? 0) + 1)
  const missing = completed.filter((r) => r.activity && !r.feedback).length
  const period = dayKey(start) + ' 至 ' + dayKey(end - 1)
  return (
    <div className={campus.page}>
      <CampusHeader title="每周健康回顾" now={now} />
      <Link to="/today">返回今天</Link>
      <div className={css.layout}>
        <div className={css.stack}>
          <section className={css.hero}>
            <h2>
              <CalendarDays />
              {current ? '本周' : '往期'} · 建议与行动
            </h2>
            <strong>{period}</strong>
            <div className="row">
              <button
                className="secondary"
                onClick={() => update({ week: dayKey(start - 7 * dayMs) })}
              >
                上一周
              </button>
              <button
                className="secondary"
                disabled={current}
                onClick={() => update({ week: end >= startOfWeek(now) ? '' : dayKey(end) })}
              >
                下一周
              </button>
              {!current && (
                <button className="secondary" onClick={() => update({ week: '' })}>
                  回到本周
                </button>
              )}
            </div>
            <label>
              回顾场景
              <select value={scene} onChange={(e) => update({ scene: e.target.value, trial: '' })}>
                <option value="all">全部场景</option>
                {options}
                <option value="unknown">未选场景</option>
              </select>
            </label>
            <div className={css.metrics}>
              {(Object.keys(metrics) as (keyof typeof metrics)[]).map((key) => (
                <button
                  key={key}
                  aria-pressed={metric === key}
                  onClick={() => update({ metric: key })}
                >
                  {metrics[key]} <b>{report[key].length}</b>
                </button>
              ))}
            </div>
            <p>
              按接受建议的周次和场景统计。只计从该建议出发并确认的活动或睡前收尾，自行开始的活动不计入。
            </p>
            {completed.length > 0 && (
              <div className={css.chips}>
                {[...feedback].map(([answer, n]) => (
                  <span key={answer}>
                    {answer} {n} 次
                  </span>
                ))}
                {missing > 0 && <span>未填写感受 {missing} 次</span>}
              </div>
            )}
          </section>
          <section className={css.card} aria-label="回顾明细">
            <h2>
              {metrics[metric]} · {report[metric].length} 次
            </h2>
            {!report[metric].length && <p>这周在所选场景还没有相关记录。</p>}
            {metric === 'other'
              ? report.other.map((e) => (
                  <div key={e.id} className={css.item}>
                    <b>
                      {kinds[e.kind]} · {choices[e.choice]}
                    </b>
                    <small>
                      {stamp(e.at)} · {locationName(e.place)}
                    </small>
                  </div>
                ))
              : report[metric].map(({ event, activity, feedback, closedAt }) => (
                  <div key={event.id} className={css.item}>
                    <b>
                      {kinds[event.kind]} · {locationName(event.place)}
                    </b>
                    <small>{stamp(event.at)} 接受</small>
                    {activity ? (
                      <Link
                        to={'/records/' + activity.id}
                        state={{ panel: 'weekly', search: '?' + query.toString() }}
                      >
                        {stamp(activity.endedAt ?? activity.createdAt)} 完成 ·{' '}
                        {feedback ?? '未填写感受'} ›
                      </Link>
                    ) : (
                      <small>
                        {closedAt !== undefined
                          ? stamp(closedAt) + ' 完成收尾'
                          : '尚无关联完成记录'}
                      </small>
                    )}
                  </div>
                ))}
          </section>
        </div>
        <aside className={css.card}>
          <h2>
            <Leaf />
            试试安静活动
          </h2>
          <label>
            偏好适用场景
            <select value={trialPlace} onChange={(e) => update({ trial: e.target.value })}>
              {options}
            </select>
          </label>
          <Trial key={trialPlace} place={trialPlace} now={now} />
          {state.quietTrials
            .filter((t) => t.place !== trialPlace && activeTrial(state, t.place, now))
            .map((t) => (
              <button
                className="secondary"
                key={t.place}
                onClick={() => update({ trial: t.place })}
              >
                查看{placeNames[t.place]}的试用
              </button>
            ))}
        </aside>
      </div>
    </div>
  )
}
