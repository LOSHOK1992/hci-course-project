import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../../app/state'
import { dayKey } from '../../domain/time'
import { ConfirmButton, Missing, Page, labels } from '../../ui/common'
import { ActivityFeedback, SwitchNote } from '../../ui/Feedback'
import { places } from '../../domain/model'
export { Today } from './Today'

export function Records() {
  const { id } = useParams()
  const { state, send } = useApp()
  const navigate = useNavigate()
  const a = state.activities.find((v) => v.id === id)
  if (!a || a.status !== 'confirmed') return <Missing to="/today" />
  const b = state.breaks.find((b) => b.id === a.breakId)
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
          {dayKey(a.endedAt ?? a.createdAt)} ·{' '}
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
