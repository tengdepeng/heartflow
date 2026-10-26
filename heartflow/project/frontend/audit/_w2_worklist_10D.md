# W2 第十批-D（提亮批）候选清单 + 修复方案

> 生成自 `ui_probe_light_v5_post10c.json`（post-10C 浅底实测，全量 980 失败）。
> 筛选条件：失败项有效底色亮度 `lum(bgColor) < 0.6` = 深底深字 / 中灰底深字，共 **259** 元素（10-C 未触碰）。
> 其中：可归因干净文件 **148** / 并发脏文件（标 ⚠️，暂不改）**111** / 无法归因（跳过）**10** / 非 color 字形 **9** 已排除。

> **修复方向分布**：提亮文字（深底）**154** / 加深文字（中灰底）**15** / 提高 alpha（中灰底稀释字）**90**。`

## 通用规则（10-D 与 10-C 同构，深底仍逐字节不变）

1. 修法：`color: var(--w2-<类名>-fg, <原色>);` + `[data-bg="light"] .<类名> { --w2-<类名>-fg: <本单建议色>; }`。
2. fallback = 原色 ⇒ **深底渲染逐字节不变**（值守恒铁律保留）。仅浅底经 `[data-bg="light"]` 后代选择器调整文字。
3. 若元素底色在两主题均为深色（硬编码 chip），浅底提亮后深底仍用原暗字——属预期；深底该处若原已临界，归深底审计线，不在本批范围。
4. 浅底覆写必须用后代选择器 `[data-bg="light"] .cls`（裸选择器编译成 `[data-v-xxx]` 永不匹配）。
5. 不碰全局令牌（`--bg-surface` 等 deriveVars 翻转令牌勿动）、不碰 `:root`、不碰并发脏文件（⚠️ 标记者）。
6. 改完自查：`grep -n "data-bg=\"light\"" <file>` 应见新增覆写块；并提交前 `git diff --stat` 确认只含本单文件。
7. 不要 git add / commit，统一由主理人收口。

> 建议色由脚本按「目标比 need+0.5 余量、保持色相」算得，仅供起手；落地前请在真机探针复核 `ratio≥need`。

## App.vue   （38 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`hint-key` | home | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | home | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | garden | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | garden | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | career | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | career | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | seasonal | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | seasonal | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | rest | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | rest | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | time-corridor | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | time-corridor | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | advisors | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | advisors | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | goals | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | goals | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | plugin-market | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | plugin-market | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | discipline-workshop | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | discipline-workshop | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | body | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | body | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | worklog | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | worklog | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | reading | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | reading | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | study | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | study | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | bag | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | bag | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | settings | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | settings | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | relations | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | relations | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | anchor | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | anchor | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |
| `.`hint-key` | output | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | Ctrl+K |
| `.`hint-key` | output | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` | long-press |

## components/AdvisorScheduler.vue   ⚠️（并发脏文件，暂不改）   （27 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`as-title` | advisors | `rgba(31, 27, 22, 0.75)` | `rgb(32, 34, 41)` (0.016) | 1.06/4.5 | light | `rgb(146, 144, 142)` | 幕僚调度面板 |
| `.`as-card-value` | advisors | `rgba(31, 27, 22, 0.85)` | `rgb(144, 145, 148)` (0.283) | 4.34/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`as-card-label` | advisors | `rgba(31, 27, 22, 0.35)` | `rgb(144, 145, 148)` (0.283) | 1.77/4.5 | light | `rgb(255, 255, 255)` | 今日专注 |
| `.`as-card-value` | advisors | `rgba(31, 27, 22, 0.85)` | `rgb(144, 145, 148)` (0.283) | 4.34/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`as-card-label` | advisors | `rgba(31, 27, 22, 0.35)` | `rgb(144, 145, 148)` (0.283) | 1.77/4.5 | light | `rgb(255, 255, 255)` | 笔记 |
| `.`as-card-value` | advisors | `rgba(31, 27, 22, 0.85)` | `rgb(144, 145, 148)` (0.283) | 4.34/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`as-card-label` | advisors | `rgba(31, 27, 22, 0.35)` | `rgb(144, 145, 148)` (0.283) | 1.77/4.5 | light | `rgb(255, 255, 255)` | 情绪 |
| `.`as-card-value` | advisors | `rgba(31, 27, 22, 0.85)` | `rgb(144, 145, 148)` (0.283) | 4.34/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`as-card-label` | advisors | `rgba(31, 27, 22, 0.35)` | `rgb(144, 145, 148)` (0.283) | 1.77/4.5 | light | `rgb(255, 255, 255)` | 待锚点 |
| `.`as-section-title` | advisors | `rgba(31, 27, 22, 0.45)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 分身调度 |
| `.`as-dispatch-label` | advisors | `rgba(31, 27, 22, 0.6)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 专注调度 |
| `.`as-dispatch-hint` | advisors | `rgba(31, 27, 22, 0.61)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 点击调度 |
| `.`as-dispatch-label` | advisors | `rgba(31, 27, 22, 0.6)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 笔记调度 |
| `.`as-dispatch-hint` | advisors | `rgba(31, 27, 22, 0.61)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 点击调度 |
| `.`as-dispatch-label` | advisors | `rgba(31, 27, 22, 0.6)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 情绪调度 |
| `.`as-dispatch-hint` | advisors | `rgba(31, 27, 22, 0.61)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 点击调度 |
| `.`as-dispatch-label` | advisors | `rgba(31, 27, 22, 0.6)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 锚点调度 |
| `.`as-dispatch-hint` | advisors | `rgba(31, 27, 22, 0.61)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` | 点击调度 |
| `.`as-section-title` | advisors | `rgba(31, 27, 22, 0.45)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 今日进度 |
| `.`as-progress-label` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 专注 |
| `.`as-progress-count` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 0/8 |
| `.`as-progress-label` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 笔记 |
| `.`as-progress-count` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 0/5 |
| `.`as-progress-label` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 情绪 |
| `.`as-progress-count` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 0/5 |
| `.`as-progress-label` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 锚点 |
| `.`as-progress-count` | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` | 0/1 |

