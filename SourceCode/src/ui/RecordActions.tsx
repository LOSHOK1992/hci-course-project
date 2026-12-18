import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../app/state'
import type { Activity, SleepRecord } from '../domain/model'
import { timerText } from '../domain/time'
import { isMove, durationInfo } from '../domain/selectors'
import { ConfirmButton, labels } from './common'

export function activitySource(a: Activity) {
  const { original, timed, changed } = durationInfo(a)
  const duration =
    a.actualSec === null
      ? '时长待补'
      : '时长 · ' +
        (timed ? '应用计时' : '本人填写') +
        (changed
          ? (original === null ? '' : '（原计时 ' + timerText(original) + '）') + ' · 本人修正'
          : '')
  const count =
    a.count === null
      ? ''
      : ' / 次数 · ' +
        a.count +
        ' 次 · ' +
        ((a.countSource ?? a.source) === 'pose'
          ? '摄像头识别后确认'
          : a.countSource === 'sensor'
            ? '手机运动传感器识别后确认'
            : '本人填写') +
        (a.countCorrected ? ' · 本人修正' : '')
  const round = a.challenge
    ? ' · 挑战目标 ' + a.challenge.target + ' 次 · 间隔 ' + a.challenge.pauseSec + ' 秒'
    : ''
  return duration + count + round
}

export function useRecordReturn() {
  const navigate = useNavigate()
  const { state } = useLocation()
  return (id: string, action: 'updated' | 'deleted') =>
    navigate(
      state?.panel === 'habits' || state?.panel === 'weekly'
        ? '/today/' + state.panel + (state.search || '')
        : state?.panel === 'movementReview'
          ? '/move/review' + (state.search || '')
          : state?.panel === 'rhythm'
            ? '/rest/rhythm' + (state.search || '')
            : state?.panel === 'trends'
              ? '/today/trends' + (state.search || '')
              : state?.panel === 'goal'
                ? '/move'
                : state?.panel === 'archive'
                  ? '/settings'
                  : '/today',
      {
        replace: true,
        state: { panel: state?.panel ?? 'recent', recordId: id, action },
      },
    )
}

export function DeleteRecord({ record }: { record: Activity | SleepRecord }) {
  const { state, send } = useApp()
  const back = useRecordReturn()
  const sleep = !('kind' in record)
  const interval = !sleep && state.breaks.find((b) => b.id === record.breakId)
  const shared =
    interval &&
    state.activities.some(
      (a) => a.id !== record.id && a.breakId === interval.id && a.status === 'confirmed',
    )
  const impact = interval
    ? shared
      ? '同一间歇还有其他活动，间歇次数不变。'
      : interval.mode === 'backfill'
        ? '将撤回这次补记，恢复之前扣减的学习时长。'
        : '这次学习间歇将不再计入汇总。'
    : ''
  return (
    <ConfirmButton
      label="删除记录"
      message={
        '将删除这条' +
        (sleep ? '睡眠' : labels[record.kind]) +
        '记录及关联感受。' +
        impact +
        (!sleep && isMove(record) ? '运动汇总会同步更新。' : '') +
        '刷新或再次修改数据前可撤销。'
      }
      confirm={() => {
        send({ type: 'deleteRecord', id: record.id, kind: sleep ? 'sleep' : 'activity' })
        back(record.id, 'deleted')
      }}
    />
  )
}
