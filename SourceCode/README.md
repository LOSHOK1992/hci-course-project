# 校园健康管家 · 前端开发指南

这里是 [v0.3 开发基线](../校园全天候健康管家-开发基线-v0.3.md) 的前端工程。目标是让四个模块能独立编写、共用记录并一起回归测试。当前包含可操作的基础流程，[完整功能清单](../校园全天候健康管家-功能清单-v0.3.md) 中还有未实现的交互。

## 第一次启动

在仓库根目录打开终端。开发环境采用 Node.js 24.14.0、npm 11.9.0，Windows PowerShell 遇到执行策略限制时可使用 `npm.cmd`。

```sh
cd SourceCode
npm ci
npm run dev
```

按终端显示的地址打开首页，默认是 `http://localhost:5173/#/today`。在同一个浏览器、同一地址、单个标签页中使用。更换域名、端口或浏览器会切换到独立的存储空间。测试时使用虚构任务名和作息。测试结束后可在「设置 → 清空本机记录」重置本应用。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动 Vite，修改文件后自动更新 |
| `npm run lint` / `npm run typecheck` | 检查导入边界、Hooks 和 TypeScript 严格类型 |
| `npm test` / `npm run test:watch` | 运行 Vitest 规则与 React 组件测试，或监听修改 |
| `npm run check` | 依次检查 ESLint、单元与组件测试、类型和生产构建 |
| `npm run test:e2e` | Playwright 启动独立测试服务并跑桌面、手机视口。预留本机 5183 端口 |
| `npm run build` / `npm run preview` | 生成 `dist/` 并本地预览。生产路径为 `/hci-course-project/`，不直接双击 HTML |
| `npm run format` | 格式化源代码和测试。小改动可仅对自己修改的文件执行 `npx prettier --write 文件名` |

Windows 检测到标准路径安装的 Chrome 时，端到端测试直接使用它。其他环境首次运行先执行 `npx playwright install chromium`，或用环境变量 `PW_CHANNEL=chrome` 选择已安装的 Chrome。CI 配置见 [frontend.yml](../.github/workflows/frontend.yml)，会检查涉及前端代码的合并请求及 main 更新，不执行发布。

当前锁文件对应 React / React DOM 19.3.1、React Router DOM 7.18.8、TypeScript 5.9.3、Vite 7.3.8、Zod 4.6.7、Vitest 4.1.12、Playwright 1.66.0。依赖变化以 `package-lock.json` 为准，更新依赖时同时提交清单和锁文件。图表与姿态识别库等到相应功能开始时再安装。

## 四个模块的开发入口

索南尖措负责全部代码和自动化测试，其余成员通过原型、需求和评估记录参与迭代。具体安排见 [四人分工与交付计划](../校园全天候健康管家-四人分工与交付计划.md)。下表按模块定位源码。

| 页面与路由 | 业务规则 | 交互与维护重点 |
| --- | --- | --- |
| [今天](./src/features/today/index.tsx) · `#/today`、`#/records/:id`、`#/settings` | [today.ts](./src/domain/rules/today.ts) | 后续根据用户测试调整建议排序和明细展示 |
| [学习](./src/features/study/index.tsx) · `#/study`、`#/study/:id` | [study.ts](./src/domain/rules/study.ts) | L01–L03 学习小结、渐进提醒、关联撤销、远眺或闭眼短休 |
| [运动](./src/features/move/index.tsx) · `#/move`、`#/move/:id` | [move.ts](./src/domain/rules/move.ts) | M01–M02 条件匹配、名称和次数更正、步行补记与冲突处理 |
| [休息](./src/features/rest/index.tsx) · `#/rest`、`#/wind-down`、`#/sleep` | [rest.ts](./src/domain/rules/rest.ts) | R01–R03 定时午休、睡前收尾与撤销、睡眠草稿和周视图 |

`#/break/:id` 与 `#/nap/:id` 当前复用运动模块导出的 `ActivityPage`。计时入口使用 [useLaunch](./src/ui/useLaunch.ts)，路由由 [App.tsx](./src/app/App.tsx) 统一组合。跨模块复用组件放进 `src/ui/`，功能页面之间不要互相导入。新增二级页面优先在本模块实现，公共路由变更后检查受影响的跨页流程。

## 公共模块的用法

1. [model.ts](./src/domain/model.ts) 定义记录与快照校验。ID 是字符串，时间点用 Unix 毫秒，时长用整数秒，未知值用 `null`。本地日期通过 [time.ts](./src/domain/time.ts) 按上海时区换算。
2. 页面用 [useApp](./src/app/state.tsx) 读取 `state` 并发送 [Command](./src/domain/commands.ts)。`send` 生成时间戳和操作 ID。[reducer](./src/domain/reducer.ts) 复制状态，分派给对应纯规则。规则只改当前草稿，不读取系统时间、路由或存储。
3. [selectors](./src/domain/selectors/index.ts) 提供 `currentStudy`、`currentActivity`、`currentReminder`、`studySeconds` 和 `dailySummary`。同一次运动只保存一次，首页汇总从记录计算。用 `useNow()` 刷新计时显示，避免每秒派发写盘操作。
4. [公共组件](./src/ui/common.tsx) 提供页面标题、跳转卡、计时卡、确认框、进行中活动入口和记录失效提示。优先复用 [主题变量](./src/ui/base.css)。
5. [本机存储](./src/adapters/storage.ts) 只读写 `campus-health.snapshot`。初始化失败时暂停写入，避免覆盖原始数据。变更结构前添加旧快照样例和迁移逻辑，再更新 `schemaVersion`。当前只支持版本 1。