## components/NavTreeNode.vue   （19 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`nav-pill` | home | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | garden | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | career | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | seasonal | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | rest | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | time-corridor | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | advisors | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | goals | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | plugin-market | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | discipline-workshop | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | body | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | worklog | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | reading | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | study | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | bag | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | settings | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | relations | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | anchor | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |
| `.`nav-pill` | output | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 静默 |

## components/ClepsydraPanel.vue   ⚠️（并发脏文件，暂不改）   （19 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`clp-sub` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 手动计时 · 分类组织  |
| `.`clp-block-label` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 光仪聚集 |
| `.`clp-state-name` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 光丝密度 |
| `.`clp-state-name` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 主导色相 |
| `.`clp-state-name` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 旋转速度 |
| `.`clp-block-label` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 工作计时 |
| `.`clp-btn` | worklog | `rgb(32, 20, 123)` | `rgb(132, 130, 145)` (0.229) | 3.84/4.5 | light | `rgb(255, 255, 255)` | ▶ 开始计时 |
| `.`clp-tab` | worklog | `rgb(32, 20, 123)` | `rgb(132, 130, 145)` (0.229) | 3.84/4.5 | light | `rgb(255, 255, 255)` | 今日 |
| `.`clp-tab` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 本周 |
| `.`clp-bar-name` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 🕊 日常 |
| `.`clp-block-label` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 专注目标达成率 · 今日 |
| `.`clp-tab` | worklog | `rgb(32, 20, 123)` | `rgb(132, 130, 145)` (0.229) | 3.84/4.5 | light | `rgb(255, 255, 255)` | 今日 |
| `.`clp-tab` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 本周 |
| `.`clp-goal-set-label` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 每日目标 |
| `.`clp-btn` | worklog | `rgb(32, 20, 123)` | `rgb(132, 130, 145)` (0.229) | 3.84/4.5 | light | `rgb(255, 255, 255)` | 保存 |
| `.`clp-block-label` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 时间哨塔 · 0 |
| `.`clp-empty` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 还没有倒计时。添加一个哨 |
| `.`clp-block-label` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 记录 · 0 |
| `.`clp-empty` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 暂无工作记录。开始一段计 |

## components/LightPracticePanel.vue   （18 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`section-note` | goals | `rgba(31, 27, 22, 0.35)` | `rgb(146, 145, 145)` (0.284) | 1.77/4.5 | light | `rgb(255, 255, 255)` | 当下的时段里，给自己 5 |
| `.`lp-mark-done` | goals | `rgb(32, 20, 123)` | `rgb(137, 135, 143)` (0.246) | 4.09/4.5 | light | `rgb(255, 255, 255)` | ✓ 今天已做 |
| `.`lp-duration-chip` | goals | `rgba(31, 27, 22, 0.72)` | `rgb(140, 139, 138)` (0.259) | 3.31/4.5 | light | `rgb(255, 255, 255)` | ⏱ 5 分钟 |
| `.`lp-card-period` | goals | `rgba(31, 27, 22, 0.3)` | `rgb(201, 200, 200)` (0.579) | 1.81/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 08:00 - 11:0 |
| `.`lp-card-desc` | goals | `rgba(31, 27, 22, 0.45)` | `rgb(201, 200, 200)` (0.579) | 2.55/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 迎接新一天的第一道光，轻 |
| `.`lp-type-mini` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(201, 200, 200)` (0.579) | 3.83/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 🌬️ 呼吸冥想 |
| `.`lp-dur-mini` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(201, 200, 200)` (0.579) | 3.83/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 5min |
| `.`lp-card-period` | goals | `rgba(31, 27, 22, 0.3)` | `rgb(201, 200, 200)` (0.579) | 1.81/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 11:00 - 14:0 |
| `.`lp-card-desc` | goals | `rgba(31, 27, 22, 0.45)` | `rgb(201, 200, 200)` (0.579) | 2.55/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 在忙碌的正午找回片刻静默 |
| `.`lp-dur-mini` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(201, 200, 200)` (0.579) | 3.83/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 5min |
| `.`lp-card-period` | goals | `rgba(31, 27, 22, 0.3)` | `rgb(137, 135, 143)` (0.246) | 1.58/4.5 | light | `rgb(255, 255, 255)` | 14:00 - 19:0 |
| `.`lp-card-desc` | goals | `rgba(31, 27, 22, 0.45)` | `rgb(137, 135, 143)` (0.246) | 2.03/4.5 | light | `rgb(255, 255, 255)` | 从身体扫描开始，温柔地放 |
| `.`lp-dur-mini` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(137, 135, 143)` (0.246) | 2.67/4.5 | light | `rgb(255, 255, 255)` | 5min |
| `.`lp-card-period` | goals | `rgba(31, 27, 22, 0.3)` | `rgb(201, 200, 200)` (0.579) | 1.81/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 19:00 - 23:0 |
| `.`lp-card-desc` | goals | `rgba(31, 27, 22, 0.45)` | `rgb(201, 200, 200)` (0.579) | 2.55/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 在夜光里放下一切，让心回 |
| `.`lp-dur-mini` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(201, 200, 200)` (0.579) | 3.83/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 5min |
| `.`section-note` | goals | `rgba(31, 27, 22, 0.35)` | `rgb(146, 145, 145)` (0.284) | 1.77/4.5 | light | `rgb(255, 255, 255)` | 选一种冥想，让自己安静一 |
| `.`section-label` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | light | `rgb(255, 255, 255)` | 专项规划区 |

## components/MeditationTimerPanel.vue   ⚠️（并发脏文件，暂不改）   （17 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 呼吸冥想 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 身体扫描 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 慈心冥想 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 开放监控 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 正念进食 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 行走冥想 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 引导冥想 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 静坐冥想 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 观想冥想 |
| `.`mt-type-name` | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` | 持咒冥想 |
| `.`mt-duration-label` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(144, 143, 142)` (0.275) | 2.8/4.5 | light | `rgb(255, 255, 255)` | 时长 |
| `.`mt-dur-btn` | goals | `rgb(32, 20, 123)` | `rgb(121, 118, 138)` (0.189) | 3.3/4.5 | light | `rgb(255, 255, 255)` | 5分钟 |
| `.`mt-dur-btn` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(139, 138, 137)` (0.255) | 4.05/4.5 | light | `rgb(255, 255, 255)` | 10分钟 |
| `.`mt-dur-btn` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(139, 138, 137)` (0.255) | 4.05/4.5 | light | `rgb(255, 255, 255)` | 15分钟 |
| `.`mt-dur-btn` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(139, 138, 137)` (0.255) | 4.05/4.5 | light | `rgb(255, 255, 255)` | 20分钟 |
| `.`mt-state-label` | goals | `rgba(31, 27, 22, 0.61)` | `rgb(144, 143, 142)` (0.275) | 2.8/4.5 | light | `rgb(255, 255, 255)` | 等待开始 |
| `.`mt-btn` | goals | `rgb(32, 20, 123)` | `rgb(144, 143, 142)` (0.275) | 4.48/4.5 | light | `rgb(255, 255, 255)` | 开始冥想 |

