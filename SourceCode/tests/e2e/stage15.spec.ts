import { test, expect, type Page } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
const root = (page: Page) => page.locator('html')
const status = (page: Page) => page.getByRole('region', { name: '坐姿提示' }).getByRole('status')
const position = (page: Page, pose: string) =>
  page.evaluate((value) => {
    document.documentElement.dataset.pose = value
  }, pose)

async function setup(page: Page) {
  await fakeCamera(page)
  // Drive the real sampling loop with controlled head and shoulder locations.
  await page.route('**/src/adapters/vision.ts*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `export async function openVision(){return {close(){},detect(){
const pose=document.documentElement.dataset.pose
if(pose==='lost')return []
return Array.from({length:13},(_,i)=>({
x:i===11?0.7:i===12?0.3:0.5,y:i>=11?0.62:pose==='down'?0.5:0.28,visibility:1
}))
}}}`,
    }),
  )
  await page.goto('/#/study')
}

test('L04 主动校准后开始学习，持续变化可查看、重校准，书写暂停释放相机', async ({ page: p }) => {
  test.setTimeout(50000)
  await setup(p)
  await click(p, '坐姿提示')
  await expect(status(p)).toContainText('舒适')
  await expect(root(p)).not.toHaveAttribute('data-calls')
  await click(p, '开启摄像头')
  await expect(root(p)).toHaveAttribute('data-audio', 'false')
  await click(p, '设为参考')
  await expect(status(p)).toHaveText('参考姿势已保存')
  await click(p, '开始学习')
  await expect(button(p, '暂停学习')).toBeVisible()
  await expect(status(p)).toHaveText('参考姿势已保存')
  await expect(root(p)).toHaveAttribute('data-calls', '1')
  const beforeChange = await p.evaluate(() => JSON.stringify(localStorage))
  await position(p, 'down')
  await expect(status(p)).toHaveText('和刚才的姿势有变化', { timeout: 20000 })
  await click(p, '查看')
  await expect(p.getByText(/黄色虚线/)).toBeVisible()
  await click(p, '正在书写，暂停提示')
  await expect(root(p)).toHaveAttribute('data-stopped', '1')
  await expect(button(p, '暂停学习')).toBeVisible()
  await click(p, '恢复提示')
  await expect(status(p)).toHaveText('参考姿势已保存')
  await click(p, '重新校准')
  await click(p, '设为参考')
  await expect(status(p)).toHaveText('参考姿势已保存')
  const snapshot = await p.evaluate(() => localStorage.getItem('campus-health.snapshot'))
  expect(snapshot).not.toMatch(/"(posture|landmarks?|reference|outline|head|left|right)":/i)
  expect(await p.evaluate(() => JSON.stringify(localStorage))).toBe(beforeChange)
  expect(JSON.parse(snapshot!).studies[0].seatedSpans).toHaveLength(0)
  await click(p, '暂停学习')
  await expect(root(p)).toHaveAttribute('data-stopped', '2')
  await click(p, '继续学习')
  await expect(button(p, '坐姿提示')).toBeVisible()
  await expect(root(p)).toHaveAttribute('data-calls', '2')
})

test('L04 遮挡不能校准，后台停用，恢复后手动暂停和关闭不影响计时', async ({ page: p }) => {
  await setup(p)
  await click(p, '开始学习')
  await position(p, 'lost')
  await click(p, '坐姿提示')
  await click(p, '开启摄像头')
  await expect(status(p)).toHaveText('暂时看不清')
  await expect(button(p, '设为参考')).toBeDisabled()
  await position(p, 'normal')
  await click(p, '设为参考')
  await position(p, 'lost')
  await expect(status(p)).toHaveText('暂时看不清')
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(root(p)).toHaveAttribute('data-stopped', '1')
  await expect(root(p)).toHaveAttribute('data-calls', '1')
  await position(p, 'normal')
  await click(p, '恢复提示')
  await expect(status(p)).toHaveText('参考姿势已保存')
  await click(p, '暂停提示')
  await expect(root(p)).toHaveAttribute('data-stopped', '2')
  await click(p, '恢复提示')
  await expect(status(p)).toHaveText('参考姿势已保存')
  await click(p, '关闭坐姿提示')
  await expect(root(p)).toHaveAttribute('data-stopped', '3')
  await expect(button(p, '暂停学习')).toBeVisible()
  await click(p, '坐姿提示')
  await click(p, '开启摄像头')
  await expect(button(p, '设为参考')).toBeEnabled()
  await click(p, '结束学习')
  await expect(root(p)).toHaveAttribute('data-stopped', '4')
})

test('L04 拒绝相机仍能收到原有学习时间提醒', async ({ page: p }) => {
  await p.clock.install({ time: new Date('2026-12-17T14:00:00+08:00') })
  await fakeCamera(p, 'denied')
  await p.goto('/#/study')
  await p.getByLabel('休息提醒间隔').fill('1')
  await click(p, '开始学习')
  await click(p, '坐姿提示')
  await click(p, '开启摄像头')
  await expect(status(p)).toHaveText('未获得摄像头权限')
  await click(p, '仅用时间提醒')
  await p.clock.fastForward(61000)
  await expect(button(p, '查看选择')).toBeVisible()
  await expect(root(p)).toHaveAttribute('data-calls', '1')
})

test('L04 离开学习页后才批准权限也会立即停用相机', async ({ page: p }) => {
  await fakeCamera(p, 'delayed')
  await p.goto('/#/study')
  await click(p, '坐姿提示')
  await click(p, '开启摄像头')
  await expect(root(p)).toHaveAttribute('data-calls', '1')
  await p.getByRole('navigation').getByText('运动', { exact: true }).click()
  await expect(p.getByRole('link', { name: '深蹲 视频识别次数' })).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event('approve')))
  await expect(root(p)).toHaveAttribute('data-stopped', '1')
})
