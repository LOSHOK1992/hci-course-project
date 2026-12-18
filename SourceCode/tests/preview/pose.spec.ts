import { test, expect } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'

test('M04 静态示范与 M05 挑战设置在生产子路径下不启动相机或识别资源', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fakeCamera(page)
  const assets: string[] = []
  page.on('request', (request) => {
    if (/\.task$|\.wasm$|\/vision-[^/]+\.js$/.test(request.url())) assets.push(request.url())
  })
  await page.goto('./#/move')
  await page.getByText('抬手触达', { exact: true }).click()
  await page.getByRole('button', { name: '左手', exact: true }).click()
  await page.getByRole('button', { name: '先试一次' }).click()
  await expect(page.getByText('左手 · 静态分步图')).toBeVisible()
  await expect(page.getByText('3 · 回到起始位')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-calls')
  await page.getByRole('link', { name: '返回运动' }).click()
  await page.getByText('体感挑战', { exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: '舒缓 · 3 秒' }).click()
  await expect(page.getByRole('group', { name: '水杉叶进度' })).toContainText('间隔 3 秒')
  await expect(page.locator('html')).not.toHaveAttribute('data-calls')
  expect(assets).toEqual([])
})

test('M03 本地模型和 WASM 只在用户开启相机后加载，空画面不开始运动', async ({ page }) => {
  await fakeCamera(page)
  const assets: string[] = []
  page.on('request', (r) => {
    if (/\.task$|\.wasm$/.test(r.url())) assets.push(r.url())
  })
  await page.goto('./#/move/reach')
  const camera = page.getByRole('button', { name: '开启体感' })
  await expect(camera).toBeVisible()
  expect(assets).toEqual([])
  await camera.click()
  await expect(page.getByText(/暂时看不清/)).toBeVisible({ timeout: 20000 })
  expect(assets.some((url) => url.endsWith('.task'))).toBe(true)
  expect(assets.some((url) => url.endsWith('.wasm'))).toBe(true)
  expect(
    assets.every((url) => url.startsWith(new URL('/hci-course-project/', page.url()).href)),
  ).toBe(true)
  await expect(page.getByRole('button', { name: '准备好了' })).toBeDisabled()
  await page.getByRole('button', { name: '关闭摄像头' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-stopped', '1')
  await expect(page.getByRole('timer')).toHaveCount(0)
})
