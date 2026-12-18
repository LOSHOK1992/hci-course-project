import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ChartColumn,
  MapPinned,
  Check,
  ChevronRight,
  Clock3,
  History,
  Play,
  RefreshCw,
  Timer,
  Undo2,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import {
  currentActivity,
  currentStudy,
  dailySummary,
  isMove,
  pendingSwitch,
  prefersQuiet,
  walkIssue,
  mergeWalk,
} from '../../domain/selectors'
import { timeConflict } from '../../domain/selectors/conflicts'
import { ConflictLink } from '../../ui/ConflictLink'
import { campusTime, localInput, timeOf, timerText } from '../../domain/time'
import { ConfirmButton, labels, Ongoing, placeNames } from '../../ui/common'
import { useLaunch } from '../../ui/useLaunch'
import { WeeklyGoal } from './WeeklyGoal'
import explore from './Explore.module.css'
import { Lake } from './Lake'
import styles from './Move.module.css'
import { BeforeFeeling, SwitchNote } from '../../ui/Feedback'

export type Sport = 'walk' | 'run' | 'ball' | 'other'
type ExerciseId = 'walk' | 'run' | 'squat' | 'jumping-jack'
type ExerciseKind = 'walk' | 'run' | 'other'
type Idea = {
  name: string
  space: '座位' | '一臂' | '开阔场地'
  silent: boolean
  posture: string
  recognition: string
}
function idea(
  name: string,
  space: Idea['space'],
  silent = true,
  recognition = '陀螺仪与加速度计估算步数，不读取定位',
): Idea {
  return { name, space, silent, recognition, posture: space === '座位' ? '坐姿' : '站姿' }
}
const exercises: { id: ExerciseId; label: string; kind: ExerciseKind; method: string }[] = [
  { id: 'walk', label: '步行', kind: 'walk', method: '陀螺仪识步' },
  { id: 'run', label: '跑步', kind: 'run', method: '陀螺仪识步' },
  { id: 'squat', label: '深蹲', kind: 'other', method: '视频识别次数' },
  { id: 'jumping-jack', label: '开合跳', kind: 'other', method: '视频识别次数' },
]
const ideas = {
  walk: ['顺路走一段', '去接杯水再回来', '沿林荫道走一走', '去紫霞湖边散散步'].map((name) =>
    idea(name, '开阔场地'),
  ),
  run: ['去操场慢跑', '绕跑道轻松跑一段'].map((name) =>
    idea(name, '开阔场地', false),
  ),
  squat: [idea('深蹲', '一臂', true, '摄像头识别深蹲次数')],
  'jumping-jack': [
    idea('开合跳', '一臂', false, '摄像头识别开合跳次数'),
  ],
}

function exerciseForKind(kind: string | undefined): ExerciseId {
  if (kind === 'run') return 'run'
  if (kind === 'other' || kind === 'ball') return 'squat'
  return 'walk'
}