例如，在组件内显示当日间歇次数并主动填写感受。

```tsx
import { useApp, useNow } from '../../app/state'
import { dailySummary } from '../../domain/selectors'

export function Example() {
  const { state, send } = useApp()
  const today = dailySummary(state, useNow())
  return (
    <button onClick={() => send({ type: 'checkIn', answer: '眼睛累' })}>
      今天已休息 {today.breakCount} 次，记录眼睛疲劳
    </button>
  )
}
```

### 第四阶段交互核对

- 开始学习，等轻提示出现后展开选项。可以先做完题再继续，或选远眺、闭眼短休。刷新后核对实际时长再保存，结束学习可查看净学习时长和已确认的间歇数。更正过的关联步行需要二次确认才能撤销。
- 运动页可叠加安静、姿势、空间条件。自由活动支持自定义名称，活动明细可更正名称、次数和时长。只在与一条连续手动补记的步行部分重叠且能精确计算合并时长时提供合并，保留原记录和反馈。重复、跨多条记录、与学习计时冲突等情况需调整时间。
- 午休可按时长或最晚起身时间开始。后者以校园时间为准，限定未来 3 小时，不能暂停或延长。短休和午休共用提示音偏好，默认静音，安静偏好和夜间静音优先。提示音依赖浏览器允许的前台音频播放，刷新、锁屏或后台运行时请另设系统闹钟。
- 休息页可设每日收尾时间。收尾后的静音期内，未开始新任务时可从今天页撤销，原任务恢复到暂停状态。便签可修改或归档。只暂存入睡或醒来时间会保留一份本机草稿，补全并保存后才按醒来日计入周视图。
- 对应 [规则测试](./tests/unit/stage4.test.ts) 和 [跨页测试](./tests/e2e/stage4.spec.ts)。体感计数和 R05 综合放松流程仍在后续计划内。

### 第五阶段 · 第二批四项功能

本轮按小组选择开发，尚待真实用户评估。第一至四阶段的对照版本为 `a1b36cd`。暂不冻结第二轮测试版。以下任务可用于原型走查和实机复测，结果请按实际观察填写。

| 功能与入口 | 复测任务 | 核对结果 |
| --- | --- | --- |
| [L06 学习疲劳自评](./src/features/study/Fatigue.tsx) · 学习计时中点「有点累」 | 先取消一次选择，再多选两项，换一个建议并完成活动 | 跳过不写入。「只记录」不暂停学习，采纳建议时复用 H03 的活动前感受。结束学习后从小结或学习页回看 |
| [M07 个人运动目标](./src/features/move/WeeklyGoal.tsx) · 运动页「本周目标」 | 设次数目标，暂停后补记步行，恢复并改为时长目标，再调整下周目标 | 每周一按南京时间切换。更正和删除影响当前进度，待补时长只计次数。暂停期间可继续记录，恢复后统计全周 |
| [R06 呼吸引导](./src/features/rest/Breathing.tsx) · `#/rest/breathe` | 从休息页或睡前收尾后的静音页进入，预览一个周期，更换节奏，暂停再继续 | 调速后须重新预览。正式练习每轮五个周期。离开浏览器前台暂停，继续时从新周期开始。静音时禁用声音，减少动态效果时默认文字。刷新或退出结束本次练习，不写入睡眠或运动 |
| [H04 健康趋势](./src/features/today/Trends.tsx) · 今天的足迹 → `#/today/trends` | 勾选指标，选择日期区间，在图表或列表查看某天，再补记或修正 | 可选 3、7、14、30 天与截止日期。每行独立缩放，缺失值显示横线。学习间歇按确认日、运动按结束日、睡眠按醒来日统计。点日期可核对原始记录和当天感受 |

[规则测试](./tests/unit/stage5.test.ts) 和 [浏览器测试](./tests/e2e/stage5.spec.ts) 使用虚构数据。正式评估请另行记录任务是否完成、耗时、误操作、求助次数和主观打扰程度。保留两次版本号与前后截图，参与者资料留在组内。

### 三个后续扩展

[接口定义](./src/ports/index.ts) 和 [默认实现](./src/adapters/defaults.ts) 由 [createServices](./src/app/services.ts) 组装。测试可给 `<App services={services} />` 传入替身。基础版不请求摄像头和定位权限。

