import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T14:00:00+08:00'))
  await page.goto('/#/today')
})

test('首页使用当前场景和自评，短休中优先返回原活动', async ({ page }) => {
  const hero = page.getByRole('region', { name: '当前状态' })
  await expect(hero.getByRole('heading')).toContainText('下午好')
  await expect(page.getByText('完成第一次活动', { exact: false })).toBeVisible()
  await expect(hero.locator('svg[data-pose]')).toHaveCount(0)
  await page.getByLabel('选择场景').selectOption('dorm')
  await expect(hero.getByText('去运动')).toBeVisible()
  await page.getByRole('button', { name: '眼睛累' }).click()
  await expect(page.getByRole('button', { name: '眼睛累' })).toHaveAttribute('aria-pressed', 'true')
  await hero.getByText('为什么推荐').click()
  await expect(page.getByText(/你刚记录了眼睛累/)).toBeVisible()
  await hero.getByText('离屏短休').click()
  await expect(page).toHaveURL(/#\/break\/a-/)
  const original = page.url()
  await page.getByText('返回今天').click()
  await expect(hero.locator('svg[data-pose]')).toHaveCount(0)
  await hero.getByText('返回活动').click()
  await expect(page).toHaveURL(original)
})

test('撤回图书馆安静偏好后，首页和运动页都推荐步行', async ({ page }) => {
  await page.getByLabel('选择场景').selectOption('library')
  await page.getByText('为什么推荐').click()
  await expect(page.getByLabel('图书馆优先安静活动')).not.toBeChecked()
  await page.getByLabel('图书馆优先安静活动').check()
  await expect(page.getByText('离屏短休')).toBeVisible()
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByLabel('图书馆优先安静活动').uncheck()
  await page.getByText('返回今天').click()
  await page.getByText('去走走').click()
  await expect(page.getByRole('button', { name: '步行' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('安静地动一动')).toHaveCount(0)
  await page.getByLabel('选择场景').selectOption('dorm')
  await expect(page.getByText('安静地动一动')).toBeVisible()
})

test('首页跨日睡眠按小时和分钟显示，窄屏不溢出', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByText('补记睡眠').click()
  await page.getByLabel('入睡时间').fill('2026-12-16T23:50')
  await page.getByLabel('醒来时间').fill('2026-12-17T07:10')
  await page.getByText('保存作息').click()
  const sleep = page.getByRole('button', { name: /昨夜睡眠/ })
  await expect(sleep).toContainText(/7\s*小时\s*20\s*分/)
  expect(await sleep.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('首页不显示吉祥物，学习页仍可控制杉团显示和动态效果', async ({ page }) => {
  const hero = page.getByRole('region', { name: '当前状态' })
  await page.getByText('专注学习').click()
  await page.getByLabel('学习任务').fill('复习人机交互'.repeat(10))
  await page.getByRole('button', { name: '开始学习' }).click()
  await expect(page.locator('svg[data-pose="reading"]')).toBeVisible()
  await page.getByRole('navigation').getByText('今天').click()
  await expect(hero.locator('svg[data-pose]')).toHaveCount(0)
  await expect(hero.getByText('返回学习')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await hero.getByText('返回学习').click()
  await expect(page.locator('svg[data-pose="reading"]')).toBeVisible()
  await page.getByText('明天继续').click()
  await page.getByText('结束今天').click()
  await expect(hero).toHaveAttribute('data-night', 'true')
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByLabel('减少动态效果').check()
  await page.getByLabel('在学习、运动、休息页显示杉团').uncheck()
  await page.getByText('返回今天').click()
  await page.reload()
  await expect(hero.locator('svg[data-pose]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '显示杉团' })).toHaveCount(0)
  await expect(page.getByText('继续上次任务')).toBeVisible()
  await page.getByText('继续上次任务').click()
  await expect(page.getByRole('button', { name: '显示杉团' })).toBeVisible()
  await page.getByRole('button', { name: '显示杉团' }).click()
  await expect(page.locator('svg[data-pose="reading"]')).toHaveAttribute(
    'data-reduced',
    'true',
  )
  await expect(page.getByRole('button', { name: '重播杉团动作' })).toHaveCount(0)
})