function Setup({ onWalk, quiet }: { onWalk: () => void; quiet: boolean }) {
  const { place, state } = useApp()
  const launch = useLaunch()
  const [picked, setPicked] = useState<ExerciseId>()
  const location = useLocation()
  const [before, setBefore] = useState<string | undefined>(location.state?.before)
  const requestedExercise = new URLSearchParams(location.search).get('exercise')
  const presetExercise: ExerciseId | undefined =
    requestedExercise === 'walk' ||
    requestedExercise === 'run' ||
    requestedExercise === 'squat' ||
    requestedExercise === 'jumping-jack'
      ? requestedExercise
      : undefined
  useEffect(() => {
    setPicked(presetExercise)
  }, [location.search, presetExercise])
  const next = pendingSwitch(state, place, useNow())
  const [index, setIndex] = useState(0)
  const suggested = location.state?.place === place ? location.state : undefined
  const [minutes, setMinutes] = useState(String(suggested?.minutes ?? 5))
  const [custom, setCustom] = useState(![3, 5, 10].includes(Number(minutes)))
  const exerciseId =
    picked ??
    presetExercise ??
    (suggested
      ? exerciseForKind(suggested.suggestedKind)
      : next && next.kind !== 'break'
        ? exerciseForKind(next.kind)
        : quiet
          ? 'squat'
          : 'walk')
  const exercise = exercises.find((item) => item.id === exerciseId)!
  const kind = exercise.kind
  const indoor = place && place !== 'outdoor'
  const [silent, setSilent] = useState<boolean>()
  const [posture, setPosture] = useState('')
  const [space, setSpace] = useState('')
  const [customName, setName] = useState('')
  const quietOnly = silent ?? quiet
  const matches = ideas[exerciseId].filter(
    (v) =>
      (!quietOnly || v.silent) &&
      (!posture || posture === v.posture) &&
      (!space || space === v.space),
  )
  const canWalk = (!posture || posture === '站姿') && (!space || space === '开阔场地')
  const choice = matches.length ? matches[index % matches.length] : undefined
  const tip =
    exerciseId === 'walk' && indoor
      ? '轻声走到室外再开始。'
      : exerciseId === 'run'
        ? '到室外跑道再开始计时。'
        : ''
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        if (choice)
          launch(kind, Number(minutes), before, {
            suggestionId: suggested?.suggestionId,
            name: kind === 'other' && customName.trim() ? customName.trim() : choice.name,
            exercise:
              exerciseId === 'squat' || exerciseId === 'jumping-jack' ? exerciseId : undefined,
          })
      }}
    >
      {next && !suggested?.override && <SwitchNote place={place} />}
      <div className={styles.fields}>
        <div className={styles.field} role="group" aria-label="运动方式">
          <b>运动方式</b>
          <div className={styles.sports}>
            {exercises.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={exerciseId === item.id}
                onClick={() => {
                  setPicked(item.id)
                  setIndex(0)
                }}
              >
                {item.label}
                <small>{item.method}</small>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="minutes">
            <Timer size={18} />
            计划时长（分钟）
          </label>
          <div className={styles.duration}>
            {[3, 5, 10].map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={!custom && Number(minutes) === m}
                onClick={() => {
                  setCustom(false)
                  setMinutes(String(m))
                }}
              >
                {m}
              </button>
            ))}
            <input
              id="minutes"
              name="minutes"
              type="number"
              inputMode="numeric"
              min="1"
              max="360"
              placeholder="自定义"
              required={custom}
              value={custom ? minutes : ''}
              onChange={(e) => {
                setCustom(true)
                setMinutes(e.target.value)
              }}
            />
          </div>
        </div>
      </div>
      <details className={styles.filters}>
        <summary>
          活动条件 ·{' '}
          {[quietOnly ? '安静' : '声音不限', posture || '姿势不限', space || '空间不限'].join(
            ' / ',
          )}
        </summary>
        <div className={styles.fields}>
          <label>
            姿势
            <select
              value={posture}
              onChange={(e) => {
                setPosture(e.target.value)
                setIndex(0)
              }}
            >
              <option value="">不限</option>
              <option>坐姿</option>
              <option>站姿</option>
            </select>
          </label>
          <label>
            可用空间
            <select
              value={space}
              onChange={(e) => {
                setSpace(e.target.value)
                setIndex(0)
              }}
            >
              <option value="">不限</option>
              <option>座位</option>
              <option>一臂</option>
              <option>开阔场地</option>
            </select>
          </label>
        </div>
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={quietOnly}
            onChange={(e) => {
              setSilent(e.target.checked)
              setIndex(0)
            }}
          />
          只看安静活动
        </label>
      </details>
      {choice ? (
        <div className={styles.idea}>
          <div aria-live="polite">
            <b>{choice.name}</b>
            <p>
              {place && placeNames[place] + ' · '}
              {minutes || '待选'} 分钟 · {choice.posture} · {choice.space}
              {choice.silent ? ' · 安静' : ''}。
              <br />
              记录方式：{choice.recognition}
              {tip && '。' + tip}
            </p>
          </div>
          <button disabled={matches.length === 1} type="button" onClick={() => setIndex(index + 1)}>
            <RefreshCw size={15} />
            换一个
          </button>
        </div>
      ) : (
        <div className={styles.idea} role="status">
          <div>
            <b>没有符合条件的活动</b>
            <p>
              {kind === 'other'
                ? '选择座位时请用坐姿，一臂空间可选站姿。'
                : '这类活动需要站姿和开阔场地。'}
              {quietOnly && (kind === 'run' || exerciseId === 'jumping-jack')
                ? '如需安静，可改选步行或深蹲。'
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSilent(false)
              setPosture('')
              setSpace('')
              setIndex(0)
            }}
          >
            放宽条件
          </button>
        </div>
      )}
      {kind === 'other' && (
        <label>
          自定义名称（选填）
          <input
            value={customName}
            maxLength={60}
            placeholder={choice?.name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      )}
      {kind !== 'walk' && canWalk && (
        <button
          type="button"
          className={styles.link}
          onClick={(e) => {
            if (e.currentTarget.form?.reportValidity())
              launch('walk', Number(minutes), before, {
                name: '顺路走走',
                suggestionId: suggested?.suggestionId,
              })
          }}
        >
          顺路走走 · {minutes || '待选'} 分钟
        </button>
      )}
      <BeforeFeeling value={before} onChange={setBefore} />
      <div className={styles.bottom}>
        <button type="button" className={styles.link} onClick={onWalk}>
          <History size={17} />
          刚刚走过
        </button>
        <button className={styles.start} disabled={!choice}>
          <Play size={18} fill="currentColor" />
          开始运动
        </button>
      </div>
      {currentStudy(state) && <p>运动期间不计学习时长，结束后回到原任务。</p>}
    </form>
  )
}

