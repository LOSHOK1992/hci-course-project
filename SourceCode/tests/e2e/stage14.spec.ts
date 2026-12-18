import { test, expect, type Page } from '@playwright/test'
import { fakeCamera } from '../fixtures/camera'
import type { Snapshot } from '../../src/domain/model'

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => btn(p, name).click()
const prompt = (p: Page) => p.getByRole('region', { name: '体感取景' }).getByRole('status')
const state = (p: Page): Promise<Snapshot> =>
  p.evaluate(() =>
    JSON.parse(localStorage.getItem('campus-health.snapshot') ?? '{"activities":[]}'),
  )
async function pose(p: Page, hand: string) {
  await p.evaluate((pos) => {
    document.documentElement.dataset.hand = pos
  }, hand)
}
async function start(p: Page, lesson = false) {
  await click(p, lesson ? '开启体感跟练' : '开启体感')
  await expect(prompt(p)).toContainText(lesson ? '试抬右手' : '试抬双手')
  await pose(p, lesson ? 'right' : 'both')
  const action = lesson ? '开始试做' : '准备好了'
  await expect(btn(p, action)).toBeEnabled()
  await pose(p, 'down')
  await click(p, action)
  await expect(prompt(p)).toContainText(lesson ? '抬起右手' : '抬起左手', { timeout: 9000 })
}
test.beforeEach(async ({ page: p }) => {
  test.setTimeout(50000)
  await fakeCamera(p)
  await p.route('**/src/adapters/vision.ts*', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: `
    export async function openVision(){
      return { close(){}, detect(){
        const hand=document.documentElement.dataset.hand
        if(hand==='lost') return []
        return Array.from({length:17},(_,i)=>({
          x:i%2?0.72:0.28,
          y:i<15?0.45:hand==='both'||hand===(i===15?'left':'right')?0.2:0.7,visibility:1
        }))
      }}
    }`,
    }),
  )
  await p.goto('/#/move')
})
test('M04 示范免授权，试做中出框重新开始，正式运动从零计数', async ({ page: p }) => {
  await p.getByText('抬手触达', { exact: true }).click()
  await click(p, '先试一次')
  await click(p, '慢放')
  await click(p, '静态分步')
  await expect(
    p.getByRole('region', { name: '动作示范' }).locator('svg[viewBox="0 0 200 148"]'),
  ).toHaveCount(3)
  await click(p, '重播示范')
  await expect(p.locator('html')).not.toHaveAttribute('data-calls')
  await start(p, true)
  await pose(p, 'right')
  await expect(prompt(p)).toContainText('还未回位')
  await pose(p, 'lost')
  await expect(prompt(p)).toContainText('手部出框')
  await pose(p, 'down')
  await expect(prompt(p)).toContainText('抬起右手')
  await pose(p, 'right')
  await expect(prompt(p)).toContainText('还未回位')
  await pose(p, 'down')
  await expect(prompt(p)).toContainText('试做成功')
  expect((await state(p)).activities).toHaveLength(0)
  await expect(p.getByRole('timer')).toHaveCount(0)
  await click(p, '开始正式计数')
  await expect(prompt(p)).toContainText('抬起右手', { timeout: 9000 })
  await expect(p.getByText('0 次', { exact: true })).toBeVisible()
  await click(p, '结束运动')
  await expect(p.getByLabel('动作次数')).toHaveValue('0')
})
test('M05 左右交替点亮四片叶子，自动关闭，保存感受并重开', async ({ page: p }) => {
  await p.getByText('体感挑战', { exact: true }).click()
  await click(p, '4 次')
  await start(p)
  for (let i = 0; i < 4; i++) {
    const right = i % 2 === 1
    await expect(prompt(p)).toContainText(right ? '抬起右手' : '抬起左手')
    await pose(p, right ? 'right' : 'left')
    await expect(prompt(p)).toContainText('已触达')
    await pose(p, 'down')
    await expect(p.getByRole('group', { name: '水杉叶进度' })).toContainText(i + 1 + ' / 4')
  }
  await expect(p.locator('html')).toHaveAttribute('data-stopped', '1')
  await expect(p.getByText(/目标达成 · 4/)).toBeVisible()
  await click(p, '舒服些了')
  await click(p, '保存并再来一轮')
  await expect(p.getByText(/上一轮已保存/)).toBeVisible()
  await expect(p.getByRole('group', { name: '水杉叶进度' })).toContainText('0 / 4')
  await expect(p.locator('html')).toHaveAttribute('data-calls', '1')
  const snapshot = await state(p)
  expect(snapshot.activities).toHaveLength(1)
  expect(snapshot.activities[0]).toMatchObject({
    challenge: { target: 4, pauseSec: 1 },
    count: 4,
    status: 'confirmed',
  })
  expect(snapshot.checkIns[0]).toMatchObject({
    phase: 'after',
    answer: '舒服些了',
    activityId: snapshot.activities[0]?.id,
  })
})
test('M05 减速、暂停、切普通计时和提前结束共用一条活动', async ({ page: p }) => {
  await p.getByText('体感挑战', { exact: true }).click()
  await click(p, '10 次')
  await start(p)
  await click(p, '降低节奏 · 休息 3 秒')
  await pose(p, 'left')
  await expect(prompt(p)).toContainText('已触达')
  await pose(p, 'down')
  await expect(prompt(p)).toContainText('休息 3 秒')
  await click(p, '暂停')
  await expect(p.locator('html')).toHaveAttribute('data-stopped', '1')
  await click(p, '继续仅计时')
  await click(p, '提前结束')
  await expect(p.getByLabel('动作次数')).toHaveValue('1')
  await click(p, '增加一次')
  await click(p, '保存记录')
  await expect(p.getByText('培养一个习惯', { exact: true })).toBeVisible()
  const snapshot = await state(p)
  expect(snapshot.activities).toHaveLength(1)
  expect(snapshot.activities[0]).toMatchObject({
    challenge: { target: 10, pauseSec: 3 },
    count: 2,
    countCorrected: true,
    status: 'confirmed',
  })
  expect(snapshot.activities[0]?.runningSpans).toHaveLength(2)
})
