import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, Footprints, Pause, Play, ShieldCheck } from 'lucide-react'
import { useApp } from '../../app/state'
import type { Activity } from '../../domain/model'
import type { ExercisePosePort, PhoneMotionPort } from '../../ports'
import type { VideoExercise } from '../../domain/exerciseRecognition'
import styles from './ExerciseRecognition.module.css'

export type RecognitionMode = 'steps' | VideoExercise
export type RecognitionSource = 'sensor' | 'pose'

export function recognitionMode(activity: Activity): RecognitionMode | undefined {
  if (activity.kind === 'walk' || activity.kind === 'run') return 'steps'
  return activity.exercise
}

function modeLabel(mode: RecognitionMode) {
  if (mode === 'steps') return { title: '手机传感器 · 步数估算', unit: '步' }
  if (mode === 'squat') return { title: '视频识别 · 深蹲', unit: '次' }
  return { title: '视频识别 · 开合跳', unit: '次' }
}

export function ExerciseRecognition({
  mode,
  active,
  count,
  onCount,
  onStart,
}: {
  mode: RecognitionMode
  active: boolean
  count?: number
  onCount: (count: number) => void
  onStart: (source: RecognitionSource) => void
}) {
  const { services } = useApp()
  const [status, setStatus] = useState<'idle' | 'starting' | 'running' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const motion = useRef<PhoneMotionPort | null>(null)
  const pose = useRef<{ counter: ExercisePosePort; controller: AbortController } | null>(null)
  const label = modeLabel(mode)

  const stop = useCallback((update = true) => {
    const currentMotion = motion.current
    motion.current = null
    currentMotion?.stop()
    const currentPose = pose.current
    pose.current = null
    currentPose?.controller.abort()
    currentPose?.counter.stop()
    if (update) {
      setStatus('idle')
      setMessage('')
    }
  }, [])

  useEffect(() => {
    if (!active) stop()
    return () => stop(false)
  }, [active, stop])

  async function startSensor() {
    if (!active || status === 'starting' || status === 'running') return
    setStatus('starting')
    setMessage('')
    const current = services.phoneMotion()
    motion.current = current
    const offset = count ?? 0
    try {
      const result = await current.start((next) => onCount(offset + next), 'steps')
      if (motion.current !== current) {
        current.stop()
        return
      }
      if (result !== 'started') {
        motion.current = null
        current.stop()
        setStatus('error')
        setMessage(
          result === 'insecure'
            ? '手机传感器需要在 HTTPS 或本机安全连接中使用。'
            : result === 'unsupported'
              ? '当前浏览器不支持手机运动传感器。'
              : result === 'denied'
                ? '未获得手机传感器权限，请在浏览器设置中允许后重试。'
                : '传感器识别已取消。',
        )
        return
      }
      onStart('sensor')
      setStatus('running')
      setMessage('识别中；步数为手机运动信号估算值。')
    } catch {
      if (motion.current === current) {
        motion.current = null
        current.stop()
        setStatus('error')
        setMessage('手机传感器启动失败，请检查权限后重试。')
      }
    }
  }

  function startVideo() {
    if (
      mode === 'steps' ||
      !active ||
      !video.current ||
      status === 'starting' ||
      status === 'running'
    )
      return
    setStatus('starting')
    setMessage('正在开启摄像头并加载识别模型…')
    const controller = new AbortController()
    const counter = services.exerciseCounter(video.current, mode)
    pose.current = { counter, controller }
    const offset = count ?? 0
    const updateStatus = (next: 'ready' | 'denied' | 'unavailable') => {
      if (controller.signal.aborted) return
      if (next === 'ready') {
        onStart('pose')
        setStatus('running')
        setMessage('识别中；请让全身保持在画面内。')
      } else {
        pose.current = null
        setStatus('error')
        setMessage(
          next === 'denied'
            ? '未获得摄像头权限，请在浏览器设置中允许后重试。'
            : '摄像头或识别模型不可用，请检查安全连接和设备占用。',
        )
      }
    }
    void counter
      .start(
        controller.signal,
        (next) => onCount(offset + next),
        updateStatus,
      )
      .catch(() => {
        if (!controller.signal.aborted) {
          pose.current = null
          counter.stop()
          setStatus('error')
          setMessage('动作识别启动失败，请检查摄像头权限后重试。')
        }
      })
  }

  const start = mode === 'steps' ? startSensor : startVideo
  return (
    <section className={styles.recognition} aria-label="自动动作识别">
      <div className={styles.heading}>
        <div>
          <h2>{label.title}</h2>
          <p>
            {mode === 'steps'
              ? '用陀螺仪与加速度计估算步数，不读取定位。'
              : '用摄像头关键点自动识别动作次数，不录制或保存画面。'}
          </p>
        </div>
        <strong className={styles.count} role="status" aria-live="polite">
          {count ?? 0} <span>{label.unit}</span>
        </strong>
      </div>
      {mode === 'steps' ? (
        <div className={styles.sensorVisual} aria-hidden="true">
          <Footprints size={30} />
          <span>{status === 'running' ? '正在识别步伐' : '等待开启传感器'}</span>
        </div>
      ) : (
        <div className={styles.viewport} data-active={status === 'running'}>
          <video ref={video} playsInline muted aria-label="动作识别取景画面" />
          {status !== 'running' && (
            <span>
              <Camera size={24} />
              请固定手机并确保全身入镜
            </span>
          )}
        </div>
      )}
      {message && (
        <p className={status === 'error' ? styles.error : styles.message} role="status">
          {message}
        </p>
      )}
      {!active && <p className={styles.message}>计时暂停时识别会关闭，继续运动后可重新开启。</p>}
      {active && (
        <button
          className={styles.toggle}
          type="button"
          disabled={status === 'starting'}
          onClick={() => (status === 'running' ? stop() : start())}
        >
          {status === 'running' ? <Pause size={18} /> : <Play size={18} />}
          {status === 'running'
            ? '暂停识别'
            : status === 'starting'
              ? '正在开启…'
              : mode === 'steps'
                ? '开启陀螺仪步数识别'
                : '开启视频动作识别'}
        </button>
      )}
      <small className={styles.privacy}>
        <ShieldCheck size={17} />
        {mode === 'steps'
          ? '手机携带位置和步幅会影响估算精度；暂停运动时可关闭识别。'
          : '仅在本机分析画面。光线充足、正对镜头并完整入镜时识别更准确。'}
      </small>
    </section>
  )
}
