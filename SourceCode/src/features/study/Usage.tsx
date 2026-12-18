import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { timeConflict } from '../../domain/selectors/conflicts'
import { ConflictLink } from '../../ui/ConflictLink'
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Monitor, NotebookPen } from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { dayKey, campusTime, localInput, timeOf, timerText } from '../../domain/time'
import { dayMs } from '../../domain/selectors/progress'
import { usageDay, readingIssue } from '../../domain/selectors/usage'
import { CampusHeader } from '../../ui/Campus'
import { ConfirmButton } from '../../ui/common'
import campus from '../../ui/Campus.module.css'
import study from './Study.module.css'
import styles from './Tools.module.css'

const labels = {
  study: '学习计时',
  reading: '纸质阅读',
  rest: '确认间歇',
  unknown: '未核实',
  visible: '学习页可见',
  away: '学习页不可见',
}
type Kind = keyof typeof labels
const kinds = Object.keys(labels) as Kind[]

function Reading({
  date,
  now,
  recordId,
  finish,
}: {
  date: string
  now: number
  recordId?: string
  finish: (date: string) => void
}) {
  const { state, send } = useApp()
  const record = state.readings.find((r) => r.id === recordId)
  const last = Math.min(campusTime(date + 'T20:00'), now)
  const [from, setFrom] = useState(() => localInput(record?.start ?? last - 1800000))
  const [to, setTo] = useState(() => localInput(record?.end ?? last))
  const [saved, setSaved] = useState(false)
  const start = campusTime(from),
    end = campusTime(to)
  const error =
    readingIssue(state, start, end, now, recordId) ??
    (!record && dayKey(start) !== date && dayKey(end - 1) !== date
      ? '请填写包含所选日期的阅读时段。'
      : undefined)
  const conflict = error ? timeConflict(state, start, end, now, recordId) : undefined
  return (
    <section className={study.surface}>
      <h2>
        <NotebookPen size={20} />
        {record ? '修改纸质阅读' : '补记纸质阅读'}
      </h2>
      <p>只补入未计时的部分，不改变任务计时器和屏幕记录。</p>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault()
          if (!error) {
            send({ type: 'logReading', start, end, recordId })
            if (record) finish(dayKey(start))
            else setSaved(true)
          }
        }}
      >
        <label>
          阅读开始
          <input
            type="datetime-local"
            required
            max={localInput(now)}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              setSaved(false)
            }}
          />
        </label>
        <label>
          阅读结束
          <input
            type="datetime-local"
            required
            max={localInput(now)}
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setSaved(false)
            }}
          />
        </label>
        <button disabled={!!error}>{record ? '保存阅读更正' : '保存阅读'}</button>
        {record && (
          <button type="button" className="secondary" onClick={() => finish(date)}>
            取消修改
          </button>
        )}
      </form>
      {saved && state.readings.some((r) => r.start === start && r.end === end) ? (
        <p role="status">阅读已补记，可在时间带中核对或删除。</p>
      ) : (
        error && (
          <div role="alert">
            {error}
            {conflict && <ConflictLink conflict={conflict} />}
          </div>
        )
      )}
    </section>
  )
}

