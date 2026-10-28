# W2 第十批-D（提亮批）候选清单 + 修复方案

> 生成自 `ui_probe_light_v5_post10c.json`（post-10C 浅底实测，全量 980 失败）。
> 筛选条件：失败项有效底色亮度 `lum(bgColor) < 0.6` = 深底深字 / 中灰底深字，共 **259** 元素（10-C 未触碰）。
> 其中：可归因干净文件 **259** / 并发脏文件（标 ⚠️，暂不改）**0** / 无法归因（跳过）**10** / 非 color 字形 **9** 已排除。

> **修复方向分布**：提亮文字（深底）**56** / 加深文字（中灰底）**39** / 提高 alpha（中灰底稀释字）**164**。`

## 通用规则（10-D 与 10-C 同构，深底仍逐字节不变）

1. 修法：`color: var(--w2-<类名>-fg, <原色>);` + `[data-bg="light"] .<类名> { --w2-<类名>-fg: <本单建议色>; }`。
2. fallback = 原色 ⇒ **深底渲染逐字节不变**（值守恒铁律保留）。仅浅底经 `[data-bg="light"]` 后代选择器调整文字。
3. 若元素底色在两主题均为深色（硬编码 chip），浅底提亮后深底仍用原暗字——属预期；深底该处若原已临界，归深底审计线，不在本批范围。
4. 浅底覆写必须用后代选择器 `[data-bg="light"] .cls`（裸选择器编译成 `[data-v-xxx]` 永不匹配）。
5. 不碰全局令牌（`--bg-surface` 等 deriveVars 翻转令牌勿动）、不碰 `:root`、不碰并发脏文件（⚠️ 标记者）。
6. 改完自查：`grep -n "data-bg=\"light\"" <file>` 应见新增覆写块；并提交前 `git diff --stat` 确认只含本单文件。
7. 不要 git add / commit，统一由主理人收口。

> 建议色由脚本按「目标比 need+0.5 余量、保持色相」算得，仅供起手；落地前请在真机探针复核 `ratio≥need`。

## App.vue   （38 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.hint-key` | 38 | 全部 19 路由 | `rgba(32, 20, 123, 0.4)` | `rgb(186, 184, 182)` (0.481) | 2.14/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` |

## components/AdvisorScheduler.vue   （27 实例 / 8 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.as-card-label` | 4 | advisors | `rgba(31, 27, 22, 0.35)` | `rgb(144, 145, 148)` (0.283) | 1.77/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.as-card-value` | 4 | advisors | `rgba(31, 27, 22, 0.85)` | `rgb(144, 145, 148)` (0.283) | 4.34/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.as-dispatch-hint` | 4 | advisors | `rgba(31, 27, 22, 0.61)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` |
| `.as-dispatch-label` | 4 | advisors | `rgba(31, 27, 22, 0.6)` | `rgb(32, 34, 41)` (0.016) | 1.05/4.5 | light | `rgb(146, 144, 142)` |
| `.as-progress-count` | 4 | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` |
| `.as-progress-label` | 4 | advisors | `rgba(31, 27, 22, 0.5)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` |
| `.as-section-title` | 2 | advisors | `rgba(31, 27, 22, 0.45)` | `rgb(32, 34, 41)` (0.016) | 1.04/4.5 | light | `rgb(146, 144, 142)` |
| `.as-title` | 1 | advisors | `rgba(31, 27, 22, 0.75)` | `rgb(32, 34, 41)` (0.016) | 1.06/4.5 | light | `rgb(146, 144, 142)` |

## components/NavTreeNode.vue   （19 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.nav-pill` | 19 | 全部 19 路由 | `rgba(31, 27, 22, 0.38)` | `rgb(187, 185, 183)` (0.487) | 2.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` |

## components/ClepsydraPanel.vue   （19 实例 / 8 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.clp-bar-name` | 1 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.clp-block-label` | 5 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.clp-btn` | 2 | worklog | `rgb(32, 20, 123)` | `rgb(132, 130, 145)` (0.229) | 3.84/4.5 | dark | `rgb(15, 9, 56)` |
| `.clp-empty` | 2 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.clp-goal-set-label` | 1 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.clp-state-name` | 3 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.clp-sub` | 1 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.clp-tab` | 4 | worklog | `rgb(32, 20, 123)` | `rgb(132, 130, 145)` (0.229) | 3.84/4.5 | dark | `rgb(15, 9, 56)` |