function WalkForm({ now, back }: { now: number; back: () => void }) {
  const { state, send, place } = useApp()
  const navigate = useNavigate()
  const origin = useLocation().state
  const requested = campusTime(origin?.date + 'T12:00')
  const initialEnd = Number.isFinite(requested) && requested < now ? requested : now
  const [from, setFrom] = useState(() => localInput(initialEnd - 300000))
  const [to, setTo] = useState(() => localInput(initialEnd))
  const finish = (feedbackId: string) =>
    origin?.panel === 'trends'
      ? navigate('/today/trends' + origin.search, { replace: true, state: { feedbackId } })
      : navigate('/today', { state: { feedbackId } })
  const start = campusTime(from)
  const end = campusTime(to)
  const issue = walkIssue(state, start, end, now)
  const conflict = issue ? timeConflict(state, start, end, now) : undefined
  const merged = conflict && mergeWalk(state, start, end, now)
  const period = (from: number, to: number) =>
    localInput(from).replace('T', ' ') + ' – ' + localInput(to).replace('T', ' ')
  const study =
    !conflict &&
    end > start &&
    end <= now &&
    state.studies.find((v) =>
      v.runningSpans.some((span) => span.start < end && start < (span.end ?? now)),
    )
  const span = study && study.runningSpans.find((v) => v.start < end && start < (v.end ?? now))
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault()
        if (issue) return
        const id = send({ type: 'logWalk', start, end, place })
        finish('a-' + id)
      }}
    >
      <div className={styles.fields}>
        <label>
          开始时间
          <input
            type="datetime-local"
            required
            max={localInput(now)}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          结束时间
          <input
            type="datetime-local"
            required
            max={localInput(now)}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      {issue ? (
        <div>
          <p role="alert">{issue}</p>
          {conflict && <ConflictLink conflict={conflict} />}
          {study && span && (
            <p>
              {study.title} · {period(span.start, span.end ?? now)}
            </p>
          )}
          {merged && (
            <ConfirmButton
              label="合并步行"
              message={
                '保留原记录和感受，合并为 ' +
                period(merged.from, merged.to) +
                '，共 ' +
                timerText((merged.to - merged.from) / 1000) +
                '。重叠时间只计算一次。'
              }
              confirm={() => {
                send({ type: 'logWalk', start, end, place, mergeId: merged.row.id })
                finish(merged.row.id)
              }}
            />
          )}
        </div>
      ) : (
        <p role="status">步行 {(end - start) / 60000} 分钟，将计入结束当天的运动时长。</p>
      )}
      <div className={styles.bottom}>
        <button className={styles.link} type="button" onClick={back}>
          <Undo2 size={16} />
          返回计时设置
        </button>
        <button className={styles.start} disabled={!!issue}>
          <Check size={18} />
          保存步行
        </button>
      </div>
    </form>
  )
}