## components/TimeBlockPanel.vue   ⚠️（并发脏文件，暂不改）   （15 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`tbp-sub` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 待办排入时间轴 · 轻量 |
| `.`tbp-mode` | worklog | `rgb(32, 20, 123)` | `rgb(129, 127, 144)` (0.219) | 3.72/4.5 | light | `rgb(255, 255, 255)` | 日 |
| `.`tbp-today` | worklog | `rgb(32, 20, 123)` | `rgb(139, 137, 146)` (0.255) | 4.22/4.5 | light | `rgb(255, 255, 255)` | 2026-10-26 周 |
| `.`tbp-empty` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 当天的待办都已排上时间轴 |
| `.`tbp-empty` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 还没有模板。规划好一天后 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 07:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 09:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 11:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 13:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 15:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 17:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 19:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 21:00 |
| `.`tbp-gridlabel` | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | light | `rgb(255, 255, 255)` | 23:00 |
| `.`tbp-manual-head` | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | light | `rgb(255, 255, 255)` | 手动建块 |

## components/WorklogRewardPanel.vue   ⚠️（并发脏文件，暂不改）   （11 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`wrp-title` | worklog | `rgba(255, 246, 224, 0.92)` | `rgb(116, 114, 110)` (0.169) | 4.05/4.5 | light | `rgb(255, 255, 255)` | 劳酬联动 |
| `.`wrp-sub` | worklog | `rgba(232, 192, 96, 0.5)` | `rgb(116, 114, 110)` (0.169) | 1.72/4.5 | light | `rgb(255, 255, 255)` | 工作日志 · 自动变现， |
| `.`wrp-tag` | worklog | `rgb(138, 154, 122)` | `rgb(119, 120, 112)` (0.185) | 1.48/4.5 | light | `rgb(255, 255, 255)` | 已开启 |
| `.`wrp-block-label` | worklog | `rgba(255, 246, 224, 0.45)` | `rgb(120, 117, 110)` (0.178) | 2.1/4.5 | light | `rgb(255, 255, 255)` | 待桥接日志 |
| `.`wrp-bridge-estimate` | worklog | `rgba(232, 192, 96, 0.6)` | `rgb(120, 117, 110)` (0.178) | 1.85/4.5 | light | `rgb(255, 255, 255)` | 没有可桥接的日志 |
| `.`wrp-block-label` | worklog | `rgba(255, 246, 224, 0.45)` | `rgb(185, 185, 183)` (0.484) | 1.33/4.5 | dark | `rgb(70, 67, 61)` | 桥接规则 |
| `.`wrp-config-label` | worklog | `rgba(255, 246, 224, 0.55)` | `rgb(185, 185, 183)` (0.484) | 1.42/4.5 | dark | `rgb(70, 67, 61)` | 最低内容长度 |
| `.`wrp-config-label` | worklog | `rgba(255, 246, 224, 0.55)` | `rgb(185, 185, 183)` (0.484) | 1.42/4.5 | dark | `rgb(70, 67, 61)` | 每日收入上限 |
| `.`wrp-config-label` | worklog | `rgba(255, 246, 224, 0.55)` | `rgb(185, 185, 183)` (0.484) | 1.42/4.5 | dark | `rgb(70, 67, 61)` | 长度加成 |
| `.`wrp-config-label` | worklog | `rgba(255, 246, 224, 0.55)` | `rgb(185, 185, 183)` (0.484) | 1.42/4.5 | dark | `rgb(70, 67, 61)` | 标签加成 |
| `.`wrp-btn` | worklog | `rgb(232, 192, 96)` | `rgb(185, 185, 183)` (0.484) | 1.14/4.5 | dark | `rgb(80, 66, 33)` | 停用 |