## components/LightPracticePanel.vue   （18 实例 / 8 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.lp-card-desc` | 4 | goals | `rgba(31, 27, 22, 0.45)` | `rgb(201, 200, 200)` (0.579) | 2.55/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` |
| `.lp-card-period` | 4 | goals | `rgba(31, 27, 22, 0.3)` | `rgb(201, 200, 200)` (0.579) | 1.81/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` |
| `.lp-dur-mini` | 4 | goals | `rgba(31, 27, 22, 0.61)` | `rgb(201, 200, 200)` (0.579) | 3.83/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` |
| `.lp-duration-chip` | 1 | goals | `rgba(31, 27, 22, 0.72)` | `rgb(140, 139, 138)` (0.259) | 3.31/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lp-mark-done` | 1 | goals | `rgb(32, 20, 123)` | `rgb(137, 135, 143)` (0.246) | 4.09/4.5 | dark | `rgb(20, 12, 75)` |
| `.lp-type-mini` | 1 | goals | `rgba(31, 27, 22, 0.61)` | `rgb(201, 200, 200)` (0.579) | 3.83/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` |
| `.section-label` | 1 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.section-note` | 2 | goals | `rgba(31, 27, 22, 0.35)` | `rgb(146, 145, 145)` (0.284) | 1.77/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/MeditationTimerPanel.vue   （17 实例 / 5 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.mt-btn` | 1 | goals | `rgb(32, 20, 123)` | `rgb(144, 143, 142)` (0.275) | 4.48/4.5 | dark | `rgb(26, 16, 100)` |
| `.mt-dur-btn` | 4 | goals | `rgb(32, 20, 123)` | `rgb(121, 118, 138)` (0.189) | 3.3/4.5 | dark | `rgb(32, 20, 123)` |
| `.mt-duration-label` | 1 | goals | `rgba(31, 27, 22, 0.61)` | `rgb(144, 143, 142)` (0.275) | 2.8/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.mt-state-label` | 1 | goals | `rgba(31, 27, 22, 0.61)` | `rgb(144, 143, 142)` (0.275) | 2.8/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.mt-type-name` | 10 | goals | `rgba(31, 27, 22, 0.65)` | `rgb(199, 199, 199)` (0.571) | 4.24/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.96)` |

## components/TimeBlockPanel.vue   （15 实例 / 6 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.tbp-empty` | 2 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.tbp-gridlabel` | 9 | worklog | `rgba(32, 20, 123, 0.35)` | `rgb(150, 150, 150)` (0.305) | 1.76/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 1.00)` |
| `.tbp-manual-head` | 1 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.tbp-mode` | 1 | worklog | `rgb(32, 20, 123)` | `rgb(129, 127, 144)` (0.219) | 3.72/4.5 | dark | `rgb(11, 7, 41)` |
| `.tbp-sub` | 1 | worklog | `rgba(31, 27, 22, 0.85)` | `rgb(148, 148, 148)` (0.296) | 4.49/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.tbp-today` | 1 | worklog | `rgb(32, 20, 123)` | `rgb(139, 137, 146)` (0.255) | 4.22/4.5 | dark | `rgb(22, 13, 83)` |

## components/WorklogRewardPanel.vue   （11 实例 / 7 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.wrp-block-label` | 2 | worklog | `rgba(255, 246, 224, 0.45)` | `rgb(120, 117, 110)` (0.178) | 2.1/4.5 | light | `rgb(255, 255, 255)` |
| `.wrp-bridge-estimate` | 1 | worklog | `rgba(232, 192, 96, 0.6)` | `rgb(120, 117, 110)` (0.178) | 1.85/4.5 | light | `rgb(255, 255, 255)` |
| `.wrp-btn` | 1 | worklog | `rgb(232, 192, 96)` | `rgb(185, 185, 183)` (0.484) | 1.14/4.5 | dark | `rgb(80, 66, 33)` |
| `.wrp-config-label` | 4 | worklog | `rgba(255, 246, 224, 0.55)` | `rgb(185, 185, 183)` (0.484) | 1.42/4.5 | dark | `rgb(70, 67, 61)` |
| `.wrp-sub` | 1 | worklog | `rgba(232, 192, 96, 0.5)` | `rgb(116, 114, 110)` (0.169) | 1.72/4.5 | light | `rgb(255, 255, 255)` |
| `.wrp-tag` | 1 | worklog | `rgb(138, 154, 122)` | `rgb(119, 120, 112)` (0.185) | 1.48/4.5 | dark | `rgb(138, 154, 122)` |
| `.wrp-title` | 1 | worklog | `rgba(255, 246, 224, 0.92)` | `rgb(116, 114, 110)` (0.169) | 4.05/4.5 | light | `rgb(255, 255, 255)` |

