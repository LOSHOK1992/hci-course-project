import type { Page } from '@playwright/test'

// A browser-generated video track, never a physical camera.
export async function fakeCamera(page: Page, mode: 'stream' | 'delayed' | 'denied' = 'stream') {
  await page.addInitScript((mode) => {
    let calls = 0
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        async getUserMedia(constraints: MediaStreamConstraints) {
          const root = document.documentElement
          root.dataset.calls = String(++calls)
          root.dataset.audio = String(constraints.audio)
          if (mode === 'denied') throw new DOMException('blocked', 'NotAllowedError')
          if (mode === 'delayed')
            await new Promise((resolve) =>
              window.addEventListener('approve', resolve, { once: true }),
            )
          const canvas = document.createElement('canvas')
          canvas.width = 320
          canvas.height = 240
          const stream = canvas.captureStream(20)
          const track = stream.getTracks()[0]!
          const ctx = canvas.getContext('2d')!
          const draw = () => {
            if (track.readyState === 'ended') return
            ctx.fillStyle = 'green'
            ctx.fillRect(0, 0, 320, 240)
            requestAnimationFrame(draw)
          }
          draw()
          const stop = track.stop.bind(track)
          track.stop = () => {
            stop()
            root.dataset.stopped = String(calls)
          }
          return stream
        },
      },
    })
  }, mode)
}