- **AvatarPort** 首页通过 `AvatarSlot` 将只读状态传给[杉团插画](./src/adapters/shantuan/index.ts)。新用户默认显示，旧快照沿用已存偏好。可在设置中隐藏角色、减少动效，或点首页的嫩芽按钮重新显示。角色只响应应用状态，不改写活动。
- **ContextPort** 默认不提供推测。当前地点由用户手选，保存在会话内。后续通过 `read` 提供有来源和有效期的候选信息，手动更正优先。
- **CounterPort** 当前由手动次数输入驱动，提交前可以更正。接入体感时将采样生命周期从结算表单移到主动授权的运动阶段，使用累计值并区分来源。离开页面或切后台要停止设备。

## 第一条联调路径

1. 学习页输入虚构任务，开始后在进度便签填写「核对图 3」，点「走一走」。
2. 在运动页开始步行，结束后将测试时长改为 360 秒，填 3 次，保存。返回学习页时任务暂停，主动点击继续。刷新后便签仍保留。
3. 打开「今天」核对间歇 1 次、运动 6 分钟。通过「返回学习 → 明天继续」收尾，再从首页续接上次任务。
4. 跨提醒点的场景无需真实等待 52 分钟。[固定时钟样例](./tests/fixtures/scenario.ts) 中的 `libraryReturn()` 会创建 14:47 离开、14:52 回来的状态。[组件测试](./tests/unit/app.test.tsx) 演示怎样注入并执行补记和撤销。

新增功能至少写一条可复现测试。公共规则参考 [records.test.ts](./tests/unit/records.test.ts)，真实浏览器路径参考 [campus.spec.ts](./tests/e2e/campus.spec.ts)。工程回归测试不能替代课程要求的真实用户评估。

## H01 每日状态总览

- 在「今天 → 今天的足迹」展开学习间歇、运动时长或昨夜睡眠。学习间歇按首次确认日期汇总，运动按结束日期汇总，睡眠按醒来日期汇总。午休单独记录。当天已有结束的学习且未记录间歇时显示 0 次，没有可用数据时显示「待记录」。
- 在对应明细中点「查看与修改」，核对来源、关联任务和时长。更正后回到原卡片。点首页自评的「已记录」可查看填写日期和来源。
- 「设置 → 本机数据」可逐条管理历史活动和睡眠。删除时会同时移除关联感受。若同一间歇还有已确认的其他活动，仍保留该次间歇。可撤销最近一次删除，刷新、关闭撤销提示或再次修改数据后失效。清空全部本机数据无法撤销。

## H02 个性化健康建议

- 在首页点「为什么推荐」或「可用时间」，尝试填写「图书馆、3 分钟、眼睛累」。可随时修正地点、可用分钟数与今日感受，短休和推荐运动的计划时长不会超出填写的时间。进行中的任务和夜间静音优先。
- 「换一个」和「这里不方便」只替换当次内容。「稍后」在页面内暂停建议 10 分钟。「这次不需要」收起当前建议，可手动恢复。这些选择不写入长期偏好。
- 主动勾选后才会记住某个地点的安静活动偏好。旧版本的图书馆选项默认勾选，无法区分主动选择，升级后需要重新勾选。首页「恢复默认」清除本次时间限制、当前场景偏好和该场景的「下次换一种」。设置页可单独调整各地点或重置全部安静偏好。

实现见 [Overview.tsx](./src/features/today/Overview.tsx) 与 [Advice.tsx](./src/features/today/Advice.tsx)。回归用例见 [规则测试](./tests/unit/overview.test.ts) 和 [跨页测试](./tests/e2e/overview.spec.ts)。

## H03 身体与情绪自评

1. 在「今天」选择「眼睛累」。可勾选把这次自评带入短休，也可以在学习、运动、午休的设置区单独选填「开始前的感受」。开始计时后才保存，放弃活动会移除相关感受。
2. 保存活动后直接回到学习任务或首页。可选「舒服些了」「没变化」「更累了」「不确定」，也可跳过或直接继续学习。未回答保持空白，便签内容不会生成情绪标签。
3. 从活动明细查看、修改或删除任一阶段的回答。修改保留该阶段的初次填写时间。首页「最近记录」下可展开「过往活动感受」查看之前日期的记录。当天自评独立保存和清除。
4. 反馈后可主动选「下次换一种」。按活动开始时手选的场景生效，未选地点单独处理。可从推荐说明、活动明细或设置撤回。在该场景完成下一次计时活动后自动失效。场景与回答仅保存在本机浏览器中。

共用控件见 [Feedback.tsx](./src/ui/Feedback.tsx)。回归用例见 [规则测试](./tests/unit/feedback.test.ts) 和 [跨页测试](./tests/e2e/feedback.spec.ts)。

## 合并约定

从最新主分支新建短分支，如 `codex/study-return`。提交前运行 `npm run check`，涉及跨页流程时再运行 `npm run test:e2e`。合并请求写明功能编号、复现步骤、测试结果和涉及的公共字段。对外仓库只使用虚构数据，不提交真实用户的访谈、签名、健康记录、浏览器快照或密钥。
