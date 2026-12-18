import { expect, test, type Page } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
const html = (p: Page) => p.locator('html')
const hand = (p: Page, position: string) =>
  p.evaluate((pos) => {
    document.documentElement.dataset.hand = pos
  }, position)
async function tracked(page: Page) {
  await fakeCamera(page)
  // Replace only the landmark model. Keep the camera adapter, clock and counter.
  await page.route('**/src/adapters/vision.ts*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: "export async function openVision(){return {detect(){const pos=document.documentElement.dataset.hand;return pos==='lost'?[]:Array.from({length:17},(_,i)=>({x:i%2?0.72:0.28,y:i===16&&pos==='up'?0.2:i>=15?0.7:0.45,visibility:1}))},close(){}}}",
    }),
  )
  await page.goto('/#/move')
  await page.goto('/#/move/reach')
  await expect(html(page)).not.toHaveAttribute('data-calls')
  await calibrate(page)
}
async function calibrate(page: Page) {
  await click(page, '开启体感')
  await expect(html(page)).toHaveAttribute('data-audio', 'false')
  await expect(page.getByText(/试抬右手/)).toBeVisible()
  await hand(page, 'up')
  await expect(button(page, '准备好了')).toBeEnabled()
  await hand(page, 'down')
  await click(page, '准备好了')
  await expect(page.getByText(/即将开始/)).toBeVisible()
  await expect(page.getByText(/抬起右手/)).toBeVisible({ timeout: 9000 })
}
test('M03 模拟手腕完成动作、半次丢失、保持、回位、核对和按体感筛选', async ({ page: p }) => {
  test.setTimeout(50000)
  await tracked(p)
  const prompt = p.getByRole('status').filter({ hasText: /已触达/ })
  const stats = p.getByRole('region', { name: '体感取景' })
  await hand(p, 'up')
  await expect(prompt).toBeVisible()
  await hand(p, 'lost')
  await expect(p.getByText(/暂时看不清/)).toBeVisible()
  await hand(p, 'down')
  await expect(p.getByText(/抬起右手/)).toBeVisible()
  await expect(stats).toContainText('0 次')
  for (let i = 1; i <= 3; i++) {
    await hand(p, 'up')
    await expect(prompt).toBeVisible()
    await expect(stats).toContainText(i - 1 + ' 次')
    await hand(p, 'down')
    await expect(stats).toContainText(i + ' 次')
  }
  await click(p, '结束运动')
  await expect(html(p)).toHaveAttribute('data-stopped', '1')
  await expect(p.getByLabel('动作次数')).toHaveValue('3')
  await click(p, '减少一次')
  await click(p, '保存记录')
  await p.getByRole('navigation').getByText('运动', { exact: true }).click()
  await p.getByText('运动回顾', { exact: true }).click()
  await click(p, '体感 · 抬手触达')
  const summary = p.getByRole('region', { name: '当日运动明细' })
  await expect(summary).toContainText('动作 2 次')
  await expect(summary).toContainText('摄像头识别后确认 · 本人修正')
  await p.reload()
  await expect(summary.getByRole('link')).toHaveCount(1)
})
test('M03 切后台关闭相机，回来仅计时仍是一条活动，丢弃不写入运动记录', async ({ page: p }) => {
  await tracked(p)
  await hand(p, 'up')
  await expect(p.getByText(/已触达，放回/)).toBeVisible()
  await hand(p, 'down')
  await expect(p.getByRole('region', { name: '体感取景' })).toContainText('1 次')
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(html(p)).toHaveAttribute('data-stopped', '1')
  await expect(html(p)).toHaveAttribute('data-calls', '1')
  await click(p, '继续仅计时')
  await click(p, '结束运动')
  await expect(p.getByLabel('动作次数')).toHaveValue('1')
  await click(p, '放弃记录')
  await expect(p.getByText('培养一个习惯', { exact: true })).toBeVisible()
  await expect(p.getByRole('link', { name: /体感 · 抬手触达/ })).toHaveCount(0)
})
test('M03 重新开启接着计数，刷新后相机保持关闭，未确认次数不落盘', async ({ page: p }) => {
  test.setTimeout(50000)
  await tracked(p)
  const stats = p.getByRole('region', { name: '体感取景' })
  for (let n = 1; n <= 2; n++) {
    await hand(p, 'up')
    await expect(p.getByText(/已触达，放回/)).toBeVisible()
    await hand(p, 'down')
    await expect(stats.getByText(n + ' 次', { exact: true })).toBeVisible()
    if (n === 1) {
      await click(p, '暂停')
      await expect(html(p)).toHaveAttribute('data-stopped', '1')
      await calibrate(p)
    }
  }
  await p.reload()
  await expect(stats).toContainText('运动已暂停')
  await expect(html(p)).not.toHaveAttribute('data-calls')
  await click(p, '结束运动')
  await expect(p.getByLabel('动作次数')).toHaveValue('')
})
test('M03 拒绝授权可以仅计时，无需再次申请相机权限', async ({ page: p }) => {
  await fakeCamera(p, 'denied')
  await p.goto('/#/move/reach')
  await click(p, '开启体感')
  await expect(p.getByText(/未获得摄像头权限/)).toBeVisible()
  await click(p, '仅计时')
  await expect(p.getByRole('timer')).toBeVisible()
  await expect(html(p)).toHaveAttribute('data-calls', '1')
  await click(p, '结束运动')
  await expect(p.getByLabel('动作次数')).toHaveValue('')
})
test('M03 离开后才批准授权，迟到的视频轨道也会停止', async ({ page: p }) => {
  await fakeCamera(p, 'delayed')
  await p.goto('/#/move/reach')
  await click(p, '开启体感')
  await expect(html(p)).toHaveAttribute('data-calls', '1')
  await p.getByRole('link', { name: '返回运动' }).click()
  await p.evaluate(() => window.dispatchEvent(new Event('approve')))
  await expect(html(p)).toHaveAttribute('data-stopped', '1')
})
test('M03 模型不可用时停止全部轨道并允许重试或计时', async ({ page: p }) => {
  await fakeCamera(p)
  await p.route('**/src/adapters/vision.ts*', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: 'export async function openVision(){throw Error()}',
    }),
  )
  await p.goto('/#/move/reach')
  await click(p, '开启体感')
  await expect(p.getByText(/相机或模型不可用/)).toBeVisible()
  await expect(html(p)).toHaveAttribute('data-stopped', '1')
  await expect(button(p, '开启体感')).toBeEnabled()
  await expect(button(p, '仅计时')).toBeEnabled()
})