## components/RestFocusLinkPanel.vue   （8 实例 / 5 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.rfl-badge` | 1 | rest | `rgb(196, 106, 90)` | `rgb(54, 31, 24)` (0.018) | 4.06/4.5 | light | `rgb(204, 127, 113)` |
| `.rfl-empty` | 1 | rest | `rgb(216, 232, 216)` | `rgb(106, 103, 99)` (0.137) | 2.64/4.5 | light | `rgb(236, 244, 236)` |
| `.rfl-field-label` | 3 | rest | `rgb(216, 232, 216)` | `rgb(95, 92, 87)` (0.108) | 3.23/4.5 | light | `rgb(216, 232, 216)` |
| `.rfl-hint` | 2 | rest | `rgb(216, 232, 216)` | `rgb(106, 103, 99)` (0.137) | 2.64/4.5 | light | `rgb(236, 244, 236)` |
| `.rfl-sub` | 1 | rest | `rgb(216, 232, 216)` | `rgb(95, 92, 87)` (0.108) | 3.23/4.5 | light | `rgb(216, 232, 216)` |

## components/LightVeinPanel.vue   （8 实例 / 4 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.lvp-empty` | 1 | goals | `rgba(31, 27, 22, 0.84)` | `rgb(146, 145, 145)` (0.284) | 4.3/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lvp-sub` | 1 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lvp-tier-name` | 3 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(140, 139, 143)` (0.26) | 4.1/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lvp-tier-pct` | 3 | goals | `rgb(32, 20, 123)` | `rgb(140, 139, 143)` (0.26) | 4.28/4.5 | dark | `rgb(23, 14, 88)` |

## components/BookReviewsPanel.vue   （8 实例 / 7 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.brv-block-label` | 1 | reading | `rgba(255, 246, 230, 0.45)` | `rgb(120, 117, 113)` (0.179) | 2.1/4.5 | light | `rgb(255, 255, 255)` |
| `.brv-count` | 1 | reading | `rgba(138, 122, 106, 0.7)` | `rgb(119, 117, 113)` (0.178) | 1.08/4.5 | light | `rgb(255, 255, 255)` |
| `.brv-empty` | 1 | reading | `rgba(255, 246, 230, 0.45)` | `rgb(119, 117, 113)` (0.178) | 2.11/4.5 | light | `rgb(255, 255, 255)` |
| `.brv-sub` | 1 | reading | `rgba(138, 122, 106, 0.6)` | `rgb(119, 117, 113)` (0.178) | 1.06/4.5 | light | `rgb(255, 255, 255)` |
| `.brv-tab` | 2 | reading | `rgb(184, 160, 136)` | `rgb(122, 118, 112)` (0.183) | 1.82/4.5 | light | `rgb(255, 255, 255)` |
| `.brv-title` | 1 | reading | `rgba(255, 246, 230, 0.92)` | `rgb(119, 117, 113)` (0.178) | 3.91/4.5 | light | `rgb(255, 255, 255)` |
| `.brv-toggle` | 1 | reading | `rgba(138, 122, 106, 0.7)` | `rgb(120, 117, 113)` (0.179) | 1.07/4.5 | light | `rgb(255, 255, 255)` |

## components/MeditationAudioPanel.vue   （7 实例 / 3 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.cat-tab` | 3 | goals | `rgb(79, 70, 229)` | `rgb(70, 66, 81)` (0.058) | 1.54/4.5 | light | `rgb(183, 179, 244)` |
| `.panel-subtitle` | 1 | goals | `rgb(107, 114, 128)` | `rgb(65, 60, 53)` (0.046) | 2.26/4.5 | light | `rgb(172, 176, 183)` |
| `.panel-title` | 3 | goals | `rgb(31, 27, 22)` | `rgb(65, 60, 53)` (0.046) | 1.57/4.5 | light | `rgb(177, 175, 173)` |

