import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, Plus, Undo2, X } from 'lucide-react'
import { useApp } from '../../app/state'
import { dailySummary, isMove } from '../../domain/selectors'
import type { Activity } from '../../domain/model'
import { dayKey, timeOf, timerText } from '../../domain/time'
import { labels } from '../../ui/common'
import { activitySource } from '../../ui/RecordActions'
import styles from './Today.module.css'

type Summary = ReturnType<typeof dailySummary>
const headings = { breaks: '学习间歇', movement: '运动时长', sleep: '昨夜睡眠' }
type Panel = keyof typeof headings

export function UnverifiedBreaks({ intervals }: { intervals: Summary['unverified'] }) {
  if (!intervals.length) return null
  return (
    <p>
      另有 {intervals.length} 段离屏时间未核实，未计入间歇，也未扣减学习时长。
      {intervals.map(({ id, hiddenAt, returnedAt }) => (
        <span key={id}>
          {' '}
          {dayKey(hiddenAt).slice(5)} {timeOf(hiddenAt)} –{' '}
          {dayKey(hiddenAt) !== dayKey(returnedAt) && dayKey(returnedAt).slice(5) + ' '}
          {timeOf(returnedAt)}
        </span>
      ))}
    </p>
  )
}

export function UndoNotice() {
  const { undoDelete, dismissUndo } = useApp()
  if (!undoDelete) return null
  return (
    <div role="status" className={styles.undo}>
      <span>
        已删除<small>刷新或再次修改前可撤销</small>
      </span>
      <button onClick={undoDelete}>
        <Undo2 size={16} />
        撤销删除
      </button>
      <button aria-label="关闭撤销提示" onClick={dismissUndo}>
        <X size={16} />
      </button>
    </div>
  )
}

function ActivityRow({ activity: a, panel }: { activity: Activity; panel: Panel }) {
  const { state } = useApp()
  const interval = state.breaks.find((b) => b.id === a.breakId)
  const study = interval && state.studies.find((s) => s.id === interval.studyId)
  const after = state.checkIns.find((c) => c.activityId === a.id && c.phase === 'after')
  const module = isMove(a) ? 'move' : a.kind === 'nap' ? 'rest' : 'study'
  return (
    <div className={styles.item}>
      <b>
        {labels[a.kind]} · {a.actualSec === null ? '时长待补' : timerText(a.actualSec)}
      </b>
      <p>
        {timeOf(a.startedAt ?? interval?.windowStart ?? a.createdAt)} –{' '}
        {timeOf(a.endedAt ?? interval?.windowEnd ?? a.createdAt)} · {activitySource(a)}
      </p>
      {study && panel !== 'breaks' && <p>关联学习 · {study.title}</p>}
      {after && <p>结束后 · {after.answer}</p>}
      <Link state={{ panel }} to={'/' + module + '/records/' + a.id}>
        查看与修改
      </Link>
    </div>
  )
}