test('旧版抬手触达可用手机运动传感器估算次数并记录识别来源', async ({ page: p }) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, 'DeviceMotionEvent', {
      configurable: true,
      value: class FakeDeviceMotionEvent extends Event {},
    })
  })
  await p.goto('/#/move/reach')
  await click(p, '手机传感器')
  await click(p, '开启手机体感计数')

  const emitMotion = (beta: number) =>
    p.evaluate((rotation) => {
      const event = new Event('devicemotion')
      Object.defineProperties(event, {
        rotationRate: { value: { alpha: 0, beta: rotation, gamma: 0 } },
        acceleration: { value: { x: 0, y: 0, z: 0 } },
      })
      window.dispatchEvent(event)
    }, beta)
  await emitMotion(50)
  await emitMotion(0)
  await p.waitForTimeout(350)
  await emitMotion(50)
  await expect(p.getByRole('region', { name: '体感取景' })).toContainText('1 次')
  await click(p, '结束运动')
  await expect(p.getByText('手机传感器识别 1 次')).toBeVisible()
  await click(p, '保存记录')
  await p.getByRole('navigation').getByText('运动', { exact: true }).click()
  await p.getByText('运动回顾', { exact: true }).click()
  await click(p, '体感 · 抬手触达')
  await expect(p.getByRole('region', { name: '当日运动明细' })).toContainText(
    '手机运动传感器识别后确认',
  )
})
