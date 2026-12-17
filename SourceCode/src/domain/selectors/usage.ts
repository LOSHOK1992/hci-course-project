import type { Snapshot, Span } from '../model'
import { campusTime, timerText } from '../time'
import { dayMs } from './progress'
import { unverifiedReturns, walkConflict } from './index'

export function readingIssue(s: Snapshot, start: number, end: number, now: number) {
  if (![start, end].every(Number.isSafeInteger) || start < 0 || end <= start)
    return '结束时间应晚于开始时间。'
  if (end > now) return '只能补记已经结束的阅读。'
  if (end - start > dayMs) return '请按不超过 24 小时的时段分别补记。'
  if (s.readings.some((r) => r.start < end && start < r.end))
    return '与已有纸质阅读重叠，请核对时段。'
  if (
    walkConflict(s, start, end, now) ||
    s.activities.some(
      (a) => a.status !== 'confirmed' && a.startedAt !== null && a.startedAt < end,
    ) ||
    s.sleep.some((r) => r.asleepAt < end && start < r.awakeAt)
  )
    return '与已记录的活动或睡眠重叠，请核对时段。'
}

type Range = { start: number; end: number }
type Kind = 'study' | 'visible' | 'away' | 'reading' | 'rest' | 'unknown'
type Item = Range & { kind: Kind; detail: string; readingId?: string }

function total(intervals: Range[]) {
  let end = 0,
    ms = 0
  for (const span of intervals.sort((a, b) => a.start - b.start)) {
    ms += Math.max(0, span.end - Math.max(end, span.start))
    end = Math.max(end, span.end)
  }
  return Math.floor(ms / 1000)
}

export function usageDay(s: Snapshot, date: string, now: number) {
  const midnight = campusTime(date + 'T00:00')
  const until = Math.min(midnight + dayMs, now)
  const items: Item[] = []
  function add(kind: Kind, span: Span, detail: string, readingId?: string) {
    const start = Math.max(midnight, span.start),
      end = Math.min(until, span.end ?? now)
    if (end > start) items.push({ kind, start, end, detail, readingId })
  }
  for (const task of s.studies)
    for (const span of task.runningSpans)
      add('study', span, task.title + ' · 应用计时，已确认的步行另行扣减。')
  for (const span of s.studyViews)
    add('visible', span, '页面可见事件 · 只计入本应用学习页可见时长。')
  for (const span of s.studyAway)
    add('away', span, '离开学习页或切入后台 · 不计入页面可见时长，不推断是否在学习。')
  for (const r of s.readings)
    add('reading', r, '本人补记 · 仅增加与学习计时不重叠的部分，不改变可见时长。', r.id)
  for (const r of unverifiedReturns(s))
    add(
      'unknown',
      { start: r.hiddenAt, end: r.returnedAt },
      '离开期间经过提醒时间，尚未核实。未扣减学习计时。',
    )
  let deduct = 0
  for (const b of s.breaks) {
    if (b.confirmedAt === null) continue
    const span = { start: b.windowStart, end: b.windowEnd }
    if (b.mode === 'pause') add('rest', span, '已确认的学习间歇 · 学习暂停期间不计时。')
    else {
      const duration = b.deductSec ?? 0
      // Exact walking times are unknown. Allocate confirmed seconds across midnight by window overlap.
      const end = b.windowEnd ?? now
      const through = (at: number) =>
        Math.floor(
          duration *
            Math.max(0, Math.min(1, (at - b.windowStart) / Math.max(1, end - b.windowStart))),
        )
      const seconds = through(until) - through(midnight)
      deduct += seconds
      add(
        'rest',
        span,
        b.deductSec === null
          ? '本人确认起身，时长待补，未扣减。'
          : '本人确认的离开区间 · 当日扣减步行 ' + timerText(seconds) + '，跨日按区间比例分配。',
      )
    }
  }
  const timed = items.filter((i) => i.kind === 'study')
  const views = items.filter((i) => i.kind === 'visible')
  const timer = Math.max(0, total(timed) - deduct)
  const extra = total([...timed, ...items.filter((i) => i.kind === 'reading')]) - total(timed)
  const visible = views.length || items.some((i) => i.kind === 'away') ? total(views) : null
  return {
    midnight,
    items: items.sort((a, b) => a.start - b.start),
    timer,
    extra,
    learning: timer + extra,
    visible,
  }
}