## components/RestFocusLinkPanel.vue   （8 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`rfl-sub` | rest | `rgb(216, 232, 216)` | `rgb(95, 92, 87)` (0.108) | 3.23/4.5 | light | `rgb(216, 232, 216)` | 0 条关联 · 0 条待 |
| `.`rfl-badge` | rest | `rgb(196, 106, 90)` | `rgb(54, 31, 24)` (0.018) | 4.06/4.5 | light | `rgb(204, 127, 113)` | 执行率 0% |
| `.`rfl-hint` | rest | `rgb(216, 232, 216)` | `rgb(106, 103, 99)` (0.137) | 2.64/4.5 | light | `rgb(236, 244, 236)` | 输入专注时长，预览建议的 |
| `.`rfl-field-label` | rest | `rgb(216, 232, 216)` | `rgb(95, 92, 87)` (0.108) | 3.23/4.5 | light | `rgb(216, 232, 216)` | 专注分钟 |
| `.`rfl-hint` | rest | `rgb(216, 232, 216)` | `rgb(106, 103, 99)` (0.137) | 2.64/4.5 | light | `rgb(236, 244, 236)` | 记录一次专注会话，并生成 |
| `.`rfl-field-label` | rest | `rgb(216, 232, 216)` | `rgb(95, 92, 87)` (0.108) | 3.23/4.5 | light | `rgb(216, 232, 216)` | 会话标识 |
| `.`rfl-field-label` | rest | `rgb(216, 232, 216)` | `rgb(95, 92, 87)` (0.108) | 3.23/4.5 | light | `rgb(216, 232, 216)` | 专注分钟 |
| `.`rfl-empty` | rest | `rgb(216, 232, 216)` | `rgb(106, 103, 99)` (0.137) | 2.64/4.5 | light | `rgb(236, 244, 236)` | 没有待休息的关联，专注与 |

## components/LightVeinPanel.vue   （8 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`lvp-sub` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | light | `rgb(255, 255, 255)` | 让长期目标成为可追踪的发 |
| `.`lvp-tier-name` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(140, 139, 143)` (0.26) | 4.1/4.5 | light | `rgb(255, 255, 255)` | 愿景 |
| `.`lvp-tier-pct` | goals | `rgb(32, 20, 123)` | `rgb(140, 139, 143)` (0.26) | 4.28/4.5 | light | `rgb(255, 255, 255)` | 0% |
| `.`lvp-tier-name` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(140, 139, 143)` (0.26) | 4.1/4.5 | light | `rgb(255, 255, 255)` | 目标 |
| `.`lvp-tier-pct` | goals | `rgb(32, 20, 123)` | `rgb(140, 139, 143)` (0.26) | 4.28/4.5 | light | `rgb(255, 255, 255)` | 0% |
| `.`lvp-tier-name` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(140, 139, 143)` (0.26) | 4.1/4.5 | light | `rgb(255, 255, 255)` | 计划 |
| `.`lvp-tier-pct` | goals | `rgb(32, 20, 123)` | `rgb(140, 139, 143)` (0.26) | 4.28/4.5 | light | `rgb(255, 255, 255)` | 0% |
| `.`lvp-empty` | goals | `rgba(31, 27, 22, 0.84)` | `rgb(146, 145, 145)` (0.284) | 4.3/4.5 | light | `rgb(255, 255, 255)` | 留光阁尚未点亮目标。在穹 |

## components/BookReviewsPanel.vue   ⚠️（并发脏文件，暂不改）   （8 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`brv-title` | reading | `rgba(255, 246, 230, 0.92)` | `rgb(119, 117, 113)` (0.178) | 3.91/4.5 | light | `rgb(255, 255, 255)` | 书评 · 笔记 |
| `.`brv-sub` | reading | `rgba(138, 122, 106, 0.6)` | `rgb(119, 117, 113)` (0.178) | 1.06/4.5 | light | `rgb(255, 255, 255)` | 记录读后感受，沉淀思考脉 |
| `.`brv-count` | reading | `rgba(138, 122, 106, 0.7)` | `rgb(119, 117, 113)` (0.178) | 1.08/4.5 | light | `rgb(255, 255, 255)` | 0 条记录 |
| `.`brv-tab` | reading | `rgb(184, 160, 136)` | `rgb(122, 118, 112)` (0.183) | 1.82/4.5 | light | `rgb(255, 255, 255)` | 书评 |
| `.`brv-tab` | reading | `rgba(255, 246, 230, 0.5)` | `rgb(119, 117, 113)` (0.178) | 2.27/4.5 | light | `rgb(255, 255, 255)` | 笔记 |
| `.`brv-block-label` | reading | `rgba(255, 246, 230, 0.45)` | `rgb(120, 117, 113)` (0.179) | 2.1/4.5 | light | `rgb(255, 255, 255)` | 写书评 |
| `.`brv-toggle` | reading | `rgba(138, 122, 106, 0.7)` | `rgb(120, 117, 113)` (0.179) | 1.07/4.5 | light | `rgb(255, 255, 255)` | 展开 |
| `.`brv-empty` | reading | `rgba(255, 246, 230, 0.45)` | `rgb(119, 117, 113)` (0.178) | 2.11/4.5 | light | `rgb(255, 255, 255)` | 还没有书评，写下第一本读 |

