import { test, expect } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'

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
