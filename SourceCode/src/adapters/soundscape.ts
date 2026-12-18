import type { SoundPlan } from '../domain/model'

// Locally synthesized mono loop. Blend a short lead-in with the tail for a continuous seam.
export function texture(scene: SoundPlan['scene'], rate = 24000) {
  const length = rate * 14,
    overlap = Math.floor(rate / 4)
  const samples = new Float32Array(length + overlap)
  let slow = 0,
    fast = 0,
    gust = 0,
    drop = 0,
    angle = 0,
    pitch = 0
  let seed = 13273
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < samples.length; i++) {
    const noise = random() * 2 - 1
    slow += 0.025 * (noise - slow)
    fast += 0.32 * (noise - fast)
    gust += 0.00008 * (noise - gust)
    if (scene === '雨声') {
      if (random() < 18 / rate) {
        drop = 0.035 + random() * 0.11
        pitch = ((850 + random() * 1700) * 2 * Math.PI) / rate
        angle = 0
      }
      angle += pitch
      samples[i] = 0.26 * fast + 0.07 * noise + drop * Math.sin(angle)
      drop *= 0.992
    } else if (scene === '风声') {
      const swell = 0.7 + 0.19 * Math.sin((i * 1.6) / rate) + 0.11 * Math.sin((i * 0.61) / rate)
      samples[i] = (1.55 * slow + 0.045 * fast) * swell * (1 + Math.min(0.5, Math.abs(gust) * 35))
    } else samples[i] = noise * 0.19
  }
  for (let i = 0; i < overlap; i++) {
    const fraction = i / overlap
    samples[length + i] = samples[length + i]! * (1 - fraction) + samples[i]! * fraction
  }
  return samples.slice(overlap)
}
export function level(plan: SoundPlan, now: number) {
  const remaining = Math.max(0, (plan.until - now) / 1000)
  const fade = plan.preview ? 1 : plan.fade
  if (!remaining || plan.muted) return 0
  return (plan.volume / 100) * (fade ? Math.min(1, remaining / fade) : 1)
}

// Both the Web Audio clock and the wall clock bound playback. A suspended tab may miss JS timers.
export class Soundscape {
  private context?: AudioContext
  private source?: AudioBufferSourceNode
  private gain?: GainNode
  private generation = 0
  private plan?: SoundPlan
  private timeout?: number
  stop() {
    this.generation++
    window.clearTimeout(this.timeout)
    if (this.source) {
      this.source.onended = null
      this.source.stop()
      this.source.disconnect()
    }
    this.gain?.disconnect()
    this.gain = undefined
    this.source = undefined
    this.plan = undefined
    if (this.context) this.context.onstatechange = null
  }
  dispose() {
    this.stop()
    void this.context?.close().catch(() => {})
    this.context = undefined
  }
  tune(plan: SoundPlan, now: number) {
    this.plan = plan
    const gain = this.gain?.gain
    if (!this.context || !gain) return
    const t = this.context.currentTime
    const left = Math.max(0, (plan.until - now) / 1000)
    const fade = plan.preview ? 1 : plan.fade
    const value = level(plan, now)
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(value, t)
    if (left > fade) gain.setValueAtTime(value, t + left - fade)
    if (fade) gain.linearRampToValueAtTime(0, t + left)
  }
  async play(
    plan: SoundPlan,
    now: () => number,
    change: (status: 'playing' | 'blocked' | 'ended') => void,
  ) {
    this.stop()
    const key = this.generation
    this.plan = plan
    const finish = (status: 'blocked' | 'ended') => {
      if (key !== this.generation) return
      this.stop()
      change(status)
    }
    if (plan.until <= now()) {
      finish('ended')
      return
    }
    try {
      const ctx = (this.context ??= new AudioContext())
      this.timeout = window.setTimeout(() => finish('blocked'), 2500)
      await ctx.resume()
      if (key !== this.generation) return
      window.clearTimeout(this.timeout)
      if (ctx.state !== 'running') {
        finish('blocked')
        return
      }
      const bufferData = texture(plan.scene)
      const buffer = ctx.createBuffer(1, bufferData.length, 24000)
      buffer.copyToChannel(bufferData, 0)
      const remaining = (plan.until - now()) / 1000
      if (remaining <= 0) {
        finish('ended')
        return
      }
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      this.source = source
      this.gain = gain
      source.buffer = buffer
      source.loop = true
      source.connect(gain)
      gain.connect(ctx.destination)
      this.tune(this.plan, now())
      source.onended = () => finish('ended')
      ctx.onstatechange = () => {
        if (ctx.state !== 'running') finish('blocked')
      }
      source.start()
      source.stop(ctx.currentTime + remaining)
      change('playing')
    } catch {
      finish('blocked')
    }
  }
}
