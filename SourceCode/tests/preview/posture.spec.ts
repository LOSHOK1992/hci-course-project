import { test, expect } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'

test('L04 生产版在授权后按需加载姿态模型，无人时不能校准', async ({ page }) => {
  await fakeCamera(page)
  const assets: string[] = []
  page.on('request', (r) => {
    if (/\.task$|\.wasm$|\/vision-[^/]+\.js$/.test(r.url())) assets.push(r.url())
  })
  await page.goto('./#/study')
  await page.getByRole('button', { name: '坐姿提示' }).click()
  const start = page.getByRole('button', { name: '开启摄像头', exact: true })
  await expect(start).toBeVisible()
  expect(assets).toEqual([])
  await start.click()
  await expect(page.getByText('暂时看不清', { exact: true })).toBeVisible({ timeout: 20000 })
  expect(assets.some((asset) => asset.endsWith('.task'))).toBe(true)
  expect(assets.some((asset) => asset.endsWith('.wasm'))).toBe(true)
  expect(
    assets.every((asset) => asset.startsWith(new URL('/hci-course-project/', page.url()).href)),
  ).toBe(true)
  await expect(page.getByRole('button', { name: '设为参考' })).toBeDisabled()
  await page.getByRole('button', { name: '关闭坐姿提示' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-stopped', '1')
})