## components/MeditationAudioPanel.vue   （7 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`panel-title` | goals | `rgb(31, 27, 22)` | `rgb(65, 60, 53)` (0.046) | 1.57/4.5 | light | `rgb(177, 175, 173)` | 冥想声场 |
| `.`cat-tab` | goals | `rgb(79, 70, 229)` | `rgb(70, 66, 81)` (0.058) | 1.54/4.5 | light | `rgb(183, 179, 244)` | 全部 |
| `.`cat-tab` | goals | `rgb(107, 114, 128)` | `rgb(179, 177, 174)` (0.441) | 2.26/4.5 | dark | `rgb(58, 62, 70)` | 🎚️ 无调噪音 |
| `.`cat-tab` | goals | `rgb(107, 114, 128)` | `rgb(179, 177, 174)` (0.441) | 2.26/4.5 | dark | `rgb(58, 62, 70)` | 🌧️ 雨声 |
| `.`panel-title` | goals | `rgb(31, 27, 22)` | `rgb(65, 60, 53)` (0.046) | 1.57/4.5 | light | `rgb(177, 175, 173)` | 情绪快照 |
| `.`panel-title` | goals | `rgb(31, 27, 22)` | `rgb(65, 60, 53)` (0.046) | 1.57/4.5 | light | `rgb(177, 175, 173)` | 冥想 × 身体信号 |
| `.`panel-subtitle` | goals | `rgb(107, 114, 128)` | `rgb(65, 60, 53)` (0.046) | 2.26/4.5 | light | `rgb(172, 176, 183)` | 冥想日 vs 非冥想日  |

