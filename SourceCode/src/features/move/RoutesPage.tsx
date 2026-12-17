import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  Clock3,
  Footprints,
  MapPin,
  MapPinned,
  NotebookPen,
  CornerDownLeft,
} from 'lucide-react'
import { useApp, useNow } from '../../app/state'
import { campusRoute, type CampusRoute } from '../../domain/model'
import { dayKey, timeOf } from '../../domain/time'
import { currentStudy, currentActivity } from '../../domain/selectors'
import {
  examples,
  verifiedRoutes,
  fromLandmark,
  planWalk,
  routeLabel,
} from '../../domain/selectors/routes'
import { useLaunch } from '../../ui/useLaunch'
import { ConfirmButton, Ongoing } from '../../ui/common'
import { CampusHeader } from '../../ui/Campus'
import { BeforeFeeling } from '../../ui/Feedback'
import campus from '../../ui/Campus.module.css'
import styles from './Explore.module.css'

function FieldNotes({ today, choose }: { today: string; choose: (r: CampusRoute) => void }) {
  const { send, state } = useApp()
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  return (
    <details className={styles.notes}>
      <summary>
        <NotebookPen size={18} />
        录入实走路线 · 本机 {state.routes.length} 条
      </summary>
      <p>
        请填写本人实走核对的单程路线。终点也是原路返回时的折返点。只保存在这台设备，不会补记运动。
      </p>
      <form
        className={styles.fields}
        onChange={() => {
          setError('')
          setSaved(false)
        }}
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget
          const data = new FormData(form)
          const via = String(data.get('via'))
            .split(/[，,、]/)
            .map((name) => name.trim())
            .filter(Boolean)
          const result = campusRoute.safeParse({
            stops: [data.get('from'), ...via, data.get('to')],
            minutes: Number(data.get('minutes')),
            checkedOn: data.get('date'),
          })
          if (!result.success || !result.data.checkedOn || result.data.checkedOn > today) {
            setError('请核对日期和时长，最多填写三个途经地标，每个地标限 16 字且不能重复。')
            return
          }
          send({ type: 'saveRoute', route: result.data })
          choose(result.data)
          form.reset()
          setSaved(true)
        }}
      >
        <label>
          实走起点
          <input name="from" required maxLength={16} />
        </label>
        <label>
          实走终点
          <input name="to" required maxLength={16} />
        </label>
        <label className={styles.full}>
          途经地标（选填）
          <input name="via" placeholder="按经过顺序用逗号分隔" />
        </label>
        <label>
          单程用时（分钟）
          <input name="minutes" type="number" min={1} max={90} required />
        </label>
        <label>
          实走日期
          <input type="date" name="date" max={today} required />
        </label>
        <label className={styles.check}>
          <input type="checkbox" required />
          我已实走并核对以上信息
        </label>
        {error && (
          <p role="alert" className={styles.full}>
            {error}
          </p>
        )}
        <button className={styles.full}>保存实走路线</button>
      </form>
      {saved && <p role="status">已保存。可在上方选择本机路线。</p>}
      {state.routes.map((r) => (
        <div key={r.id} className={styles.line}>
          <button className="secondary" onClick={() => choose(r)}>
            {routeLabel(r)} · {r.minutes} 分钟 · {r.checkedOn}
          </button>
          <ConfirmButton
            label="移除路线"
            message="已保存的步行记录和时长会保留。"
            confirm={() => {
              send({ type: 'removeRoute', id: r.id })
              setSaved(false)
            }}
          />
        </div>
      ))}
    </details>
  )
}