## components/VersionHistoryPanel.vue   （7 实例 / 4 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.vhp-block-label` | 1 | study | `rgba(31, 27, 22, 0.5)` | `rgb(156, 155, 154)` (0.328) | 2.43/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.vhp-config-toggle` | 1 | study | `rgba(31, 27, 22, 0.5)` | `rgb(156, 155, 154)` (0.328) | 2.43/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.vhp-stat-label` | 4 | study | `rgba(31, 27, 22, 0.45)` | `rgb(154, 155, 151)` (0.325) | 2.2/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.vhp-subtitle` | 1 | study | `rgba(31, 27, 22, 0.45)` | `rgb(156, 155, 154)` (0.328) | 2.21/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/LightMilestoneTrail.vue   （6 实例 / 5 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.lmt-btn` | 2 | goals | `rgb(32, 20, 123)` | `rgb(135, 133, 142)` (0.239) | 3.97/4.5 | dark | `rgb(18, 11, 68)` |
| `.lmt-empty` | 1 | goals | `rgba(31, 27, 22, 0.84)` | `rgb(146, 145, 145)` (0.284) | 4.3/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lmt-empty-sm` | 1 | goals | `rgba(31, 27, 22, 0.8)` | `rgb(146, 145, 145)` (0.284) | 4.01/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lmt-group-label` | 1 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lmt-sub` | 1 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/BookRecommendationsPanel.vue   （6 实例 / 5 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.brp-empty` | 1 | reading | `rgba(255, 246, 230, 0.45)` | `rgb(119, 117, 113)` (0.178) | 2.11/4.5 | light | `rgb(255, 255, 255)` |
| `.brp-hint` | 1 | reading | `rgba(255, 246, 230, 0.4)` | `rgb(119, 117, 113)` (0.178) | 1.96/4.5 | light | `rgb(255, 255, 255)` |
| `.brp-sub` | 1 | reading | `rgba(138, 122, 106, 0.6)` | `rgb(119, 117, 113)` (0.178) | 1.06/4.5 | light | `rgb(255, 255, 255)` |
| `.brp-tab` | 2 | reading | `rgb(184, 160, 136)` | `rgb(122, 118, 112)` (0.183) | 1.82/4.5 | light | `rgb(255, 255, 255)` |
| `.brp-title` | 1 | reading | `rgba(255, 246, 230, 0.92)` | `rgb(119, 117, 113)` (0.178) | 3.91/4.5 | light | `rgb(255, 255, 255)` |

## components/LettersPanel.vue   （6 实例 / 2 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.lt-stat-label` | 3 | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | dark | `rgb(35, 35, 35)` |
| `.lt-stat-num` | 3 | study | `rgb(255, 255, 255)` | `rgb(144, 145, 148)` (0.283) | 3.14/4.5 | dark | `rgb(35, 35, 35)` |

## components/SeasonalBridgePanel.vue   （5 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.sbp-rec-pri` | 5 | seasonal | `rgb(196, 106, 90)` | `rgb(203, 180, 172)` (0.483) | 1.92/4.5 | dark | `rgb(101, 55, 46)` |

## views/DailyAnchor.vue   （5 实例 / 2 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.pool-hint` | 1 | anchor | `rgba(32, 20, 123, 0.18)` | `rgb(196, 194, 191)` (0.541) | 1.39/4.5 | darken(raise alpha) | `rgba(32, 20, 123, 0.98)` |
| `.quick-pill` | 4 | anchor | `rgba(31, 27, 22, 0.45)` | `rgb(186, 184, 182)` (0.481) | 2.44/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` |

## views/EmotionGarden.vue   （3 实例 / 3 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.filter-pill` | 1 | garden | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.lod-level` | 1 | garden | `rgba(42, 60, 48, 0.8)` | `rgb(193, 201, 192)` (0.569) | 4.43/4.5 | darken(raise alpha) | `rgba(42, 60, 48, 1.00)` |
| `.yp-toggle` | 1 | garden | `rgba(31, 27, 22, 0.5)` | `rgb(186, 184, 182)` (0.481) | 2.74/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.98)` |

## views/Rest.vue   （3 实例 / 3 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.hf-btn-add` | 1 | rest | `rgb(32, 20, 123)` | `rgb(41, 28, 15)` (0.013) | 1.15/4.5 | light | `rgb(141, 135, 188)` |
| `.reminder-empty` | 1 | rest | `rgba(62, 52, 40, 0.45)` | `rgb(14, 10, 6)` (0.003) | 1.18/4.5 | light | `rgb(134, 127, 120)` |
| `.rest-season-badge` | 1 | rest | `rgb(32, 20, 123)` | `rgb(28, 19, 11)` (0.007) | 1.26/4.5 | light | `rgb(134, 127, 183)` |