## components/VersionHistoryPanel.vue   （7 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`vhp-subtitle` | study | `rgba(31, 27, 22, 0.45)` | `rgb(156, 155, 154)` (0.328) | 2.21/4.5 | light | `rgb(255, 255, 255)` | 自动保存 · 对比 ·  |
| `.`vhp-stat-label` | study | `rgba(31, 27, 22, 0.45)` | `rgb(154, 155, 151)` (0.325) | 2.2/4.5 | light | `rgb(255, 255, 255)` | 总版本 |
| `.`vhp-stat-label` | study | `rgba(31, 27, 22, 0.45)` | `rgb(154, 155, 151)` (0.325) | 2.2/4.5 | light | `rgb(255, 255, 255)` | 有版本笔记 |
| `.`vhp-stat-label` | study | `rgba(31, 27, 22, 0.45)` | `rgb(154, 155, 151)` (0.325) | 2.2/4.5 | light | `rgb(255, 255, 255)` | 里程碑 |
| `.`vhp-stat-label` | study | `rgba(31, 27, 22, 0.45)` | `rgb(154, 155, 151)` (0.325) | 2.2/4.5 | light | `rgb(255, 255, 255)` | 总字符 |
| `.`vhp-block-label` | study | `rgba(31, 27, 22, 0.5)` | `rgb(156, 155, 154)` (0.328) | 2.43/4.5 | light | `rgb(255, 255, 255)` | 选择笔记 |
| `.`vhp-config-toggle` | study | `rgba(31, 27, 22, 0.5)` | `rgb(156, 155, 154)` (0.328) | 2.43/4.5 | light | `rgb(255, 255, 255)` | ⚙ 版本设置 |

## components/LightMilestoneTrail.vue   （6 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`lmt-sub` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | light | `rgb(255, 255, 255)` | 长期目标的发光轨迹 |
| `.`lmt-empty` | goals | `rgba(31, 27, 22, 0.84)` | `rgb(146, 145, 145)` (0.284) | 4.3/4.5 | light | `rgb(255, 255, 255)` | 尚无里程碑轨迹。点击「同 |
| `.`lmt-group-label` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | light | `rgb(255, 255, 255)` | 进度快照 · 趋势：平稳 |
| `.`lmt-btn` | goals | `rgb(32, 20, 123)` | `rgb(135, 133, 142)` (0.239) | 3.97/4.5 | light | `rgb(255, 255, 255)` | 拍摄快照 |
| `.`lmt-empty-sm` | goals | `rgba(31, 27, 22, 0.8)` | `rgb(146, 145, 145)` (0.284) | 4.01/4.5 | light | `rgb(255, 255, 255)` | 暂无进度快照，点击「拍摄 |
| `.`lmt-btn` | goals | `rgb(32, 20, 123)` | `rgb(135, 133, 142)` (0.239) | 3.97/4.5 | light | `rgb(255, 255, 255)` | 同步成就路线 |

## components/BookRecommendationsPanel.vue   ⚠️（并发脏文件，暂不改）   （6 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`brp-title` | reading | `rgba(255, 246, 230, 0.92)` | `rgb(119, 117, 113)` (0.178) | 3.91/4.5 | light | `rgb(255, 255, 255)` | 荐书 |
| `.`brp-sub` | reading | `rgba(138, 122, 106, 0.6)` | `rgb(119, 117, 113)` (0.178) | 1.06/4.5 | light | `rgb(255, 255, 255)` | 从阅读历史析出偏好，为你 |
| `.`brp-tab` | reading | `rgb(184, 160, 136)` | `rgb(122, 118, 112)` (0.183) | 1.82/4.5 | light | `rgb(255, 255, 255)` | 荐书 |
| `.`brp-tab` | reading | `rgba(255, 246, 230, 0.5)` | `rgb(119, 117, 113)` (0.178) | 2.27/4.5 | light | `rgb(255, 255, 255)` | 偏好 |
| `.`brp-hint` | reading | `rgba(255, 246, 230, 0.4)` | `rgb(119, 117, 113)` (0.178) | 1.96/4.5 | light | `rgb(255, 255, 255)` | 先添加几本书，才能生成推 |
| `.`brp-empty` | reading | `rgba(255, 246, 230, 0.45)` | `rgb(119, 117, 113)` (0.178) | 2.11/4.5 | light | `rgb(255, 255, 255)` | 生成推荐后，这里会列出与 |

