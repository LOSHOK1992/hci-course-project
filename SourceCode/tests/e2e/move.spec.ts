import { expect, test } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-17T16:00:00+08:00') })
  await page.goto('/#/move')
})
test('运动按场景推荐、保留时长，刷新后暂停、继续和保存', async ({ page }) => {
  await expect(page.locator('svg[data-pose=moving]')).toBeVisible()
  await page.getByLabel('选择场景').selectOption('library')
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByLabel('图书馆优先安静活动').check()
  await page.getByRole('navigation').getByText('运动', { exact: true }).click()
  const modes = page.getByRole('group', { name: '运动方式' })
  await expect(modes.getByRole('button')).toHaveCount(4)
  await expect(modes.getByRole('button', { name: '深蹲' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('记录方式：摄像头识别深蹲次数')).toBeVisible()
  await page.getByLabel('计划时长').fill('8')
  await page.getByLabel('选择场景').selectOption('outdoor')
  await modes.getByRole('button', { name: '跑步' }).click()
  await expect(page.getByText('记录方式：陀螺仪与加速度计估算步数，不读取定位')).toBeVisible()
  await expect(page.getByLabel('计划时长')).toHaveValue('8')
  await page.getByText('开始运动').click()
  await expect(page.getByText('计划 8 分钟')).toBeVisible()
  await page.clock.fastForward(60000)
  await page.getByRole('button', { name: '暂停', exact: true }).click()
  const elapsed = await page.getByRole('timer').textContent()
  await page.reload()
  await page.clock.fastForward(60000)
  await expect(page.getByRole('timer')).toHaveText(elapsed!)
  await page.getByRole('button', { name: '继续', exact: true }).click()
  await page.clock.fastForward(420000)
  await expect(page.getByText('已达计划，可继续运动')).toBeVisible()
  await page.getByText('结束运动').click()
  await page.getByLabel('实际时长').fill('462')
  await page.getByText('保存记录').click()
  await expect(page).toHaveURL(/#\/today$/)
  await expect(page.getByRole('link', { name: /跑步/ })).toContainText('00:07:42')
  await page.getByRole('navigation').getByText('运动').click()
  await expect(page.getByRole('link', { name: /跑步/ })).toContainText('00:07:42')
})

test('快捷运动选择器打开对应识别模式，并从活动页开启自动识别', async ({ page }) => {
  await page.getByRole('link', { name: '深蹲 视频识别次数' }).click()
  const modes = page.getByRole('group', { name: '运动方式' })
  await expect(modes.getByRole('button', { name: '深蹲' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: '抬手触达' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '体感挑战' })).toHaveCount(0)
  await page.getByRole('button', { name: '开始运动' }).click()
  await expect(page).toHaveURL(/#\/move\/a-/)
  await expect(page.getByRole('region', { name: '自动动作识别' })).toContainText('视频识别 · 深蹲')
  await expect(page.getByRole('button', { name: '开启视频动作识别' })).toBeVisible()
  await page.getByRole('button', { name: '结束运动' }).click()
  await expect(page.getByText('未开启动作识别，本次只记录运动时长，不生成动作次数。')).toBeVisible()
  await expect(page.getByLabel('动作次数')).toHaveCount(0)
})

test('步行可用手机陀螺仪与加速度信号自动计步并保存识别次数', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'DeviceMotionEvent', {
      configurable: true,
      value: class FakeDeviceMotionEvent extends Event {
        static requestPermission(): Promise<'granted'> {
          return Promise.resolve('granted')
        }
      },
    })
  })
  await page.reload()
  await page.goto('/#/move?exercise=walk')
  await page.getByRole('button', { name: '开始运动' }).click()
  await page.getByRole('button', { name: '开启陀螺仪步数识别' }).click()
  const emitMotion = async (beta: number, at: number) =>
    page.evaluate(
      ({ rotation, timestamp }) => {
        const event = new Event('devicemotion')
        Object.defineProperties(event, {
          rotationRate: { value: { alpha: 0, beta: rotation, gamma: 0 } },
          acceleration: { value: { x: 0, y: 0, z: 0 } },
          timeStamp: { value: timestamp },
        })
        window.dispatchEvent(event)
      },
      { rotation: beta, timestamp: at },
    )
  await emitMotion(35, 0)
  await emitMotion(0, 100)
  await emitMotion(35, 450)
  await expect(page.getByRole('region', { name: '自动动作识别' })).toContainText('2 步')
  await page.getByRole('button', { name: '结束运动' }).click()
  await expect(page.getByText('自动识别次数：2')).toBeVisible()
  await page.getByRole('button', { name: '保存记录' }).click()
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('campus-health.snapshot')!).activities[0],
  )
  expect(saved).toMatchObject({ count: 2, countSource: 'sensor' })
})

test('深蹲通过视频姿态识别完整下蹲与站起', async ({ page }) => {
  await fakeCamera(page)
  await page.route('**/src/adapters/vision.ts*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `function pose(angle){
const points=Array.from({length:33},()=>({x:0.5,y:0.5,visibility:1}))
points[23]={x:0.4,y:0.4,visibility:1};points[24]={x:0.6,y:0.4,visibility:1}
points[25]={x:0.4,y:0.6,visibility:1};points[26]={x:0.6,y:0.6,visibility:1}
const theta=(angle-90)*Math.PI/180,dx=0.2*Math.cos(theta),dy=0.2*Math.sin(theta)
points[27]={x:0.4-dx,y:0.6+dy,visibility:1};points[28]={x:0.6+dx,y:0.6+dy,visibility:1}
return points
}
export async function openVision(){return {detect(){return pose(document.documentElement.dataset.exercise==='down'?100:170)},close(){}}}`,
    }),
  )
  await page.reload()
  await page.goto('/#/move?exercise=squat')
  await page.clock.resume()
  await page.getByRole('button', { name: '开始运动' }).click()
  await page.getByRole('button', { name: '开启视频动作识别' }).click()
  const recognition = page.getByRole('region', { name: '自动动作识别' })
  await expect(page.locator('html')).toHaveAttribute('data-calls', '1')
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    document.documentElement.dataset.exercise = 'down'
  })
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    document.documentElement.dataset.exercise = 'stand'
  })
  await page.waitForTimeout(500)
  await expect(recognition).toContainText('1 次')
  await page.getByRole('button', { name: '结束运动' }).click()
  await expect(page.getByText('自动识别次数：1')).toBeVisible()
  await page.getByRole('button', { name: '保存记录' }).click()
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('campus-health.snapshot')!).activities[0],
  )
  expect(saved).toMatchObject({ exercise: 'squat', count: 1, countSource: 'pose' })
})
test('补记步行，防止重复保存，窄屏不溢出', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByText('刚刚走过').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByLabel('开始时间').fill('2026-12-17T15:50')
  await page.getByText('保存步行').click()
  await expect(page).toHaveURL(/#\/today$/)
  await expect(page.getByRole('link', { name: /步行/ })).toContainText('00:10:00')
  await page.getByRole('navigation').getByText('运动').click()
  await page.getByText('刚刚走过').click()
  await expect(page.getByRole('alert')).toContainText('已有活动记录')
  await expect(page.getByText('保存步行')).toBeDisabled()
  await page.getByLabel('结束时间').fill('2026-12-17T15:40')
  await expect(page.getByRole('alert')).toContainText('晚于开始时间')
})
