import { test, expect, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-17T23:58:00+08:00') })
})
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const mini = (page: Page) => page.getByRole('region', { name: '迷你播放器' })
const data = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('campus-health.snapshot')!))
async function begin(page: Page) {
  await page.goto('/#/wind-down')
  await btn(page, '收尾并放松').click()
  await expect(page.getByRole('region', { name: '放松预览' })).toBeVisible()
}
async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
test('R07 实际 Web Audio 切换、跨页和静音只保留一个声源，重开需手动播放，过期停止', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.addInitScript(() => {
    const live = new Set<AudioBufferSourceNode>()
    const original = AudioBufferSourceNode.prototype.start
    const disconnect = AudioBufferSourceNode.prototype.disconnect
    AudioBufferSourceNode.prototype.start = function (...args) {
      live.add(this)
      document.body.dataset.live = String(live.size)
      original.apply(this, args)
    }
    AudioBufferSourceNode.prototype.disconnect = function () {
      live.delete(this)
      document.body.dataset.live = String(live.size)
      Reflect.apply(disconnect, this, [])
    }
  })
  await page.goto('/#/rest')
  await page.getByRole('button', { name: /自然环境音/ }).click()
  const panel = page.getByRole('dialog', { name: '音景设置' })
  for (const name of ['雨声', '风声', '白噪音']) {
    await btn(page, '试听' + name).click()
    await expect(panel.getByRole('status')).toContainText(name + ' · 试听')
    await expect(page.locator('body')).toHaveAttribute('data-live', '1')
  }
  await page.getByLabel('音景音量').fill('38')
  await page.getByLabel('停止时间', { exact: true }).selectOption('0')
  await page.getByLabel('指定停止时刻').fill('00:02')
  await page.getByLabel('结束方式').selectOption('30')
  await expect(panel).toContainText('明天 00:02 停止')
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await btn(page, '播放').click()
  await expect(panel.getByRole('status')).toContainText('播放中')
  await btn(page, '收起').click()
  await page.getByRole('navigation').getByText('今天').click()
  await expect(mini(page)).toContainText('白噪音')
  await btn(page, '音景静音').click()
  await expect(mini(page)).toContainText('已静音')
  await checkWidth(page)
  expect((await data(page)).sound).toMatchObject({
    scene: '白噪音',
    fade: 30,
    volume: 38,
    muted: true,
    preview: false,
  })
  await btn(page, '取消静音').click()
  await expect(page.locator('body')).toHaveAttribute('data-live', '1')
  await page.reload()
  await expect(mini(page)).toContainText('已暂停')
  await expect(page.locator('body')).not.toHaveAttribute('data-live', '1')
  await btn(page, '手动播放').click()
  await expect(mini(page)).toContainText('播放中')
  await page.clock.fastForward(241000)
  await expect(mini(page)).toHaveCount(0)
  await expect(page.locator('body')).toHaveAttribute('data-live', '0')
  await page.reload()
  await expect(mini(page)).toHaveCount(0)
  expect((await data(page)).sound).toBeUndefined()
})
test('R07 试听收起即停止，过期快照重开不出声，播放受阻可以手动重试', async ({ page }) => {
  await page.goto('/#/rest')
  await page.evaluate(() => {
    const resume = AudioContext.prototype.resume
    AudioContext.prototype.resume = function () {
      AudioContext.prototype.resume = resume
      return Promise.reject(new Error('blocked'))
    }
  })
  await page.getByRole('button', { name: /自然环境音/ }).click()
  await btn(page, '试听风声').click()
  await expect(page.getByRole('alert')).toContainText('请手动重试')
  await btn(page, '手动播放').click()
  await expect(page.getByRole('dialog')).toContainText('播放中')
  await btn(page, '试听雨声').click()
  await btn(page, '收起').click()
  await expect(mini(page)).toHaveCount(0)
  await expect.poll(async () => (await data(page)).sound).toBeUndefined()
  await page.getByRole('button', { name: /自然环境音/ }).click()
  await btn(page, '播放').click()
  await btn(page, '收起').click()
  await expect(mini(page)).toContainText('播放中')
  await page.evaluate(() => {
    const key = 'campus-health.snapshot'
    const snapshot = JSON.parse(localStorage.getItem(key)!)
    snapshot.sound.until = Date.now() - 500
    localStorage.setItem(key, JSON.stringify(snapshot))
  })
  await page.reload()
  await expect(page.getByText('开始午休')).toBeVisible()
  await expect(mini(page)).toHaveCount(0)
})
test('R05 暗色分步引导可暂停和回退，完成后跨日补填感受，睡眠留空', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await begin(page)
  await checkWidth(page)
  await btn(page, '暗色画面').click()
  await btn(page, '开始放松').click()
  const guide = page.getByRole('region', { name: '睡前放松引导' })
  await expect(guide).toHaveAttribute('data-dark', 'true')
  await page.clock.fastForward(4500)
  await btn(page, '暂停引导').click()
  const time = await guide.getByRole('timer').innerText()
  await page.clock.fastForward(25000)
  await expect(guide.getByRole('timer')).toHaveText(time)
  await btn(page, '继续放松').click()
  await btn(page, '下一步').click()
  await expect(guide).toContainText('松开肩膀')
  await btn(page, '上一步').click()
  await expect(guide).toContainText('安顿下来')
  await checkWidth(page)
  await btn(page, '下一步').click()
  await btn(page, '下一步').click()
  await btn(page, '完成放松').click()
  await expect(page.getByText('夜间静音中')).toBeVisible()
  await page.clock.fastForward(9 * 3600000)
  await page.getByRole('navigation').getByText('休息').click()
  await page.locator('summary').filter({ hasText: '睡前放松感受' }).click()
  await btn(page, '放松些了').click()
  await page.reload()
  expect((await data(page)).relaxations).toMatchObject([
    { routine: '简短引导', answer: '放松些了' },
  ])
  expect((await data(page)).sleep).toEqual([])
})
test('R05 从 R06 退出与完成均回原流程，静音不阻止主动音景，完成时调整停止时间', async ({
  page,
}) => {
  await begin(page)
  await btn(page, '呼吸练习').click()
  await btn(page, '试听或开启音景').click()
  await btn(page, '试听雨声').click()
  await btn(page, '播放').click()
  await btn(page, '收起').click()
  await expect(mini(page)).toContainText('播放中')
  await btn(page, '开始放松').click()
  await btn(page, '下一步').click()
  await btn(page, '进入呼吸练习').click()
  await expect(btn(page, '声音')).toBeDisabled()
  await page.getByText('退出引导', { exact: true }).click()
  await expect(page.getByText('跟着呼吸')).toBeVisible()
  await btn(page, '进入呼吸练习').click()
  await btn(page, '试一个周期').click()
  await page.clock.fastForward(8500)
  await btn(page, '继续练习 5 个周期').click()
  await page.clock.fastForward(36500)
  await btn(page, '完成并返回').click()
  await expect(page.getByText('回到自然节奏')).toBeVisible()
  await btn(page, '完成放松').click()
  await btn(page, '调整停止时间').click()
  await page.getByLabel('停止时间', { exact: true }).selectOption('1')
  await btn(page, '应用并播放').click()
  await btn(page, '收起').click()
  await btn(page, '保留音景并返回').click()
  await expect(mini(page)).toContainText('雨声')
  await expect(page.getByText('夜间静音中')).toBeVisible()
  await page.clock.fastForward(62000)
  await expect(mini(page)).toHaveCount(0)
  expect((await data(page)).activities).toEqual([])
  expect((await data(page)).sleep).toEqual([])
})
test('R05 无音频支持也可无声完成，退出时可停止音景，不伪造完成', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'AudioContext', { value: undefined }),
  )
  await begin(page)
  await btn(page, '环境音').click()
  await btn(page, '仅声音').click()
  await btn(page, '开始并播放雨声').click()
  await expect(page.getByText(/播放受阻，可以继续无声/)).toBeVisible()
  await btn(page, '退出放松').click()
  await btn(page, '停止音景并返回').click()
  await expect(mini(page)).toHaveCount(0)
  expect((await data(page)).relaxations).toHaveLength(0)
  await page.getByText('安静放松', { exact: true }).click()
  await btn(page, '环境音').click()
  await btn(page, '开始并播放雨声').click()
  await btn(page, '改为无声').click()
  await expect(mini(page)).toHaveCount(0)
  await btn(page, '下一步').click()
  await btn(page, '下一步').click()
  await btn(page, '完成放松').click()
  await expect(page.getByText('夜间静音中')).toBeVisible()
  expect((await data(page)).relaxations).toHaveLength(1)
})
test('R05 自动推进时后台暂停，最后一步结束自动返回安静页，只保存一次', async ({ page }) => {
  await begin(page)
  await btn(page, '开始放松').click()
  await page.clock.fastForward(15500)
  await expect(page.getByText('松开肩膀')).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(60000)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(btn(page, '继续放松')).toBeVisible()
  await btn(page, '继续放松').click()
  await page.clock.fastForward(31000)
  await expect(page.getByText('把今天放下')).toBeVisible()
  await page.clock.fastForward(16000)
  await expect(page.getByText('夜间静音中')).toBeVisible()
  await page.reload()
  expect((await data(page)).relaxations).toHaveLength(1)
  expect((await data(page)).sleep).toHaveLength(0)
})