## components/LettersPanel.vue   （6 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`lt-stat-num` | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`lt-stat-label` | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | light | `rgb(255, 255, 255)` | 消息 |
| `.`lt-stat-num` | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`lt-stat-label` | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | light | `rgb(255, 255, 255)` | 信束 |
| `.`lt-stat-num` | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`lt-stat-label` | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | light | `rgb(255, 255, 255)` | 对象 |

## components/SeasonalBridgePanel.vue   ⚠️（并发脏文件，暂不改）   （5 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`sbp-rec-pri` | seasonal | `rgb(196, 106, 90)` | `rgb(203, 180, 172)` (0.483) | 1.92/4.5 | dark | `rgb(101, 55, 46)` | 优先 |
| `.`sbp-rec-pri` | seasonal | `rgb(240, 192, 64)` | `rgb(213, 202, 173)` (0.594) | 1.04/4.5 | dark | `rgb(96, 77, 26)` | 建议 |
| `.`sbp-rec-pri` | seasonal | `rgb(240, 192, 64)` | `rgb(213, 202, 173)` (0.594) | 1.04/4.5 | dark | `rgb(96, 77, 26)` | 建议 |
| `.`sbp-rec-pri` | seasonal | `rgb(138, 154, 122)` | `rgb(189, 192, 180)` (0.518) | 1.62/4.5 | dark | `rgb(66, 74, 59)` | 留意 |
| `.`sbp-rec-pri` | seasonal | `rgb(138, 154, 122)` | `rgb(189, 192, 180)` (0.518) | 1.62/4.5 | dark | `rgb(66, 74, 59)` | 留意 |

## views/DailyAnchor.vue   （5 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`pool-hint` | anchor | `rgba(32, 20, 123, 0.18)` | `rgb(196, 194, 191)` (0.541) | 1.39/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 0.98)` | 把此刻浮着的念头轻轻放进 |
| `.`quick-pill` | anchor | `rgba(31, 27, 22, 0.45)` | `rgb(186, 184, 182)` (0.481) | 2.44/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 给妈妈打电话 |
| `.`quick-pill` | anchor | `rgba(31, 27, 22, 0.45)` | `rgb(186, 184, 182)` (0.481) | 2.44/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 整理今天的第一件事 |
| `.`quick-pill` | anchor | `rgba(31, 27, 22, 0.45)` | `rgb(186, 184, 182)` (0.481) | 2.44/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 出门前带上水杯 |
| `.`quick-pill` | anchor | `rgba(31, 27, 22, 0.45)` | `rgb(186, 184, 182)` (0.481) | 2.44/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 把一件暂放的事放回池子 |

## views/EmotionGarden.vue   （3 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`filter-pill` | garden | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | light | `rgb(255, 255, 255)` | 全部 |
| `.`lod-level` | garden | `rgba(42, 60, 48, 0.8)` | `rgb(193, 201, 192)` (0.569) | 4.43/4.5 | darken(raise alpha) | `rgba(42, 60, 48, 1.00)` | 完整 |
| `.`yp-toggle` | garden | `rgba(31, 27, 22, 0.5)` | `rgb(186, 184, 182)` (0.481) | 2.74/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` | 展开 |

## views/Rest.vue   （3 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`rest-season-badge` | rest | `rgb(32, 20, 123)` | `rgb(28, 19, 11)` (0.007) | 1.26/4.5 | light | `rgb(134, 127, 183)` | 秋季 |
| `.`reminder-empty` | rest | `rgba(62, 52, 40, 0.45)` | `rgb(14, 10, 6)` (0.003) | 1.18/4.5 | light | `rgb(134, 127, 120)` | 暂无定时提醒 · 宪法门 |
| `.`hf-btn-add` | rest | `rgb(32, 20, 123)` | `rgb(41, 28, 15)` (0.013) | 1.15/4.5 | light | `rgb(141, 135, 188)` | + 添加 |

## views/LightPavilion.vue   （3 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`lp-btn` | goals | `rgb(32, 20, 123)` | `rgb(135, 133, 142)` (0.239) | 3.97/4.5 | light | `rgb(255, 255, 255)` | 设定 |
| `.`section-count` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(137, 135, 143)` (0.246) | 3.95/4.5 | light | `rgb(255, 255, 255)` | 0 |
| `.`section-add-btn` | goals | `rgb(32, 20, 123)` | `rgb(137, 135, 143)` (0.246) | 4.09/4.5 | light | `rgb(255, 255, 255)` | + 新建专项 |