function Trail({ route, roundTrip }: { route: CampusRoute; roundTrip: boolean }) {
  const stops = route.stops
  const points = stops.map((_, i) =>
    [36 + (288 * i) / (stops.length - 1), i % 2 === 0 ? 83 : 52].join(','),
  )
  return (
    <figure className={styles.map}>
      <svg
        viewBox="0 0 360 130"
        role="img"
        aria-label={'路线示意 · ' + routeLabel(route) + (roundTrip ? ' · 原路返回' : '')}
      >
        <path d="M0 12Q62 52 158 14T360 20V0H0Z" fill="#d5ead3" />
        <path d="M0 91Q105 72 175 105T360 87V130H0Z" fill="#bde4ec" />
        <path
          d="M11 107h38m80 6h22m121 1h35"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <g fill="#f1c882" stroke="#aa6b38" strokeWidth="1.4">
          <path d="M26 43V20h34v23ZM21 20l22-12 22 12Z" />
          <path d="M34 27v9m9-9v9m9-9v9" strokeWidth="4" />
        </g>
        {[94, 112, 261, 316, 332].map((x, i) => (
          <g key={x} transform={'translate(' + x + ',' + (i % 2 ? 17 : 24) + ')'}>
            <path d="M0 0v14" stroke="#916c4f" strokeWidth="3" />
            <circle r="10" fill={i % 2 ? '#8dc795' : '#66ac90'} />
          </g>
        ))}
        <polyline
          points={points.join(' ')}
          stroke="#fff"
          strokeWidth="14"
          strokeLinejoin="round"
          fill="none"
        />
        <polyline
          points={points.join(' ')}
          stroke="#18735b"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="7 7"
          fill="none"
        />
        {points.map((pt, i) => (
          <g key={pt} transform={'translate(' + pt + ')'}>
            <circle
              r="14"
              fill={i === points.length - 1 ? '#a84d21' : '#176e5c'}
              stroke="white"
              strokeWidth="3"
            />
            <text y="5" textAnchor="middle" fontSize="14" fontWeight="bold" fill="white">
              {i + 1}
            </text>
            <text
              y="32"
              fontSize="12"
              fontWeight="600"
              textAnchor="middle"
              stroke="#f0f7ed"
              strokeWidth="4"
              paintOrder="stroke"
              fill="#174d42"
            >
              {stops[i]!.length > 5 ? stops[i]!.slice(0, 4) + '…' : stops[i]}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>南理工 · 路线示意，仅表示地标顺序</figcaption>
      <ol>
        {stops.map((stop, i) => (
          <li key={stop}>
            <b>{i + 1}</b>
            {stop}
            {roundTrip && i === stops.length - 1 ? '（折返点）' : ''}
          </li>
        ))}
        {roundTrip && (
          <li>
            <CornerDownLeft size={17} />
            原路返回{stops[0]}
          </li>
        )}
      </ol>
    </figure>
  )
}
function eta(now: number, minutes: number) {
  const then = now + minutes * 60000
  return (dayKey(then) === dayKey(now) ? '' : '次日 ') + timeOf(then)
}
export default function RoutesPage() {
  const { state, minutes, place } = useApp()
  const { state: origin } = useLocation()
  const now = useNow()
  const launch = useLaunch()
  const study = currentStudy(state)
  const [demo, setDemo] = useState(false)
  const routes = demo ? examples : [...state.routes, ...verifiedRoutes]
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [via, setVia] = useState('')
  const [budget, setBudget] = useState(String(minutes ?? 10))
  const [roundTrip, setRoundTrip] = useState(true)
  const [before, setBefore] = useState<string | undefined>(origin?.before)
  const available = Number(budget)
  const valid = Number.isInteger(available) && available >= 1 && available <= 180
  const starts = [...new Set(routes.flatMap((r) => [r.stops[0]!, r.stops.at(-1)!]))]
  const start = starts.includes(from) ? from : (starts[0] ?? '')
  const options = fromLandmark(routes, start)
  const ends = [...new Set(options.map((r) => r.stops.at(-1)!))]
  const end = ends.includes(to) ? to : (ends[0] ?? '')
  const places = [
    ...new Set(options.filter((r) => r.stops.at(-1) === end).flatMap((r) => r.stops.slice(1, -1))),
  ]
  const selected = places.includes(via) ? via : ''
  const { match, alternative } = planWalk(routes, {
    start,
    end,
    via: selected,
    available,
    roundTrip,
  })
  function select(r: CampusRoute) {
    setFrom(r.stops[0]!)
    setTo(r.stops.at(-1)!)
    setVia(r.stops.length > 2 ? r.stops[1]! : '')
  }
  const duration = match ? match.minutes * (roundTrip ? 2 : 1) : 0
  function walk(route?: CampusRoute) {
    if (!valid) return
    launch('walk', route ? duration : available, before, {
      name: route ? (demo ? '演示 · ' : '校园步行 · ') + start + ' → ' + end : '自由步行',
      route: route ? { ...route, roundTrip } : undefined,
      suggestionId: origin?.place === place ? origin?.suggestionId : undefined,
    })
  }
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className={campus.page}>
      <CampusHeader title="校园步行" now={now} />
      <Link className={styles.back} to={study ? '/study/' + study.id : '/move'}>
        <ArrowLeft size={17} />
        {study ? '返回学习' : '返回运动'}
      </Link>
      {currentActivity(state) ? (
        <Ongoing />
      ) : (
        <>
          <section className={styles.card} aria-label="校园步行选路">
            <div className={styles.line}>
              <h2>
                <MapPinned size={21} />
                课间能走多远？
              </h2>
              <small>手选地标 · 无需定位</small>
            </div>
            {examples.length > 0 && (
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={demo}
                  onChange={(e) => {
                    setDemo(e.target.checked)
                    setFrom('')
                    setTo('')
                    setVia('')
                  }}
                />
                内部预览 · 使用未核实示例
              </label>
            )}
            {demo && (
              <p className={styles.notice}>
                路线及分钟数仅供演示，不能作为实地指引。确认保存的实际运动会计入本机统计。
              </p>
            )}
            <div className={styles.fields}>
              {!!routes.length && (
                <>
                  <label>
                    起点
                    <select
                      value={start}
                      onChange={(e) => {
                        setFrom(e.target.value)
                        setTo('')
                        setVia('')
                      }}
                    >
                      {starts.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    终点
                    <select
                      value={end}
                      onChange={(e) => {
                        setTo(e.target.value)
                        setVia('')
                      }}
                    >
                      {ends.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    途经点
                    <select value={selected} onChange={(e) => setVia(e.target.value)}>
                      <option value="">不限</option>
                      {places.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                可用时间（分钟）
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </label>
              {!!routes.length && (
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={roundTrip}
                    onChange={(e) => setRoundTrip(e.target.checked)}
                  />
                  原路返回
                </label>
              )}
            </div>
            {!valid ? (
              <p role="alert">请填写 1 至 180 之间的整数分钟。</p>
            ) : !routes.length ? (
              <p>暂无已核实路线。可以先自由步行，实走后在下方录入路线。</p>
            ) : match ? (
              <div className={styles.preview}>
                <Trail route={match} roundTrip={roundTrip} />
                <div className={styles.estimate} aria-live="polite">
                  <small>
                    <Clock3 size={16} />
                    {roundTrip ? '往返' : '单程'}预计
                  </small>
                  <strong>{duration} 分钟</strong>
                  <p>
                    {roundTrip ? '预计折返 ' : '预计到达 '}
                    {eta(now, match.minutes)}
                    {roundTrip && ' · 返回 ' + eta(now, duration)}
                  </p>
                  <small>
                    {match.checkedOn ? '实走核对于 ' + match.checkedOn : '示例用时 · 未实走核对'}
                  </small>
                </div>
              </div>
            ) : (
              <div role="status" className={styles.notice}>
                <p>当前时间内没有匹配的路线。可以调整条件或直接自由步行。</p>
                {alternative && (
                  <button className="secondary" onClick={() => select(alternative)}>
                    改走 {routeLabel(alternative)} · {alternative.minutes * (roundTrip ? 2 : 1)}{' '}
                    分钟
                  </button>
                )}
              </div>
            )}
            <BeforeFeeling value={before} onChange={setBefore} />
            {study && <p>开始步行后学习保持暂停，保存后返回原任务。</p>}
            <div className={styles.paths}>
              {valid && match && (
                <button onClick={() => walk(match)}>
                  <Footprints size={19} />
                  开始步行
                </button>
              )}
              <button className="secondary" disabled={!valid} onClick={() => walk()}>
                <MapPin size={18} />
                自由步行
              </button>
            </div>
          </section>
          <FieldNotes
            today={dayKey(now)}
            choose={(r) => {
              setDemo(false)
              select(r)
              setBudget(String(r.minutes * (roundTrip ? 2 : 1)))
            }}
          />
        </>
      )}
    </div>
  )
}
