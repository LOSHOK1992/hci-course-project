import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-17T14:00:00+08:00') })
})

test('首页显示校园当前天气和穿衣建议，并允许手动刷新', async ({ page }) => {
  let requests = 0
  await page.route('https://api.open-meteo.com/**', async (route) => {
    requests += 1
    await route.fulfill({
      json: {
        current: {
          time: '2026-12-18T19:00',
          temperature_2m: 8,
          apparent_temperature: 4,
          weather_code: 61,
          precipitation: 0.4,
          wind_speed_10m: 32,
        },
      },
    })
  })
  await page.goto('/#/today')

  const weather = page.getByRole('status').filter({ hasText: '南京南理工' })
  await expect(weather).toContainText('小雨')
  await expect(weather).toContainText('穿衣建议')
  await expect(weather).toContainText('带伞')
  await expect(weather).toContainText('19:00')
  await expect(weather).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const responsiveType = await weather.evaluate((el) => ({
    width: el.clientWidth,
    size: Number.parseFloat(getComputedStyle(el.querySelector('strong')!).fontSize),
  }))
  expect(responsiveType.size).toBeGreaterThanOrEqual(14)
  expect(responsiveType.size).toBeLessThanOrEqual(17)
  expect(responsiveType.size).toBeCloseTo(
    Math.max(14, Math.min(17, responsiveType.width * 0.044)),
    0,
  )
  await expect(weather).not.toContainText('活动建议')
  const suggestion = page.getByRole('region', { name: '当前状态' }).locator('p').last()
  await expect(suggestion).toContainText('分钟')
  await expect(weather).not.toContainText('Open-Meteo')
  const sourceToggle = weather.getByRole('button', { name: '天气来源说明' })
  const refresh = weather.getByRole('button', { name: '刷新天气' })
  await expect(sourceToggle).toBeVisible()
  await expect(sourceToggle).toHaveAttribute('aria-expanded', 'false')
  const refreshBox = await refresh.boundingBox()
  const sourceBox = await sourceToggle.boundingBox()
  expect(sourceBox!.y).toBeGreaterThan(refreshBox!.y)
  await expect(sourceToggle).toHaveCSS(
    'background-color',
    await refresh.evaluate((el) => getComputedStyle(el).backgroundColor),
  )
  await sourceToggle.click()
  const sourceNote = weather.getByRole('note')
  await expect(sourceNote).toContainText('Open-Meteo')
  await expect(sourceNote).toContainText('不读取设备定位')
  const initialRequests = requests
  const responsiveControl = await weather.evaluate((el) => ({
    width: el.clientWidth,
    height: Number.parseFloat(getComputedStyle(el.querySelector('button')!).height),
  }))
  expect(responsiveControl.height).toBeGreaterThanOrEqual(28)
  expect(responsiveControl.height).toBeLessThanOrEqual(32)
  expect(responsiveControl.height).toBeCloseTo(
    Math.max(28, Math.min(32, responsiveControl.width * 0.085)),
    1,
  )
  await refresh.click()
  await expect.poll(() => requests).toBeGreaterThan(initialRequests)
})

test('天气服务不可用时保留原活动建议并说明天气暂不可用', async ({ page }) => {
  await page.route('https://api.open-meteo.com/**', (route) => route.abort())
  await page.goto('/#/today')

  const weather = page.getByRole('status').filter({ hasText: '实时天气暂不可用' })
  await expect(weather).toContainText('已保留常规活动建议')
  await expect(page.getByRole('button', { name: '去走走' })).toBeVisible()
})