## views/LightPavilion.vue   （3 实例 / 3 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.lp-btn` | 1 | goals | `rgb(32, 20, 123)` | `rgb(135, 133, 142)` (0.239) | 3.97/4.5 | dark | `rgb(18, 11, 68)` |
| `.section-add-btn` | 1 | goals | `rgb(32, 20, 123)` | `rgb(137, 135, 143)` (0.246) | 4.09/4.5 | dark | `rgb(20, 12, 75)` |
| `.section-count` | 1 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(137, 135, 143)` (0.246) | 3.95/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/SkillGapArchivePanel.vue   （2 实例 / 2 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.sgp-badge` | 1 | career | `rgba(31, 27, 22, 0.85)` | `rgb(139, 137, 143)` (0.254) | 4.05/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.sgp-empty` | 1 | career | `rgba(31, 27, 22, 0.85)` | `rgb(146, 145, 145)` (0.284) | 4.37/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/ReadingHabitsPanel.vue   （2 实例 / 2 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.rhp-btn` | 1 | reading | `rgb(184, 196, 160)` | `rgb(190, 193, 187)` (0.527) | 1.01/4.5 | dark | `rgb(70, 74, 61)` |
| `.rhp-panel-sub` | 1 | reading | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/MindMapPanel.vue   （2 实例 / 2 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.mm-empty` | 1 | study | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |
| `.mm-panel-sub` | 1 | study | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/OutputStatsPanel.vue   （2 实例 / 2 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.ost-hint` | 1 | output | `rgba(59, 55, 43, 0.5)` | `rgb(166, 166, 162)` (0.38) | 2.08/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` |
| `.ost-panel-sub` | 1 | output | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` |

## components/GardenSocialPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.gsp-btn` | 1 | garden | `rgb(255, 255, 255)` | `rgb(212, 165, 116)` (0.422) | 2.23/4.5 | dark | `rgb(59, 59, 59)` |

## components/JournalPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.jn-panel-sub` | 1 | seasonal | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` |

## components/RoomHeader.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.rh-kicker` | 1 | rest | `rgba(31, 27, 22, 0.8)` | `rgb(14, 10, 6)` (0.003) | 1.11/4.5 | light | `rgb(130, 128, 125)` |

## components/RestQualityPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.rqp-freq-badge` | 1 | rest | `rgb(196, 106, 90)` | `rgb(43, 25, 19)` (0.013) | 4.43/4.5 | light | `rgb(201, 118, 103)` |

## components/EmptyState.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.hf-empty__title` | 1 | rest | `rgba(31, 27, 22, 0.9)` | `rgb(135, 133, 131)` (0.236) | 4.09/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/BreathOverlay.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.breath-phase-label` | 1 | goals | `rgba(31, 27, 22, 0.85)` | `rgb(194, 192, 190)` (0.529) | 2.36/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 0.97)` |

## components/HealthReportPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.hrp-period` | 1 | body | `rgb(255, 255, 255)` | `rgb(148, 135, 252)` (0.307) | 2.95/4.5 | dark | `rgb(40, 40, 40)` |

## components/WorklogExportPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.we-panel-sub` | 1 | worklog | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## views/Settings.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.bg-preview__badge` | 1 | settings | `rgba(31, 27, 22, 0.85)` | `rgb(77, 75, 72)` (0.071) | 1.81/4.5 | light | `rgb(197, 196, 195)` |

## components/WishAnchorPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.wa-panel-sub` | 1 | anchor | `rgba(31, 27, 22, 0.82)` | `rgb(148, 148, 148)` (0.296) | 4.26/4.5 | darken(raise alpha) | `rgba(31, 27, 22, 1.00)` |

## components/OutputSnapshotsPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.os-panel-sub` | 1 | output | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` |

## components/OutputAdvancedPanel.vue   （1 实例 / 1 类）

| 类名 | 实例数 | 路由 | 当前 color | 底色 bgColor (lum) | ratio/need | 方向 | 建议色 |
|---|---|---|---|---|---|---|---|
| `.oa-panel-sub` | 1 | output | `rgba(59, 55, 43, 0.55)` | `rgb(166, 166, 162)` (0.38) | 2.26/4.5 | darken(raise alpha) | `rgba(59, 55, 43, 1.00)` |