function Details({ panel, summary, now }: { panel: Panel; summary: Summary; now: number }) {
  const { state } = useApp()
  const day = dayKey(now)
  return (
    <section
      className={styles.breaks}
      aria-label={panel === 'sleep' ? '睡眠明细' : '今日' + headings[panel]}
    >
      <h3>
        {day} · {headings[panel]}
      </h3>
      {panel === 'breaks' && (
        <>
          <UnverifiedBreaks intervals={summary.unverified} />
          {!summary.breakCount && !summary.unverified.length && (
            <p>
              {summary.breakKnown ? '今天已结束的学习没有记录间歇。' : '还没有学习间歇记录。'}{' '}
              <Link to="/study">前往学习</Link>
            </p>
          )}
          {summary.breaks.map((b) => (
            <article key={b.id}>
              <b>{state.studies.find((s) => s.id === b.studyId)?.title ?? '学习任务'}</b>
              <p>
                {dayKey(b.windowStart)} · {timeOf(b.windowStart)} 开始
                {b.mode === 'backfill' ? ' · 返回后补记' : ''}
              </p>
              {state.activities
                .filter((a) => a.breakId === b.id && a.status === 'confirmed')
                .map((a) => (
                  <ActivityRow key={a.id} panel={panel} activity={a} />
                ))}
            </article>
          ))}
        </>
      )}
      {panel === 'movement' && (
        <>
          {!summary.movement.length && (
            <p>
              今天还没有运动记录。<Link to="/move">去运动或补记步行</Link>
            </p>
          )}
          {summary.movement.length > 0 && (
            <p>
              {summary.movement.some((a) => a.actualSec !== null)
                ? '合计 ' + timerText(summary.moveSec)
                : '时长待补'}
              {summary.movement.some((a) => a.actualSec === null) && ' · 待补时长未计入'}
            </p>
          )}
          {summary.movement.map((a) => (
            <ActivityRow key={a.id} panel={panel} activity={a} />
          ))}
        </>
      )}
      {panel === 'sleep' && (
        <>
          <p>按醒来日期汇总，不含午休。</p>
          {!summary.sleep.length && (
            <Link state={{ panel }} to="/sleep">
              补记昨晚
            </Link>
          )}
          {summary.sleep.map((s) => (
            <div key={s.id} className={styles.item}>
              <b>
                {timerText((s.awakeAt - s.asleepAt) / 1000)} · 本人填写
                {s.revision > 1 && ' · 本人修正'}
              </b>
              <p>
                {dayKey(s.asleepAt).slice(5)} {timeOf(s.asleepAt)} – {dayKey(s.awakeAt).slice(5)}{' '}
                {timeOf(s.awakeAt)}
              </p>
              <Link state={{ panel }} to={'/sleep?id=' + s.id}>
                查看与修改
              </Link>
            </div>
          ))}
        </>
      )}
    </section>
  )
}

export function Footprints({ summary, now }: { summary: Summary; now: number }) {
  const { state: origin } = useLocation()
  const initial = origin?.panel as Panel | undefined
  const [expanded, setExpanded] = useState<Panel | undefined>(
    initial && initial in headings ? initial : undefined,
  )
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (initial && initial in headings)
      panel.current?.querySelector('h2')?.scrollIntoView?.({ block: 'start' })
  }, [initial])
  const minutes = Math.floor(summary.sleepSec / 60)
  const pending = <span className={styles.pending}>待记录</span>
  const known = summary.movement.some((a) => a.actualSec !== null)
  const values = {
    breaks: summary.breakKnown ? (
      <span>
        {summary.breakCount > 0 && <span className={styles.bloom} aria-hidden="true" />}
        <strong>{summary.breakCount}</strong> 次
      </span>
    ) : (
      pending
    ),
    movement: known ? (
      <span>
        {summary.moveSec > 0 && summary.moveSec < 60 ? (
          <>
            <strong>{summary.moveSec}</strong> 秒
          </>
        ) : (
          <>
            <strong>{Math.round(summary.moveSec / 60)}</strong> 分钟
          </>
        )}
      </span>
    ) : (
      pending
    ),
    sleep: summary.sleep.length ? (
      <span className={styles.sleep}>
        <strong>{Math.floor(minutes / 60)}</strong>小时<strong>{minutes % 60}</strong>分
      </span>
    ) : (
      pending
    ),
  }
  return (
    <section className={styles.box} ref={panel}>
      <div className={styles.bar}>
        <h2>今天的足迹</h2>
        <Link className={styles.add} to="/today/trends">
          健康趋势
        </Link>
        <Link className={styles.add} to="/sleep">
          <Plus size={15} />
          补记睡眠
        </Link>
      </div>
      <div className={styles.stats}>
        {(Object.keys(headings) as Panel[]).map((key) => (
          <button
            key={key}
            aria-expanded={expanded === key}
            onClick={() => setExpanded(expanded === key ? undefined : key)}
          >
            {values[key]}
            <small>
              {headings[key]}
              <ChevronDown size={13} aria-hidden="true" />
            </small>
            {key === 'breaks' && summary.unverified.length > 0 && (
              <small>{summary.unverified.length} 段未核实</small>
            )}
          </button>
        ))}
      </div>
      {expanded && (
        <>
          {origin?.action === 'updated' && expanded === initial && (
            <p role="status" className={styles.updated}>
              已更新 · {headings[expanded]}
            </p>
          )}
          <Details panel={expanded} summary={summary} now={now} />
        </>
      )}
    </section>
  )
}