function TodayMoves({ now }: { now: number }) {
  const { state } = useApp()
  const { movement, moveSec } = dailySummary(state, now)
  movement.sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt))
  if (!movement.length) return null
  return (
    <section className={styles.card}>
      <div className={styles.line}>
        <h2>
          <Clock3 size={18} />
          今日运动
        </h2>
        <b>{movement.some((a) => a.actualSec !== null) ? timerText(moveSec) : '时长待补'}</b>
      </div>
      {movement.map((a) => (
        <Link key={a.id} className={styles.line} to={'/records/' + a.id}>
          <span>
            {timeOf(a.endedAt ?? a.createdAt)} · {labels[a.kind]}
            {a.name && ' · ' + a.name}
          </span>
          <span>
            {a.actualSec === null ? '补时长' : timerText(a.actualSec)} <ChevronRight size={16} />
          </span>
        </Link>
      ))}
    </section>
  )
}

export function Move() {
  const { state, place } = useApp()
  const now = useNow()
  const origin = useLocation().state
  const [log, setLog] = useState(origin?.panel === 'trends')
  const active = currentActivity(state)
  if (active?.kind === 'reach') return <Navigate replace to="/move/reach" />
  if (active && isMove(active)) return <Navigate replace to={'/move/' + active.id} />
  const quiet = place === 'dorm' || prefersQuiet(state, place, now)
  const heading = active
    ? '先回到当前活动'
    : log
      ? '补记刚才的步行'
      : quiet
        ? '安静地动一动'
        : '出发，动一动！'
  return (
    <Lake now={now} heading={heading}>
      {active ? (
        <Ongoing />
      ) : (
        <>
          {!log && (
            <div className={explore.paths}>
              <Link to="/move?exercise=squat" className={explore.squat}>
                <Timer size={22} />
                <span>
                  <b>深蹲</b>
                  <small>视频识别次数</small>
                </span>
              </Link>
              <Link to="/move?exercise=jumping-jack" className={explore.jumpingJack}>
                <Play size={22} />
                <span>
                  <b>开合跳</b>
                  <small>视频识别次数</small>
                </span>
              </Link>
              <Link to="/move/routes" state={origin}>
                <MapPinned size={22} />
                <span>
                  <b>校园步行</b>
                  <small>按时间选路线</small>
                </span>
              </Link>
              <Link to="/move/review">
                <ChartColumn size={22} />
                <span>
                  <b>运动回顾</b>
                  <small>查看周月记录</small>
                </span>
              </Link>
            </div>
          )}
          {log ? (
            <WalkForm now={now} back={() => setLog(false)} />
          ) : (
            <Setup quiet={quiet} onWalk={() => setLog(true)} />
          )}
          <Ongoing />
          {!log && (
            <>
              <WeeklyGoal now={now} />
              <TodayMoves now={now} />
            </>
          )}
        </>
      )}
    </Lake>
  )
}
