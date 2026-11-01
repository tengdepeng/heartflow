# 岁时阁视觉复盘 · 导出交付说明

> 导出阶段：Phase 5（导出交付）｜导出日期：2026-10-27
> 说明：本文件由主理人在 `export-specialist` 因 429 频率限制失败后直接完成（该成员未产出任何内容，此处不代其署名）。内容口径全部来自已验证的实证数据。

---

## 一、一句话交付概述

这是「岁时阁」**改造后视觉方向**的可交互高保真原型，用于评审与确认方向；**不是最终 Vue 代码**。真实落地路径见令牌方案 §5 三步迁移。

---

## 二、设计决策速查（D1–D8，已拍板）

| 决策 | 结果 | 在原型中的体现 |
|---|---|---|
| **D1** 岁时阁主色 | 中式色取代紫；关掉中式氛围回落全局紫 | `--sr-*` 独立族挂在 `.room-seasonal` 作用域；关闭后精确回落 `#7c6cf0` |
| **D2** 章节化 + 深内容折叠 | 章节化 + 低频深阅读折叠 | 8 个 `.sr-h2` 描金竖线章节；`details.deep-fold` 降首屏密度 |
| **D3** 首屏重组 | 今日历面 + 节气 + 节日 | 首屏三卡并列（历面 / 霜降时令 / 重阳·寒衣） |
| **D4** 中式氛围总开关 | 房间级总开关移至首屏，零强制 | 控制条 `#tradSwitch` + 设置面板 `#tradSwitch2` 双入口同真源 |
| **D5** 苔绿降级中性 | `#8a9a7a` 中性墨绿，不计色相族 | `--sr-moss` + 深内容内可见苔绿日志卡 |
| **D6** 数据编码色白名单 | 罗盘紫青 + 年方四彩只许语义位 | `.compass` / `.year-grid` 语义位渲染，标注「不计入族数」 |
| **D7** accent 分离 | `--sr-accent` 与 `--sr-accent-text` 两值 | 深浅底各自达标；四个包色**无一能同时在深浅底达标** ⇒ 分离是硬约束 |
| **D8** 四包 UI 双入口 | 首屏紧凑色卡 + 设置完整面板 | 共享 `state.pkg` 单一真源，`aria-pressed` 同步 |

---

## 三、质量审查结论

审查官（独立评审，fresh eyes）判定 **PASS · 19/25**，五维均 ≥3：

| 维度 | 分数 |
|---|---|
| 哲学 Philosophy | 5/5 |
| 层次 Hierarchy | 4/5 |
| 执行 Execution | 3/5 |
| 特异性 Specificity | 3/5 |
| 克制 Restraint | 4/5 |

**审查提出的 6 项 P1 已全部闭环**（含两处可信度硬伤：自检 C1 曾为硬编码常量、控制条曾在房间作用域外导致自身不随包变色）。P2 顺手项：年方浅蓝 cell 改深字、挂 `:focus-visible` 焦点环。

---

## 四、验收方式（真机 Playwright 探针，35 项全过）

探针脚本（可复现）：

- `../../audit/_hf_seasonal_proto_probe.mjs` —— **27 项**：四包深/浅 `--sr-accent` 精确命中、中式氛围关回落紫（深 `#7c6cf0` / 浅 `#6a5cd6`）、WCAG 强调色文字深浅底全 ≥4.6、四态几何（1280×900 与 411×915）0 重叠 / 0 横向溢出、0 console.error
- `../../audit/_hf_seasonal_proto_p1.mjs` —— **8 项**：苔绿元素可见且色值 `rgb(138,154,122)`、控制条纳入房间作用域且随包变色（jade 精确 `rgb(110,156,142)`）、TOC/控制条零重叠、开关真联动、C1 实算且常量已删

**WCAG 实测值**（与令牌方案独立复核逐位一致）：

| 包 | 深底文字 | 对比 | 浅底文字 | 对比 |
|---|---|---|---|---|
| 朱砂 vermilion | `#ce5f4f` | 4.60 | `#c5402e` | 4.68 |
| 青绿 jade | `#6e9c8e` | 5.83 | `#53766c` | 4.65 |
| 金碧 gold | `#b07a3c` | 4.88 | `#946632` | 4.62 |
| 月白 moon | `#5e86a1` | 4.63 | `#50738c` | 4.65 |
| 随节气（当前 10 月＝秋） | `#b07a3c` | 4.88 | `#946632` | 4.62 |