export function Usage() {
  const { state, send } = useApp()
  const now = useNow()
  const today = dayKey(now)
  const [query, setQuery] = useSearchParams()
  const editing = state.readings.find((r) => r.id === query.get('reading'))
  const [picked, setPicked] = useState('')
  const date = editing ? dayKey(editing.start) : picked || today
  const [screen, setScreen] = useState(false)
  const [selected, select] = useState<string>()
  const day = usageDay(state, date, now)
  const rows = screen
    ? day.items.filter((r) => r.kind === 'visible' || r.kind === 'away')
    : day.items.filter((r) => r.kind !== 'visible' && r.kind !== 'away')
  const key = (item: (typeof rows)[number]) => item.kind + item.start
  const current = rows.find((r) => key(r) === selected)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [editing?.id])
  function change(value: string) {
    if (value && value <= today && value >= '1970-01-02') {
      setPicked(value)
      if (editing) setQuery({}, { replace: true })
      select(undefined)
    }
  }
  function range(item: (typeof rows)[number]) {
    return (
      timeOf(item.start) + ' – ' + (item.end === day.midnight + dayMs ? '24:00' : timeOf(item.end))
    )
  }
  return (
    <div className={campus.page}>
      <CampusHeader title="使用回顾" now={now} />
      <Link to="/study" className={styles.back}>
        <ArrowLeft size={17} />
        返回学习
      </Link>
      {editing && (
        <Reading key={editing.id} recordId={editing.id} date={date} now={now} finish={change} />
      )}
      <section className={study.surface}>
        <div className={styles.date}>
          <button
            className="secondary"
            aria-label="前一天"
            disabled={date <= '1970-01-02'}
            onClick={() => change(dayKey(day.midnight - dayMs))}
          >
            <ChevronLeft />
          </button>
          <input
            type="date"
            aria-label="回顾日期"
            min="1970-01-02"
            max={today}
            value={date}
            onChange={(e) => change(e.target.value)}
          />
          <button
            className="secondary"
            aria-label="后一天"
            disabled={date >= today}
            onClick={() => change(dayKey(day.midnight + dayMs))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className={styles.metrics}>
          <button
            aria-pressed={!screen}
            onClick={() => {
              setScreen(false)
              select(undefined)
            }}
          >
            <BookOpen size={19} />
            学习计时<strong>{timerText(day.learning)}</strong>
          </button>
          <button
            aria-pressed={screen}
            onClick={() => {
              setScreen(true)
              select(undefined)
            }}
          >
            <Monitor size={19} />
            学习页可见<strong>{day.visible === null ? '未知' : timerText(day.visible)}</strong>
          </button>
        </div>
        <p>
          {screen
            ? '只记录本应用学习页可见的时间，其他应用的使用情况未知。'
            : '净计时 ' +
              timerText(day.timer) +
              ' ＋ 补记新增 ' +
              timerText(day.extra) +
              '。阅读重叠部分只计一次。'}
        </p>
        <div className={styles.bands} role="group" aria-label="当日时间带">
          <div className={styles.scale}>
            {['0时', '6时', '12时', '18时', '24时'].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          {kinds
            .filter((kind) => rows.some((r) => r.kind === kind))
            .map((kind) => (
              <div key={kind} data-band={kind} className={styles.band}>
                <small>{labels[kind]}</small>
                <div>
                  {rows
                    .filter((r) => r.kind === kind)
                    .map((item) => (
                      <button
                        key={key(item)}
                        title={range(item)}
                        aria-label={labels[kind] + ' ' + range(item)}
                        aria-pressed={current === item}
                        onClick={() => select(key(item))}
                        style={{
                          left: (100 * (item.start - day.midnight)) / dayMs + '%',
                          width: (100 * (item.end - item.start)) / dayMs + '%',
                        }}
                      />
                    ))}
                </div>
              </div>
            ))}
        </div>
        {!rows.length ? (
          <p>{screen ? '这天没有页面观测数据。' : '这天还没有学习记录，可以补记纸质阅读。'}</p>
        ) : (
          <p>点时间带或下方时段查看来源。空白处没有记录。</p>
        )}
        {current && (
          <div className={styles.info} role="status">
            <b>
              {labels[current.kind]} · {range(current)}
            </b>
            <p>{current.detail}</p>
            {current.readingId && (
              <Link to={'?reading=' + encodeURIComponent(current.readingId)}>修改阅读时段</Link>
            )}
            {current.readingId && (
              <ConfirmButton
                label="删除阅读"
                message="移除这条纸质阅读补记，原始计时和页面记录保持不变。"
                confirm={() => {
                  send({ type: 'deleteReading', id: current.readingId! })
                  if (editing?.id === current.readingId) setQuery({}, { replace: true })
                  select(undefined)
                }}
              />
            )}
          </div>
        )}
        <div className={styles.list}>
          {rows.map((item) => (
            <button
              key={key(item)}
              data-band={item.kind}
              aria-pressed={current === item}
              onClick={() => select(key(item))}
            >
              <span>{labels[item.kind]}</span>
              <span>{range(item)}</span>
              <b>{timerText((item.end - item.start) / 1000)}</b>
            </button>
          ))}
        </div>
        {screen && state.viewTrackingSince !== undefined && (
          <small>本机从 {dayKey(state.viewTrackingSince)} 开始记录学习页可见时段。</small>
        )}
      </section>
      {!editing && <Reading key={date} date={date} now={now} finish={change} />}
    </div>
  )
}