## components/SkillGapArchivePanel.vue   ⚠️（并发脏文件，暂不改）   （2 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`sgp-badge` | career | `rgba(31, 27, 22, 0.85)` | `rgb(139, 137, 143)` (0.254) | 4.05/4.5 | light | `rgb(255, 255, 255)` | 技能未显影 |
| `.`sgp-empty` | career | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | light | `rgb(255, 255, 255)` | 还没有技能与里程碑可供分 |

## components/ReadingHabitsPanel.vue   （2 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`rhp-panel-sub` | reading | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | light | `rgb(255, 255, 255)` | 模式 · 一致性 · 洞 |
| `.`rhp-btn` | reading | `rgb(184, 196, 160)` | `rgb(190, 193, 187)` (0.527) | 1.01/4.5 | dark | `rgb(70, 74, 61)` | 创建 |

## components/MindMapPanel.vue   （2 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`mm-panel-sub` | study | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | light | `rgb(255, 255, 255)` | 笔记结构化 · 层级展开 |
| `.`mm-empty` | study | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | light | `rgb(255, 255, 255)` | 还没有导图，创建一张或从 |

## components/OutputStatsPanel.vue   （2 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`ost-panel-sub` | output | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` | 类型 · 房间 · 时段 |
| `.`ost-hint` | output | `rgba(59, 55, 43, 0.5)` | `rgb(166, 166, 162)` (0.38) | 2.08/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` | 暂无输出记录，完成一次输 |

## components/GardenSocialPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`gsp-btn` | garden | `rgb(255, 255, 255)` | `rgb(212, 165, 116)` (0.422) | 2.23/4.5 | dark | `rgb(59, 59, 59)` | 添加 |

## components/JournalPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`jn-panel-sub` | seasonal | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` | 情绪追踪 · 季节反思  |

## components/RoomHeader.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`rh-kicker` | rest | `rgba(31, 27, 22, 0.8)` | `rgb(14, 10, 6)` (0.003) | 1.11/4.5 | light | `rgb(130, 128, 125)` | 工作间歇与休假 |

## components/RestQualityPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`rqp-freq-badge` | rest | `rgb(196, 106, 90)` | `rgb(43, 25, 19)` (0.013) | 4.43/4.5 | light | `rgb(201, 118, 103)` | 休息偏少 |

## components/EmptyState.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`hf-empty__title` | rest | `rgba(31, 27, 22, 0.9)` | `rgb(135, 133, 131)` (0.236) | 4.09/4.5 | light | `rgb(255, 255, 255)` | 尚无休憩记录。记下一笔休 |

## components/BreathOverlay.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`breath-phase-label` | goals | `rgba(31, 27, 22, 0.85)` | `rgb(194, 192, 190)` (0.529) | 2.36/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.97)` | 跟随呼吸 |

## components/HealthReportPanel.vue   ⚠️（并发脏文件，暂不改）   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`hrp-period` | body | `rgb(255, 255, 255)` | `rgb(148, 135, 252)` (0.307) | 2.95/4.5 | light | `rgb(255, 255, 255)` | 周报 |

## components/WorklogExportPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`we-panel-sub` | worklog | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | light | `rgb(255, 255, 255)` | 多格式导出 · 报告生成 |

## views/Settings.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`bg-preview__badge` | settings | `rgba(31, 27, 22, 0.85)` | `rgb(77, 75, 72)` (0.071) | 1.81/4.5 | light | `rgb(197, 196, 195)` | 默认 |

## components/WishAnchorPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`wa-panel-sub` | anchor | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | light | `rgb(255, 255, 255)` | 心愿单 · 倒计时 ·  |

## components/OutputSnapshotsPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`os-panel-sub` | output | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` | 本地备份 · 一键恢复 |

## components/OutputAdvancedPanel.vue   （1 元素）

| 类名 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 | 文本 |
|---|---|---|---|---|---|---|---|
| `.`oa-panel-sub` | output | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` | 多维过滤 · 预设 ·  |

