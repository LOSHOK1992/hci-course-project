import { test, expect } from '@playwright/test'

test('P1 默认预览加载首页和按需加载的页面，刷新仍可用', async ({ page }) => {
  const failed: string[] = []
  page.on('pageerror', (err) => failed.push(err.message))
  page.on('response', (res) => {
    if (res.status() >= 400 && ['script', 'stylesheet'].includes(res.request().resourceType()))
      failed.push(res.url())
  })
  await page.goto('./')
  await expect(page.getByText('每周健康回顾', { exact: true })).toBeVisible()
  for (const [path, title] of [
    ['today/weekly', '每周健康回顾'],
    ['move/routes', '校园步行'],
  ] as const) {
    await page.goto('./#/' + path)
    const heading = page.getByRole('heading', { name: title, exact: true })
    await expect(heading).toBeVisible()
    await page.reload()
    await expect(heading).toBeVisible()
  }
  expect(failed).toEqual([])
})