---

## 五、交付文件清单

| 文件 | 作用 |
|---|---|
| `project/artifacts/seasonal-review-prototype.html` | **主交付物**：单文件自包含可交互动效原型（34.7 KB，零外部依赖） |
| `project/artifacts/seasonal-review-prototype.v1.html` | **官方归档/分发基线**：主交付物的版本化干净副本（v1，与 `.html` 字节一致 34712 B，导出专家归档，内容零改动） |
| `project/artifacts/seasonal-review-tokens.css` | 房间级强调色轴令牌（真实落地参照，对应 `assets/seasonal-room.css`） |
| `project/docs/seasonal-accent-token-plan.md` | 令牌方案权威规格（771 行：12 token、D1–D8、WCAG 复核、§5 三步迁移） |
| `project/docs/seasonal-visual-review-requirements.md` | 需求摘要（543 行：现状实测、硬门 C1/C1b/A9/A10、口径） |
| `project/docs/seasonal-export-readme.md` | 本文件 |
| `../../audit/_hf_seasonal_proto_probe.mjs` / `../../audit/_hf_seasonal_proto_p1.mjs` | 真机验收探针（27 + 8 项） |

---

## 六、如何使用原型

浏览器直接打开 `seasonal-review-prototype.html`（无需服务器）：

1. **顶部控制条** —— 中式氛围总开关（关闭即回落紫）；四包色卡（朱砂 / 青绿 / 金碧 / 月白 / 随节气）；深底 / 浅底切换
2. **吸顶 TOC** —— 跳转到任意章节
3. **设置面板** —— 6 个超级自定义开关：术语词典 / 节气知识 / 罗盘年方 / 季节标记为**真联动**（真隐藏区块 / 切灰季节标记）；节气意境背景 / 七曜星宫标注为「示意开关（原型层级）」
4. **词典 / 节气抽屉** —— 点击展开；**深内容折叠** —— 默认收起
5. **页面末尾「自检记录」** —— 实时实算 WCAG 对比度、C1 色相族数、A10 外溢说明（非静态文案）

---

## 七、落地提示（真实 Vue 改造）

见 `seasonal-accent-token-plan.md` §5 三步迁移路径：

- **Step 1 基础设施（纯增量、零行为变化）**：新建 `assets/seasonal-room.css`（12 token 全局）、`modules/theme/accent-contrast.ts`（WCAG 助手）、`modules/almanac/use-seasonal-accent.ts`（注入 composable）；`StarChart.vue` 补 3 行 `accent-color`
- **Step 2 强调色轴贯通（改现有文件）**：`SeasonalRituals` 挂 `.room-seasonal` + Teleport 光茧层单独绑 `:style`（Teleport 后脱离作用域，`:deep()` 无效）；`AlmanacCalendar` 删 palette 类绑定与 `tradStyle` 双重注入；183 处按语义三类映射
- **Step 3 收尾**：144 处字面量归零、圆角 17+3+1 归位、8 个 `h3`→`h2`

### ★ 落地必须遵守的一条实施修正

方案 §2.3 原写「房间根 `:style` 注 `--sr-accent`，CSS 再 `[data-bg="light"]` 覆写」——**内联样式优先级恒胜任何样式表规则，浅底翻转会失效**。

正确写法：**内联只注 `--sr-*-deep` / `--sr-*-light` 两类数据属性**，真正的 `--sr-accent` / `--sr-accent-text` 由 CSS 用 `var()` 引用，浅底切换交给 `[data-bg="light"]` 选择器（纯 CSS，不需响应式深底态源）。原型与配套 tokens.css 均按此实现。

---

## 八、已知限制（如实记录）

1. 原型是**视觉方向**载体，未覆盖真实数据加载、真实路由、真实 13 屏内容密度。
2. 「节气意境背景 / 七曜星宫」两个开关在原型中为**示意**，真实落地时才接实际模块。
3. 四包 UI 仅演示**主色通道**；D6 数据色（罗盘/年方）在原型中为字面量，落地时应收敛到专用 token（`--sr-compass-*` / `--sr-year-*`）。
4. 中式字体栈（楷宋）未在原型中启用，属 P2 可选项，落地时再定。
