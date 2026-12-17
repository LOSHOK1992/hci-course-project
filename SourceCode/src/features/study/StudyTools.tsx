import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChartNoAxesColumn,
  HeartHandshake,
  PersonStanding,
  LockKeyhole,
  NotebookPen,
} from 'lucide-react'
import { useApp } from '../../app/state'
import type { StudySession } from '../../domain/model'
import { dayKey, timeOf } from '../../domain/time'
import { useLaunch } from '../../ui/useLaunch'
import { ConfirmButton } from '../../ui/common'
import styles from './Tools.module.css'
import study from './Study.module.css'

function Pressure({ session }: { session: StudySession }) {
  const { send } = useApp()
  const navigate = useNavigate()
  const launch = useLaunch()
  const [tag, setTag] = useState('')
  const [custom, setCustom] = useState('')
  const [shared, setShared] = useState(false)
  const [saved, setSaved] = useState(false)
  const reason = tag === '自定义' ? custom.trim() : tag
  function save() {
    if (!reason) return
    send({ type: 'logStress', studyId: session.id, reason, shared })
    setSaved(true)
    setTag('')
    setCustom('')
    setShared(false)
  }
  return (
    <div className={styles.panel}>
      <h2>
        <HeartHandshake size={19} />
        先给自己一点空间
      </h2>
      <p>可以不选原因直接放松。已选的原因会随操作保存在本机。</p>
      <div className={styles.choices} role="group" aria-label="压力来源">
        {['考试', '赶作业', '人际关系', '自定义'].map((label) => (
          <button
            key={label}
            aria-pressed={tag === label}
            onClick={() => {
              setSaved(false)
              setTag(tag === label ? '' : label)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tag === '自定义' && (
        <label>
          自定义原因
          <input
            maxLength={60}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="仅在本机学习页查看"
          />
        </label>
      )}
      {reason && (
        <label className={styles.check}>
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          今天首页只显示「有点学习压力」
        </label>
      )}
      <label>
        <span>
          <NotebookPen size={16} /> 先留一句进度（选填）
        </span>
        <input
          value={session.note}
          maxLength={200}
          onChange={(e) => send({ type: 'saveNote', studyId: session.id, note: e.target.value })}
          placeholder="仅写学习进度，便签会在首页展示"
        />
      </label>
      <div className="row">
        <button
          onClick={() => {
            save()
            launch('break', 1, undefined, { name: '安静短休' })
          }}
        >
          安静短休 1 分钟
        </button>
        <button
          className="secondary"
          onClick={() => {
            save()
            navigate('/rest/breathe', { state: { studyId: session.id } })
          }}
        >
          呼吸引导
        </button>
        {reason && (
          <button className="secondary" onClick={save}>
            只记下压力
          </button>
        )}
        <button
          className={styles.link}
          onClick={() => {
            save()
            send({ type: 'endStudy', studyId: session.id })
            navigate('/today', { state: { completedStudy: session.id } })
          }}
        >
          今天先到这里
        </button>
      </div>
      {saved && <p role="status">已保存到本机，可在压力记录中管理。</p>}
    </div>
  )
}
export function StudyTools({ session }: { session?: StudySession }) {
  const { state, send } = useApp()
  const [open, setOpen] = useState(false)
  return (
    <section className={study.surface} aria-label="学习与放松">
      <div className={styles.tools}>
        <Link to="/study/usage">
          <ChartNoAxesColumn />
          使用回顾
        </Link>
        {session && (
          <button aria-expanded={open} onClick={() => setOpen(!open)}>
            <HeartHandshake />
            压力有点大
          </button>
        )}
        <Link to="/study/stretch">
          <PersonStanding />
          肩颈放松
        </Link>
      </div>
      {session && open && <Pressure session={session} />}
      {state.stress.length > 0 && (
        <details className={styles.private}>
          <summary>
            <LockKeyhole size={15} /> 我的压力记录 · {state.stress.length} 条
          </summary>
          <p>原因只保存在本机。勾选后，首页仅在记录当天显示概括状态。</p>
          {state.stress.map((row) => (
            <article key={row.id}>
              <small>
                {dayKey(row.createdAt)} {timeOf(row.createdAt)}
              </small>
              <strong>{row.reason}</strong>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={row.shared}
                  onChange={(e) =>
                    send({ type: 'shareStress', id: row.id, shared: e.target.checked })
                  }
                />
                首页展示状态
              </label>
              <ConfirmButton
                label="删除压力记录"
                message="只删除这次压力记录，学习进度与放松记录会保留。"
                confirm={() => send({ type: 'deleteStress', id: row.id })}
              />
            </article>
          ))}
        </details>
      )}
    </section>
  )
}
