import type {
  AvatarPort,
  Clock,
  ContextPort,
  CounterPort,
  CounterEvent,
  ContextHint,
} from '../ports'

export const systemClock: Clock = { now: () => Date.now() }
export const noAvatar: AvatarPort = { mount: () => ({ update() {}, dispose() {} }) }
export class ManualContext implements ContextPort {
  constructor(private readonly current: () => ContextHint | null) {}
  async read(now: number, signal: AbortSignal) {
    const hint = this.current()
    return !signal.aborted && hint && hint.expiresAt > now ? hint : null
  }
}
export class ManualCounter implements CounterPort {
  private send?: (event: CounterEvent) => void
  async start(_id: string, emit: (event: CounterEvent) => void, signal: AbortSignal) {
    this.stop()
    if (signal.aborted) return
    this.send = emit
    signal.addEventListener(
      'abort',
      () => {
        if (this.send === emit) this.stop()
      },
      { once: true },
    )
    emit({ type: 'status', state: 'ready' })
  }
  input(count: number) {
    if (Number.isSafeInteger(count) && count >= 0)
      this.send?.({ type: 'sample', count, source: 'manual' })
  }
  stop() {
    this.send = undefined
  }
}
