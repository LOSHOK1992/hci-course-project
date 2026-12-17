import type { Span } from './model'

export function elapsedMs(spans: Span[], now: number) {
  return spans.reduce((ms, s) => ms + Math.max(0, (s.end ?? now) - s.start), 0)
}
export function elapsed(spans: Span[], now: number) {
  return Math.floor(elapsedMs(spans, now) / 1000)
}
export function closeSpan(spans: Span[], now: number) {
  const span = spans.at(-1)
  if (span?.end === null) span.end = Math.max(now, span.start)
}
export function timerText(total: number) {
  const sec = Math.max(0, Math.floor(total))
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
const zone = { timeZone: 'Asia/Shanghai' }
const date = new Intl.DateTimeFormat('sv-SE', {
  ...zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const clock = new Intl.DateTimeFormat('en-GB', {
  ...zone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export const dayKey = (ms: number) => date.format(ms)
export const timeOf = (ms: number) => clock.format(ms)
export const localInput = (ms: number) => dayKey(ms) + 'T' + timeOf(ms)
export const campusTime = (value: string) => Date.parse(value + ':00+08:00')
export const dayTitle = (ms: number) =>
  new Intl.DateTimeFormat('zh-CN', {
    ...zone,
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(ms)
