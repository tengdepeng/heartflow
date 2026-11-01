# 岁时阁 · 语境强调色与令牌收敛方案

> 作者：设计系统专家（彩格调）｜阶段：Phase 2（令牌方案）｜依据：Phase 1 需求摘要 + 主理人真机探针底本 + 全仓源码实证
> 标注约定：**【实证】**＝源码/探针可直接验证；**【推断】**＝基于机制的判断

---

## ★ 决策锁定（用户滕已拍板，2026-10-27）

| 决策 | 拍板结果 | 对本方案的约束 |
|---|---|---|
| D1 岁时阁主色 | **A 中式色取代紫** | 采用「房间级强调色轴 `--sr-*` 族」；关掉中式氛围回落全局紫 |
| D5 苔绿系 `#8a9a7a` | **C 降级为中性墨绿** | 保留识别度，不计色相族 |
| D6 罗盘紫青 + 年方四彩 | **B 保留为数据编码色 + 白名单** | 方位/年方语义编码正交于品牌主色，**不计入**「一屏单主色」的色相族统计 |
| D7 accent 拆分 | **B 分离** | `--sr-accent` 与 `--sr-accent-text` 两值，深浅底各自达标 |
| D8 四包 UI 位置 | **C 双入口** | 房间首屏紧凑色卡 + 设置页完整面板，**共用同一单一真源** |

**D7 的独立复核（主理人另算一遍 WCAG，不采信转述）**
| 包 | 原色 | 深底 `#1a1612` | 浅底 `#f7f6f2` |
|---|---|---|---|
| vermilion | `#c5402e` | **3.55 ✗** | 4.68 ✓ |
| jade | `#6e9c8e` | 5.83 ✓ | **2.85 ✗** |
| gold | `#b07a3c` | 4.88 ✓ | **3.41 ✗** |
| moon | `#5c84a0` | 4.51 ✓ | **3.69 ✗** |

⇒ 4 个包**无一能同时在深浅底达标** ⇒ 合并必有一端违规 ⇒ 分离是硬约束，非偏好。

深底提亮通道（`--sr-accent-text`，目标 ≥4.6）：
`vermilion #c5402e→#ce5f4f`(t=.160)｜`jade #6e9c8e` 原色达标(5.83)｜`gold #b07a3c` 原色达标(4.88)｜`moon #5c84a0→#5e86a1`(t=.014)

浅底压深通道（`--sr-accent`，目标 ≥4.6）：
`vermilion #c5402e` 原色达标(4.68)｜`jade #6e9c8e→#53766c`(t=.242)｜`gold #b07a3c→#946632`(t=.160)｜`moon #5c84a0→#50738c`(t=.126)

**D6 的白名单口径**：验收指标 C1「非中性色相族数」须加脚注——**数据可视化编码色不计入**（罗盘紫青 5 处 + 年方四彩 19 处），否则任何主色下罗盘都要重设计。

> **★ D6 口径加固（2026-02，与对端 discovery-analyst 交叉校验后收紧）**
> 豁免的**不是「色相」，是「语义位」**。只写「数据色不计入」会被绕过：实施者把罗盘紫用作卡片边框 ⇒ **C1 数字达标而实际仍三色同屏**。
> ⇒ 豁免必须**同时**绑定两条硬约束：
> ① **收敛到各自专用 token**（`--sr-compass-*` 方位 / `--sr-year-*` 年方 / `--sr-season-*` 季节标记）—— 不得继续用字面量；
> ② **只许在语义位出现，不外溢到非数据元素**（卡片边框 / 底纹 / 按钮 / 标题描边一律不适用）。
> 豁免清单为 **3 类**：① 方位指针 ② 年方四彩 ③ **季节标签 / 进度条标记色**。

**D5 的落地**：苔绿去饱和至近中性墨绿，**不计色相族**；不统一到主强调（保住「日志=静默记录」的产品识别）。

> **★ D5 的前置条件（不可拆分执行）**：苔绿降饱和后要「不计色相族」，**前提是 C1 的「中性」判定口径必须明确包含「已批准降饱和为中性的识别色」**。
> ⇒ **必须两件事同时做**：① 苔绿去饱和 → ② C1「中性」定义增补该条款。
> **只做①不做② ⇒ 苔绿仍在但被算成第三族 ⇒ C1 门槛破**。此条与对端需求摘要 §7 决策 5 同源，两份文档须同步改。

---

> 作者：设计系统专家（彩格调）｜日期：2026-03｜阶段：Phase 2（令牌方案）
> 方法：**全部结论来自源码实证**（逐文件读取 + grep 统计 + WCAG 对比度计算），不含印象式描述
> 标注约定：**【实证】**＝代码可直接验证｜**【计算】**＝本轮用 WCAG 公式实算｜**【判断】**＝设计决策建议
> **修订 2**：并入主理人《实测底本》（`audit/岁时阁视觉复盘-实测底本.md`）与两轮补充证据，新增 §2.9 隔离手法五路径对比、§5 增补；硬编码计数改用双口径（见 §1.5）
> **修订 3**（2026-02）：与对端 `seasonal-visual-review-requirements.md` 交叉校验后修订 —— ① 圆角 `50%` 由 **14 处修正为 17 处**（补 `StarChart.vue:914`）；② 新增 **A10 外溢门**探针（其余房间 `--accent` 恒 `#7c6cf0` + 截图 diff = 0）；③ D5 / D6 白名单口径**加固为可执行条件**；④ Q1 状态改为已锁定

---

## 0. 结论先行

| # | 结论 | 依据 |
|---|---|---|
| 1 | **四包与四季不应合并，应正交化。** 四包=用户主权的主调（房间级、可持久化）；四季=日期派生的语义标记色（自动变、非强调）。合并会直接杀死「随节气」这个选项——它恰是二者的交叉点。 | 【实证】`seasonal-mood.ts:101-106` 与 `seasonal-theme.ts:41-46` 共享 3 组 hex（jade==spring / gold==autumn / moon==winter），但 `PALETTE_ACCENT` 与 `SEASON_ACCENT` 是两个独立导出，语义不同 |
| 2 | **全局紫蓝 accent 一个字节都不改。** 用 `.room-seasonal` 作用域 class + 全局 CSS 里的变量重声明做隔离。 | 【实证】`stores/style.ts:252/309` 在 `documentElement` 上 `setProperty('--accent', ...)`（内联）。内联只作用于 documentElement 自身；后代 `.room-seasonal` 上的显式声明**胜过继承值**，故 `.room-seasonal { --accent: X }` 必然生效且不外溢 |
| 3 | **四包未贯通整页的根因不是「令牌缺失」，是「类挂载位置」。** `.ac-traditional` / `.ac-pal-*` 只挂在 `AlmanacCalendar.vue:271` 的根 `<section>` 上，CSS 变量沿 DOM 树继承 ⇒ 同页其余 10 个面板天然拿不到。 | 【实证】grep `.ac-traditional` 类绑定 → 全仓仅 `AlmanacCalendar.vue:271` 一处 |
| 4 | **`hf:almanac:trad-palette` 取不到值是探针类别错误，不是 bug。** 它是 KV 键不是 CSS 变量。KV 侧机制完好。 | 【实证】`engine/storage/kv.ts` → `loadSchema().kvStore[key]` → localStorage `heartflow:storage`。`getComputedStyle` 读它必空 |
| 5 | **真正的贯通断点是：`SeasonalRituals.vue` 读了 `tradPalette` 却从未应用到 DOM。** 它只喂给 `seasonalMoodOf()` 算背景色 → 这正是「背景暖红 + 正文紫」的机制。 | 【实证】`SeasonalRituals.vue:448` 读 → `:451` 只用于 mood；模板中无任何 `.ac-pal-*` / `--ac-trad-*` 绑定 |
| 6 | **星盘滑块纯蓝 `#0d6efd` = Chromium UA 默认 `accent-color`。** 全仓零命中该字面量；根因是 `StarChart.vue` 三个 `type="range"` 无 `accent-color`，且 `design-tokens.css:723` 的移动端触控规则**明确排除** `input[type=range]`。 | 【实证】`grep -rn 0d6efd` 全仓 0 命中；`StarChart.vue:757/770/782` 三处 range；`StarChart.vue` 无 accent-color 声明 |
| 7 | **紫蓝不是「视觉主角」。** 装饰 SVG 透明度仅 0.03–0.06，感知极弱。一屏三色的真正主角是「紫边框卡片 + 朱砂月历 + 蓝滑块」。 | 【实证】`SeasonalRituals.vue` 装饰 SVG `opacity="0.03~0.06"`；而 183 处 `var(--accent*)` 中 53 处是边框、47 处是底纹 → 紫在**卡片语言**上是主色 |
| 8 | **圆角问题比预估轻得多**：3/4 套已命中现有刻度（lg/md/sm），真正越界只有 `50%`(17处) + 字面 `2px`(3处) + 字面 `999px`(1处)。 | 【实证】grep `border-radius:` 于 16 个岁时阁文件（2026-02 复核：17 处，含 `StarChart.vue:914` 天区圆盘） |
| 9 | **H2 应回归项目既有惯例 `.section-title`（Settings.vue:1794，20 视图在用），不发明新样式。** | 【实证】`Settings.vue:1794-1799` |
| 10 | ★ **隔离手法有五条路径，推荐「`--sr-accent` 独立族 + 消费点改名」（路径 3）；`useDesignTokens` 只承载数值刻度（路径 5），因为它是纯数值体系、完全不支持颜色。** | 【实证】`design-tokens/schema.ts` `toCssVars()` 首行 `if (typeof v !== 'number' \|\| !Number.isFinite(v)) continue`；`TOKEN_DEFS` 49 条全是数值刻度。详见 §2.8 |
| 11 | ★ **`useRoomStyle.deriveRoomVars` 缺 16 项**（`--accent-text` 提亮通道 + `LIGHT_FLIP` 浅底翻转全缺 + 7 个文字阶 + 3 项杂项）⇒ **任何用材料工坊覆 accent 的用户，强调色文字会与边框脱钩、浅底不可读。这是影响全站的独立 bug，不止岁时阁。** | 【实证】`useRoomStyle.ts:55-76` 对比 `stores/style.ts:96-139` + `:148-170` |
| 12 | ★ **查实一处此前无人发现的语义缺陷：四季标记色有 3 套并行字面量实现，且「春」色当前是紫（跟随全局 accent），「夏」借用了 `--danger` 语义通道。** | 【实证】`SeasonalRituals.vue:1515-1527` / `:1078-1090` / `SeasonalArchivePanel.vue:218-221` 三处并行 |
| 13 | ★ **硬编码计数有两个口径：306（含走令牌的 `rgba(var(…))` 组合）vs 144（纯字面量）。真正需迁移的是 144 处，不是 306 处（差 2.1 倍）。** | 【实证】口径 A/B 双算，见 §1.5 / §4.1 |
| 14 | ★ **「隔离机制正确」不等于「不会外溢」。** 必须有可测的 A10 外溢门：进任意 ≥5 个其它房，`documentElement` 的 `--accent` 恒为 `#7c6cf0` 且该房截图 diff = 0。**此项不得用推理代替实测。** | 【实证】`stores/style.ts:234` 在 `documentElement` 上 `setProperty`；后代 `.room-seasonal` 显式声明胜过继承值 —— 机制推导成立，但机制 ≠ 无副作用 |
| 15 | ★ **白名单豁免的是「语义位」不是「色相」。** 只写「数据色不计入」会被绕过（把罗盘紫用作卡片边框 ⇒ 数字达标但仍三色同屏）。豁免必须绑定「① 收敛到专用 token ② 只许在语义位出现、不外溢」。 | 【判断】+ 对端需求摘要 C1-注 同源；3 类豁免：方位指针 / 年方四彩 / 季节标签与进度条标记色 |

---

## 1. 令牌现状审计（实证）

### 1.1 `design-tokens.css` 语义层级清单（16 族）

| 族 | Token 名 | 深浅底行为 |
|---|---|---|
| **① 基础色 / 表面** | `--bg-primary(-rgb)` `--bg-secondary` `--bg-card` `--bg-card-hover(-rgb)` `--bg-surface` `--bg-elevated` `--bg-input` `--bg-deep(-rgb)` `--bg-deepest(-rgb)` `--bg-surface-alt` `--bg-panel(-rgb)` `--bg-card-rgb` | 浅底块翻转：`--bg-panel`/`--bg-panel-rgb`/`--bg-deep`/`--bg-deepest`/`--bg-surface-alt`/`--bg-elevated`/`--bg-input` |
| **② 文字** | `--text-primary(-rgb)` `--text-secondary` `--text-muted` `--text-high` `--text-medium(-rgb)` `--text-dim` `--text-bright` `--text-faint` `--text-low` `--text-disabled` `--text-muted-alt` | 浅底块**全量翻转**为暖墨 `rgba(31,27,22,α)`，α 上调（W2 第十批-B） |
| **③ 强调** | `--accent` `--accent-rgb` `--accent-dim` `--accent-glow` `--accent-cyan` `--accent-blue` `--accent-purple` `--accent-text-rgb` `--accent-text` `--accent2(-rgb)` | **⚠️ 浅底块无覆盖** → 由 JS `applyEnvironmentConfig` 的 `deepenForLight()` 负责（style.ts:183-222）。这是唯一「深浅两套值不同源」的族 |
| **④ 语义状态** | `--success(-rgb)` `--success-light(-rgb)` `--danger(-rgb)` `--error(-rgb)` `--warning` | 不翻转 |
| **⑤ 半透明叠加阶** | `--hf-overlay-white-1..12` `--hf-overlay-black-1..13` `--hf-black-rgb` `--hf-white(-rgb)` `--hf-ink-white-rgb` | 浅底块翻转 white-1..9（白叠加在浅底不可见→压暗）；white-10/11/12 **不翻转**（语义分化，46 处作前景） |
| **⑥ 墨色通道** | `--hf-ink-{warm,cool,azure,moss,rose,sand,gray}-R-G-B-rgb` × 35 | 浅底块全量翻转为同色相深墨（对比度 ≥ 9.79） |
| **⑦ 强档前景** | `--hf-ink-strong-1..3` | 浅底翻转（4.51 / 6.46 / 10.02） |
| **⑧ 彩色前景** | `--hf-ink-warm-232-192-96-rgb` 等 × 14 | 浅底保色相自适应压深（≥ 4.64） |
| **⑨ 几何刻度** | 圆角 `--hf-r-hair(2) xs(4) sm(8) md(10) lg(16) badge(20) device(32) pill(999)`<br>间距 `--hf-s-xxs(2)..6xl(64)`<br>字号 `--hf-f-micro(8)..7xl(48)`<br>控件高 `--hf-ctrl-btn(40) input(40) mini(26)`<br>图标 `--hf-icon-micro(14)..2xl(32)`<br>字重 `--hf-fw-thin(200)..extrabold(800)` | 不翻转（几何） |
| **⑩ 动效** | 基名 `--hf-duration-xs(100ms)..3xl(600ms)`<br>派生 `--hf-motion-xs..3xl`（= 基名 ÷ `--hf-animate-speed`）<br>缓动 `--hf-ease-linear/base/in/out/in-out/smooth/spring/soft/expo/sine/out-soft` | 不翻转 |
| **⑪ 层级 / 投影** | `--hf-z-base..toast`(7) `--z-base..aura`(11) `--hf-shadow-xs..2xl/drawer`(7) `--shadow` `--shadow-glow` | 浅底块翻转全部 `--hf-shadow-*`（浓度下调，档位结构不变） |
| **⑫ 中式色板** | `--hf-c-cinnabar(#c5402e) gold(#d4a574) indigo(#5c84a0) jade(#6e9c8e) ochre(#b07a3c) iris(#9a7ab0) ink(#161412) rice(#e8e0d8) paper(#1d1813)` + 各 `-rgb` | 浅底仅翻转 `--hf-c-paper`(→#f3ece0) 与 `--hf-c-indigo`(→#3e6b86) |
| **⑬ 中式氛围** | `--ac-trad-accent(-rgb)` `--ac-trad-gold(-rgb)` `--ac-trad-texture(.05)` `--ac-trad-ink(.08)` `--ac-trad-ink-bloom(.16)` `--ac-trad-font` `--ac-trad-shine(5s)` `--ac-trad-noise` | **⚠️ 完全无浅底覆盖** → 浅底下四包色作文字直接不可读（见 §2.4） |
| **⑭ 品牌色** | `--brand-dark/light/mid-gray/light-gray/orange/blue/green` | 不翻转（Anthropic 点缀） |
| **⑮ 面板契约** | `--hf-primary` `--hf-surface` `--hf-border` `--hf-radius` `--hf-shadow` `--hf-text` `--hf-text-muted` `--hf-bg` `--hf-ring-focus` `--card-bg` `--card-border` | 浅底块翻转 `--hf-surface` `--hf-bg` `--hf-text-muted` `--card-bg` |
| **⑯ 琥珀色阶 / 画布** | `--amber-50..900` `--canvas-alpha` `--ambient-glow-alpha` `--ambient-grain-alpha` `--ambient-dust-alpha` `--app-bg-alpha` | 不翻转 |

> **审计要点 1**：语义层级**完备度很高**（尤其 ⑤⑥⑦⑧ 叠加/墨色/前景通道的治理已非常细致）。缺的不是「层级」，是「**房间作用域的强调色轴**」。

### 1.2 `--accent` 的定义、消费与局部覆盖可行性

**定义（三层，运行时优先级从高到低）**

| 层 | 位置 | 值 | 是否生效 |
|---|---|---|---|
| ① JS 内联（最高） | `stores/style.ts:252` / `:309` → `documentElement.style.setProperty('--accent', …)` | 风格包 `default-gravity` 的 `#7c6cf0` | ✅ **运行时唯一真源** |
| ② JS 内联（次高） | `stores/style.ts:102` `deriveVars()` → `applyPack()` 内联 | 同上 | ✅ |
| ③ 静态 :root | `design-tokens.css:43` | `#d4a574`（暖琥珀） | ❌ **被 ① ② 覆盖，运行时是死的** |

> **审计要点 2**：`:root` 里那套「深夜食堂 · 暖琥珀主题」注释与 90+ 处暖琥珀系字面量（`#d4a574` × 9、`#e8e0d8` × 8…）**全部是历史遗留**。运行时视觉基线是紫 `#7c6cf0`。这是「分裂」的第一性来源：**CSS 声明的是一套，JS 运行时给的是另一套，没有任何一处声明「当前生效的是哪套」**。

**消费（岁时阁 16 文件，183 处 `var(--accent*)`）**

| 文件 | `--accent` | `--accent-rgb` | 备注 |
|---|---|---|---|
| `views/SeasonalRituals.vue` | 102 | 75 | **房间外壳主体**（装饰 SVG / 统计卡 / 仪式卡 / 节气环 / 光茧） |
| `components/SeasonalDepthPanel.vue` | 15 | 11 | |
| `components/SeasonalArchivePanel.vue` | 14 | 7 | 另用 `--accent-text*` 6 处 |
| `components/SolarTermPanel.vue` | 14 | 10 | |
| `components/AlmanacGlossaryPanel.vue` | 11 | 9 | |
| `components/CivilizationPanel.vue` | 6 | 4 | |
| `components/DirectionCompass.vue` | 4 | 1 | 罗盘指针 |
| `components/BaziPanel.vue` | 4 | 3 | 四柱 |
| `components/SeasonalHealthPanel.vue` | 4 | 4 | |
| `components/AlmanacCalendar.vue` | 3 | 0 | **仅 3 处**——月历本身早就在用 `--ac-trad-*` 了 |
| `components/ShichenYiJiPanel.vue` | 1 | 0 | |
| `components/DailyAlmanacChip.vue` | 1 | 0 | |

**按语义分类（决定替换映射的依据）**

| 用途 | 计数 | 替换目标 |
|---|---|---|
| 文字 `color:` | **37** | `--sr-accent-text`（独立通道，不可与边框同值） |
| 边框 `border*:` | **53** | `--sr-accent` |
| 底纹 `background*:` | **47** | `--sr-accent` |
| 光晕/填充/描边/`accent-color` | **36** | `--sr-accent` / `--sr-accent-glow` |
| `--accent-text*` | **14** | `--sr-accent-text(-rgb)` |

**局部覆盖可行性 —— 结论：机制现成，但 `useRoomStyle` 的 `deriveRoomVars` 不能直接用**

`App.vue:194` `<main class="main-content" :style="mainStyleVars">` → `App.vue:1283-1287` `mainStyleVars` 展开 `roomStyleVars` + `designTokenVars` → `useRoomStyle.ts:115` `roomStyleVars(roomId)` → `useRoomStyle.ts:55` `deriveRoomVars()`。

**这条通道架构上已支持「不改全局、只改本房」，但 `deriveRoomVars` 有 4 个不适配点：**

1. **派生 `--accent-text-rgb` / `--accent-text`？→ 没有。** 覆盖 `--accent` 后，`SeasonalArchivePanel`/`SeasonalDepthPanel` 的 14 处 `--accent-text` 仍是全局紫的提亮值 → **文字色与边框色脱钩**。
2. **额外派生 12 个非强调变量**：`--bg-primary` `--bg-secondary` `--bg-card` `--bg-card-hover` `--bg-surface` `--text-primary` `--text-secondary` `--text-muted` `--text-medium` `--text-dim` `--text-bright` `--text-faint` `--text-low` `--border-color` `--border`。直接复用会把整页底色调和文字色一起改掉 → 变成「房间主题包」，不是「房间强调色」。
3. **默认值是紫**：`useRoomStyle.ts:36` `DEFAULT_OVERRIDE.accent = '#7c6cf0'`。
4. **语义错位**：`useRoomStyle` 是「材料工坊里用户手动逐房配主题」的入口；中式氛围是「房间自带的能力 + 一个开关」。两者混用会让用户困惑。

> **审计要点 3**：正确隔离手法 = **新建 `.room-seasonal` 作用域 class**，在**全局 CSS 文件**（非 scoped）里重声明 `--accent` 族。理由见 §2.3。

### 1.3 圆角：3 套令牌 + 3 类越界字面量

**刻度已存在且完备**：`--hf-r-hair(2) / xs(4) / sm(8) / md(10) / lg(16) / badge(20) / device(32) / pill(999)`（design-tokens.css:258-265），legacy 别名 `--radius-sm/md/lg`。

**岁时阁 16 文件实测分布**

| 值 | 次数 | 状态 | 出处示例 |
|---|---|---|---|
| `var(--hf-r-pill)` | 25 | ✅ 令牌 | 季节标签 / 进度条 / 计数气泡 |
| `var(--hf-r-sm)` | 17 | ✅ 令牌 | 输入框 / 排序按钮 / 节日卡 |
| `var(--hf-r-md)` | 14 | ✅ 令牌 | 搜索框 / 自定义卡 / 面板内块 |
| **`50%`** | **17** | ❌ **字面量越界** | `SeasonalRituals.vue:827,856,871,892,1025,1280,1604`（节气环 / 节点 / 删除钮）、`AlmanacCalendar.vue:944,1187`、`DirectionCompass.vue:357,358`、`SeasonalDepthPanel.vue:214`、`SeasonalHealthPanel.vue:120,124`、`CivilizationPanel.vue:364`、`ShichenYiJiPanel.vue:203`、**`StarChart.vue:914`（320×320 天区圆盘）** |
| `var(--hf-r-lg)` | 11 | ✅ 令牌 | 统计卡 / 仪式卡 / 分布条 |
| `var(--hf-r-hair)` | 4 | ✅ 令牌 | 双语标签 |
| **字面 `2px`** | **3** | ❌ 越界 | `AlmanacCalendar.vue:1117,1131,1137`（钤印方角） |
| `inherit` | 2 | ✅ 语义正确 | |
| `var(--hf-r-xs)` | 1(+1 组合) | ✅ 令牌 | |
| **字面 `999px`** | **1** | ❌ 越界 | `AlmanacCalendar.vue:1167`（`.ac-palette-chip`） |

> **审计要点 4**：**不新建刻度**。现有 8 档刻度够用；只需①消灭 3 类字面量 ②把 `--hf-r-md`(10px) 按语义归位 ③明确 4 档语义分工。

### 1.4 中式相关 Token 完整清单

| Token | 定义位置 | 作用域 | 消费者 |
|---|---|---|---|
| `--ac-trad-accent` / `-rgb` | `design-tokens.css:535-536`（`:root`）+ `.ac-pal-*` 覆写 `:558-584` | **:root 全局定义，但仅 `.ac-traditional` 门控组件消费** | `AlmanacCalendar.vue` 23 处、`DirectionCompass.vue` 4 处、`BaziPanel.vue` 1 处 |
| `--ac-trad-gold` / `-rgb` | `:537-538` + `.ac-pal-*` 覆写 | 同上 | `AlmanacCalendar.vue` 10 处、`DirectionCompass.vue` 4 处、`BaziPanel.vue` 1 处 |
| `--ac-trad-texture` `.05` | `:543` | 全局 | `AlmanacCalendar.vue` |
| `--ac-trad-ink` `.08` | `:544` | 全局 | `AlmanacCalendar.vue` |
| `--ac-trad-ink-bloom` `.16` | `:546` | 全局 | `AlmanacCalendar.vue`、`SeasonMoodBackdrop.vue:343` |
| `--ac-trad-font` | `:550` | 全局 | `AlmanacCalendar.vue`、`BaziPanel.vue`、`DirectionCompass.vue` |
| `--ac-trad-shine` `5s` | `:553` | 全局 | `AlmanacCalendar.vue:1150` |
| `--ac-trad-noise` | `:554` | 全局 | `AlmanacCalendar.vue:1062` |
| `--hf-c-*`（9 色 + rgb） | `:509-527` | 全局 | `AlmanacCalendar.vue`、`DirectionCompass.vue` |
| `--sm-accent-rgb` | `SeasonMoodBackdrop.vue:248` | **组件内 inline style** | 仅 `SeasonMoodBackdrop` |
| `--sm-term-accent-rgb` | `SeasonMoodBackdrop.vue:249` | 组件内 | 仅 `SeasonMoodBackdrop` |
| `--sm-ink-x` / `--sm-ink-y` | `SeasonMoodBackdrop.vue:250-251` | 组件内 | 仅 `SeasonMoodBackdrop` |
| `--term-*` | **不存在** —— `TERM_ACCENT`/`TERM_MOTIF` 是 **TS 常量**不是 CSS 变量（`seasonal-mood.ts:47` / `:32`） | — | — |

**结构性断裂点（3 个，逐一实证）**

| # | 断裂 | 证据 | 后果 |
|---|---|---|---|
| **F1** | `.ac-traditional` / `.ac-pal-*` **只挂在 `AlmanacCalendar.vue:271` 的根 `<section>`** | grep 全仓：`.ac-traditional` 类绑定仅 1 处；`.ac-pal-` 类绑定仅 1 处 | CSS 变量沿 DOM 树继承 ⇒ 月历子树内四包生效，同页其余 10 面板**永远拿不到** |
| **F2** | `SeasonalRituals.vue` **读了 `tradPalette` 却从不落到 DOM** | `:448` 读 → `:451` 只喂 `seasonalMoodOf()`；模板中无 `.ac-pal-*` / `--ac-trad-*` 绑定 | 背景意境层 = 暖红（因为 mood 拿到了包色），页面其余部分 = 紫（因为没落到 DOM）。**「一屏两色」的完整机制** |
| **F3** | **两个组件各读各的同一个 KV 键，一写一不读** | `SeasonalRituals.vue:448` 读 `hf:almanac:trad-palette`；`AlmanacCalendar.vue:110` 读 + `:139` `watch → setKV` 写 | 在月历里切包 → KV 变了，但 `SeasonalRituals` 的 ref 不变（无 watch）→ **必须刷新页面才生效**（代码注释 `:453` 自己承认：「切换后刷新岁时节生效」） |

### 1.5 硬编码颜色清单（分裂根源）

**⚠️ 双口径（主理人底本记 306，本审计实算 144）—— 两者都对，但含义不同，勿混用**

| 口径 | 定义 | 10 文件合计 | 含义 |
|---|---|---|---|
| **口径 B** | 所有色彩表达式（含 `rgba(var(--accent-rgb), …)` 等**走令牌**的组合） | **306** | 「色彩表达式总数」——与主理人底本一致 |
| **口径 A** | **纯字面量**（`#hex` + `rgba(数字…)`），不含任何 `var()` 组合 | **144** | 「真正硬编码、需迁移的量」 |

差额 **162 处**是走令牌的 `rgba(var(--…))` 组合（`SeasonalRituals.vue` 内即 76 处 `rgba(var(--accent-rgb), …)`）——**这部分本来就在走令牌体系，不是分裂源**。
⇒ **迁移工作量按 144 处估算，不是 306 处（差 2.1 倍）**。

**口径 A 逐文件（真实迁移量）**

| 文件 | 口径 A | 口径 B | 备注 |
|---|---|---|---|
| `components/AlmanacCalendar.vue` | **42** | 61 | 含钤印方角 2px ×3、色卡 999px ×1 |
| `views/SeasonalRituals.vue` | **37** | 115 | 其中米白 `rgba(232,221,208,α)` × **19**（未走 `--text-primary-rgb`） |
| `components/SeasonalBridgePanel.vue` | **23** | 23 | **全为苔绿系**，自成一套 |
| `components/SeasonalYearOverviewPanel.vue` | **20** | 20 | 暖棕底 `#241f18`/`#3a332a` + 暖白 |
| `components/SeasonalHealthPanel.vue` | **8** | 20 | 暖金 `#e0b88a`/`#ecd6b5` |
| `components/SeasonalArchivePanel.vue` | **6** | 27 | 含四季填充 4 处 |
| `components/DailyAlmanacChip.vue` | **6** | 6 | 暖金 `#d4a574` + 暖白 |
| `components/SolarTermPanel.vue` | **1** | 11 | |
| `components/AlmanacGlossaryPanel.vue` | **1** | 10 | |
| `components/SeasonalDepthPanel.vue` | **0** | 13 | **纯令牌化，是全房最干净的文件** |
| **合计** | **144** | **306** | |

**Top 唯一色值**

| 值 | 次 | 归属色系 | 出处 |
|---|---|---|---|
| `#d4a574` | 9 | **暖琥珀（遗留）** | `SeasonalHealthPanel` `CivilizationPanel:289,290` `DailyAlmanacChip:87` `ShichenYiJiPanel:146,195,205,240,280` |
| `#e8e0d8` | 8 | 暖白（遗留） | 多处 |
| `#8a9a7a` | 5 | **苔绿（自成一套）** | `SeasonalBridgePanel:231,302,366` |
| `#e8e4d8` | 4 | 暖白（遗留） | `JournalPanel` 全篇 |
| `#3a332a` / `#241f18` | 4+4 | 深棕底（遗留） | `SeasonalYearOverviewPanel` |
| `#d9736b` | 3 | 罗盘朱砂 | `DirectionCompass.vue:305,358,360` |
| `#c9d6b8` | 3 | 苔绿浅 | `JournalPanel` |
| `#a98bd0` | 3 | **罗盘紫（福神）** | `DirectionCompass.vue:366,369,372` |
| `#6fb6a6` | 3 | **罗盘青（财神）** | `DirectionCompass.vue:365,368,371` |
| `#e06c8a` / `#a23a59` | 2+2 | 粉（星官） | `CivilizationPanel.vue:334,403,404,407` |
| `#e05c5c` | 2 | 罗盘红（岁破） | `DirectionCompass.vue:374` |
| `#D85A30` `#EF9F27` `#85B7EB` | 各 1 | **年方四彩** | `DirectionCompass.vue:152-157` `YEAR_COLORS` |

**⇒ 页面里实际并存 4 个独立色系：**

1. **紫**（运行时全局 accent）—— 183 处，卡片边框/底纹主力
2. **暖琥珀系**（`#d4a574` / `#e8e0d8` / `#3a332a`…）—— design-tokens.css 的静态遗留 + 6 个面板的字面量
3. **苔绿系**（`#8a9a7a` / `#c9d6b8` / `rgba(139,155,122,…)`）—— `JournalPanel` + `SeasonalBridgePanel` 自成体系
4. **朱砂/靛青**（中式色板）—— 只在月历子树内

**★ 主理人底本补充的三组「语义色各自为政」—— 已定位到确切行号与语义**（实测确认）

| 字面量 | 处数 | 精确位置 | **真实语义** | 应归 |
|---|---|---|---|---|
| `rgba(255,220,150,α)` | 3 | `SeasonalRituals.vue:308`（光茧 SVG 渐变）、`:1818`、`:1849` | **描金辉光**（蜕变光茧动画） | `--sr-gold` |
| `rgba(255,107,107,α)` | 4（岁时阁内） | `:1044`（仪式卡删除钮 hover）、`:1079`（**夏季标签底**）、`:1519`（**夏季分布条**） | **混装**：删除态（= `--danger` 语义）＋ 夏季标记 | 删除态 → `--danger`；夏季 → `--sr-season-summer` |
| `rgba(251,146,60,α)` | 3 | `:1084`（**秋季标签底**）、`:1523`（**秋季分布条**）、`SeasonalArchivePanel.vue:220`（**秋季填充条**） | **秋季标记** | `--sr-season-autumn` |
| `rgba(232,221,208,α)` | 19 | `SeasonalRituals.vue` 内 | **米白文字**（该值恰为 `--text-primary` 的 rgb） | `--text-primary-rgb` |

**★ 由此查实一处此前无人发现的语义缺陷：四季标记色当前有 3 套并行字面量实现，且「春」色是错的。**

三处并行实现（同一语义、三个副本）：
| 位置 | 春 | 夏 | 秋 | 冬 |
|---|---|---|---|---|
| `SeasonalRituals.vue:1515-1527` `.sr-dist-fill.*` | **`rgba(var(--accent-rgb),…)` = 紫** | `rgba(255,107,107)` 红 | `rgba(251,146,60)` 橙 | `rgba(124,184,255)` 天蓝 |
| `SeasonalRituals.vue:1078-1090` `.sr-season-tag.*` | **`var(--accent)` = 紫** | `var(--danger)` | `#cf8b6b` | `#7cb8ff` |
| `SeasonalArchivePanel.vue:218-221` `.sap-season-fill.*` | **`rgba(var(--accent-rgb),…)` = 紫** | `var(--danger-rgb)` | `rgba(251,146,60)` | `rgba(124,184,255)` |

三个缺陷：
1. **「春」色当前是紫**（跟随全局 accent），而春的真实色是竹青 `#6e9c8e` ⇒ **「随节气」下春季节标签会显示为紫**，语义错误
2. **「夏」借用了 `--danger` 语义通道**（危险/删除红）⇒ 同一红色同时表示「删除按钮」与「夏季」，语义串线
3. **「秋」在三处用三个不同值**（`#cf8b6b` / `rgba(251,146,60)`）；**「冬」用浏览器天蓝 `#7cb8ff`**（Tailwind sky-300），与中式靛青 `#5c84a0` 完全不是一回事

⇒ **这 12 处是 `--sr-season-*` 四 token 最硬的落地证据**：一个 token 族同时消灭 3 个副本、修正「春=紫」的语义错误、拆掉 `--danger` 语义借用。

### 1.6 层级：H1 →（无 H2）→ H3(14px) → H4(13px)

| 级 | 实现 | 位置 | 字号/字重/色 |
|---|---|---|---|
| H1 | `.rh-title` | `RoomHeader.vue:166-171` | `clamp(20px, 3vw, 30px)` / 600 / `--text-primary` |
| **H2** | **不存在** | — | — |
| H3 | `section h3` | `SeasonalRituals.vue:1212-1217`（**8 个 section 全用它**） | `var(--hf-f-base)`=14px / 500 / `rgba(232,221,208,0.7)` |
| H4 | — | `CivilizationPanel.vue` × 2 | 13px |

**项目既有惯例（可直接回归，非发明）**：`Settings.vue:1794-1799`
```css
.section-title {
  font-size: var(--hf-f-md);        /* 16px */
  font-weight: var(--hf-fw-medium);  /* 500 */
  color: var(--text-primary, #e8e0d8);
  margin: 0 0 var(--hf-s-xs);
}
```
被 **20 个视图**使用（Settings / MaterialWorkshop / Archive / Career / MirrorSelfView …）。

> **审计要点 6**：8 个 section 用同一个 `section h3` 选择器 ⇒ 改一处即改全页 8 处，是极低成本的高杠杆点。

---

## 2. 令牌方案设计

### 2.1 总体架构：房间级强调色轴（`--sr-*` 族）

```
全局层（不动）        :root / [data-bg="light"]     ← 78 房共享
                        │
                        ├── --accent (#7c6cf0 紫)      ← ❌ 不碰
                        │
房间层（新增）        .room-seasonal                 ← 岁时阁子树
                        │
                        ├── --sr-accent      ← 唯一主强调（用户选的四包色 / 随节气色）
                        ├── --sr-accent-text ← 文字专用通道（独立值！）
                        ├── --sr-gold        ← 唯一语义辅助（描金）
                        └── --sr-season-*    ← 四季语义标记色（非强调）
```

**「单一强调源」的精确定义**（一页之内）：
- **主强调 1 套** = `--sr-accent` 族 → 边框 / 底纹 / 光晕 / 图标 / 选中态
- **文字通道 1 套** = `--sr-accent-text` 族 → 一切「用强调色画字」的地方（**必须与主强调分值**，否则浅底/深底必有一端不可读）
- **语义辅助 ≤1 套** = `--sr-gold` → 只用于「节气 / 日柱 / 喜」三个既有语义位（沿用 `--ac-trad-gold` 的既定语义，不扩张）
- **语义标记（非强调）** = `--sr-season-*` → 只用于季节标签 / 季节进度条，**永不作为强调色**，与主强调的区分靠「低饱和 + 无光晕」
- **其余全部中性** = `--text-*` / `--bg-*` / `--hf-c-ink` / `--hf-c-rice` / `--hf-c-paper`

### 2.2 四包 / 四季：正交化方案（**不合并、不择一**）

**重叠事实**（`seasonal-mood.ts:101-106` vs `seasonal-theme.ts:41-46`）

| 四包 | hex | 四季 | hex | 是否同值 |
|---|---|---|---|---|
| vermilion 朱砂墨韵 | `#c5402e` | summer 石榴红 | `#c9563c` | ❌ 不同（有意区分，注释已说明「略亮于朱砂，避免同色混淆」） |
| jade 青绿山水 | `#6e9c8e` | spring 竹青 | `#6e9c8e` | ✅ 同值 |
| gold 金碧辉煌 | `#b07a3c` | autumn 赭金 | `#b07a3c` | ✅ 同值 |
| moon 月白清风 | `#5c84a0` | winter 靛青 | `#5c84a0` | ✅ 同值 |

**判断：同值不是 bug，是两个不同维度恰好选了同一批传统色。**

| 维度 | 四包 | 四季 |
|---|---|---|
| 回答的问题 | 「这个房间是什么**气质**」 | 「现在是什么**时令**」 |
| 变化源 | **用户主权**（点选） | **日期派生**（节气自动） |
| 生命周期 | 持久化偏好，跨房可继承 | 每次进房重算 |
| 与「随节气」的关系 | 「随节气」= 四包的第 5 项，**它就是两轴的交叉点** | 同上 |

**⇒ 合并会直接杀死「随节气」。**「随节气」= 用户说「我的主调跟随当前时令」——只有当两轴独立时这个选项才存在。合并后只剩一轴，「随节气」无处安放。

**正交化处置（具体到文件）**

| 动作 | 文件 | 说明 |
|---|---|---|
| **① 保留 `PALETTE_ACCENT`，但它不再是「色值事实源」** | `seasonal-mood.ts:101-106` | 改为**只输出「用哪个包」**（包键），色值从 CSS `.ac-pal-*` 读。消除双事实源（当前 CSS 与 TS 各存一份 hex，两处都得改） |
| **② `SEASON_ACCENT` 保留 4 值，但语义降级为「季节标记色」** | `seasonal-theme.ts:41-46` | **值不改**（`#6e9c8e` 等保持）；改的是**消费位置**：从「可当 accent 候选」降为「只做季节标签 / 进度条」 |
| **③ 新增 `--sr-season-*` 族** | `design-tokens.css` 或新建 `assets/seasonal-room.css` | 四季标记色独立成轴，与 `--sr-accent` 解耦；深浅底各一套值 |
| **④ 「随节气」= `--sr-accent` 取当前季节色** | `seasonal-mood.ts` / `use-seasonal-accent.ts` | 此时 `--sr-accent` 与 `--sr-season-{当前季}` 同值是**语义正确的**（用户就是要跟随），不构成分裂 |
| **⑤ 不新增第 5 套配色** | — | 四包 + 随节气 = 5 个选项，四包本身不增不减 |

**判定「一屏单主色」的量化规则**：一屏内**非中性色相族数 ≤ 2**（主色族 + 描金族）。四季标记色若与主色同色相（如 jade 包 + spring 标记）**合并计数**（同族）——这也是为何要 `--sr-season-*` 用**降饱和**版本而非原色，否则会误判为第三族。

### 2.3 紫蓝 `--accent` 的隔离：**不碰全局**

**手法：`.room-seasonal` 作用域 class + 全局 CSS 变量重声明**

```css
/* assets/seasonal-room.css（全局文件，非 scoped） */
.room-seasonal {
  --accent: var(--sr-accent);
  --accent-rgb: var(--sr-accent-rgb);
  --accent-text: var(--sr-accent-text);
  --accent-text-rgb: var(--sr-accent-text-rgb);
  --accent-dim: var(--sr-accent-dim);
  --accent-glow: var(--sr-accent-glow);
  /* 派生族同步改写，避免边框/焦点环/面板契约仍吃紫 */
  --border-color: rgba(var(--sr-accent-rgb), 0.12);
  --border: rgba(var(--sr-accent-rgb), 0.12);
  --border-light: rgba(var(--sr-accent-rgb), 0.06);
  --card-border: rgba(var(--sr-accent-rgb), 0.08);
  --hf-primary: var(--sr-accent);
  --hf-ring-focus: 0 0 0 2px var(--bg-primary), 0 0 0 4px rgba(var(--sr-accent-rgb), 0.6);
  --shadow-glow: 0 0 40px rgba(var(--sr-accent-rgb), 0.06);
}
```

**为何这样必然生效（CSS 规则，非猜测）**
- `stores/style.ts` 在 **`documentElement`** 上内联 `--accent`（inline style）
- inline style 只作用于该元素自身 → `.room-seasonal` 继承到的是 `:root` 计算值
- **CSS 自定义属性：元素自身的显式声明 > 继承值** ⇒ `.room-seasonal { --accent: X }` 必然覆盖
- `.room-seasonal` 是 `documentElement` 的后代 ⇒ 其**子树内**全部用 X
- `documentElement` 自身仍用紫 ⇒ **其余 77 房零影响**

**为何必须写在全局文件而不是 `SeasonalRituals.vue` 的 `<style scoped>`**
- `scoped` 会给选择器加 `[data-v-xxx]`，只匹配**本组件模板**的元素
- 但 `--accent` 需在 `AlmanacCalendar` / `SeasonalArchivePanel` / `DirectionCompass` 等**独立子组件**内部生效
- scoped 选择器**无法命中子组件根节点之外的后代** ⇒ 必须全局文件

**为何不用 `useRoomStyle.deriveRoomVars`**：见 §1.2 审计要点 3 的 4 个不适配点（缺 `--accent-text` / 越权改底色文字 / 默认紫 / 语义错位）。

**为何不用 `.room-seasonal` 之外的选择器**：`#/` 路由不加前缀会命中其它房；`[data-room="seasonal"]` 需要在 `App.vue` 加 room 属性（多一处耦合）；`.room-seasonal` class 由 `SeasonalRituals.vue` 根元素自持，最小耦合。

**「关掉中式氛围」时的回落语义（宪法：超级自定义 / 零强制）**
- `trad-on = false` ⇒ `--sr-accent` **回落为全局 `--accent`**（紫），而不是变成别的中式色
- 实现：`--sr-accent: var(--ac-trad-accent, var(--accent))` 形式，或 JS 直接不注入 `--sr-*`（`getComputedStyle` 继承全局值）
- ⇒ **关 = 逐像素回到今天的样子**，这是「零行为变化」的硬要求

### 2.4 具体 Token 表

**新增 `--sr-*`（seasonal room）族 —— 定义在 `assets/seasonal-room.css`（全局）**

| 名称 | 深底值 | 浅底值 | 消费者 | 说明 |
|---|---|---|---|---|
| `--sr-accent` | 四包色（随包 / 随节气） | 四包色**压深版** | 边框 / 底纹 / 光晕 / 图标 / 选中态 | **唯一主强调** |
| `--sr-accent-rgb` | `R, G, B` 三元组 | 同 | `rgba()` 组合 | 与上同源 |
| `--sr-accent-text` | 四包色**向白提亮版** | 四包色压深版 | **一切强调色文字**（37 处 `color:` + 14 处 `--accent-text*`） | **独立通道**，不可与 `--sr-accent` 同值 |
| `--sr-accent-text-rgb` | 三元组 | 三元组 | `rgba()` 组合 | |
| `--sr-accent-dim` | `rgba(accent, .12)` | `rgba(accent, .10)` | 弱底纹 / hover / 未选中标签 | |
| `--sr-accent-glow` | `rgba(accent, .20)` | `rgba(accent, .14)` | 光晕 / 今日格 | |
| `--sr-gold` | `#d4a574` | `#886a4a` | **描金**：节气 / 日柱 / 喜 | **唯一语义辅助** |
| `--sr-gold-rgb` | `212, 165, 116` | `136, 106, 74` | | |
| `--sr-season-spring` | `#6e9c8e` | `#53766c` | 季节标记（春） | 语义标记色，**非强调** |
| `--sr-season-summer` | `#c9563c` | `#b84f37` | 季节标记（夏） | |
| `--sr-season-autumn` | `#b07a3c` | `#946632` | 季节标记（秋） | |
| `--sr-season-winter` | `#5c84a0` | `#50738c` | 季节标记（冬） | |
| `--sr-ink` | `#e8e0d8` | `#1f1b16` | 中性前景 | 可直接复用 `--text-primary`，**建议不新建** |
| `--sr-paper` | `#1d1813` | `#f3ece0` | 宣纸底纹 | 可直接复用 `--hf-c-paper`，**建议不新建** |

> **决策：只新建 12 个 `--sr-*` token（8 强调族 + 4 季节族）。** 中性层复用既有 `--text-*` / `--hf-c-*`，不重复造。

**WCAG 对比度实算**（卡片深底 `#1a1612` / 浅底卡 `#f7f6f2`，脚本实算）

| 色 | 原色·深底 | 提亮版·深底 | 原色·浅底 | 压深版·浅底 |
|---|---|---|---|---|
| vermilion `#c5402e` | 3.55 ❌ | **`#ce5f4f` 4.60 ✅** | 4.68 ✅ | `#c5402e` 4.68 ✅ |
| jade `#6e9c8e` | 5.83 ✅ | `#6e9c8e` 5.83 ✅ | 2.78 ❌ | **`#53766c` 4.65 ✅** |
| gold `#b07a3c` | 4.88 ✅ | `#b07a3c` 4.88 ✅ | 3.33 ❌ | **`#946632` 4.62 ✅** |
| moon `#5c84a0` | 4.51 ✅ | **`#5e86a1` 4.63 ✅** | 3.60 ❌ | **`#50738c` 4.65 ✅** |
| summer `#c9563c` | 4.18 ❌ | **`#cc6148` 4.60 ✅** | 3.88 ❌ | **`#b84f37` 4.61 ✅** |
| 描金 `#d4a574` | 8.08 ✅ | — | 2.06 ❌ | **`#886a4a` 4.62 ✅** |

**⇒ 关键结论：深底与浅底的达标值**不同**，且 `--sr-accent`（边框/底纹）与 `--sr-accent-text`（文字）的达标值也不同。**必须有独立的文字通道**，否则 37 处强调色文字在浅底下必然违规。

> **决策：对比度计算逻辑复用项目现成函数** —— `stores/style.ts:60` `accentTextRgb()`（深底向白提亮）与 `:183` `deepenForLight()`（浅底保色相压深）。不新写算法。**但需把它们从 `stores/style.ts` 抽到共享模块**（如 `modules/theme/accent-contrast.ts`），供 `stores/style.ts` 与新的 `use-seasonal-accent.ts` 共用，避免第二套实现。

### 2.5 可切换性：令牌注入链路

**状态持有 —— 复用 `use-almanac-prefs.ts` 的现成范式**

`use-almanac-prefs.ts` 已确立项目范式：**模块级 `ref` 单一真源 + KV 持久化 + fail-soft（try/catch 吞异常）**。新模块照抄此范式：

```
src/modules/almanac/use-seasonal-accent.ts

  ALMANAC_TRAD_KEYS = {
    on:      'hf:almanac:trad-on',        // 复用现有键，不新增
    palette: 'hf:almanac:trad-palette',  // 复用现有键，不新增
  }

  const tradOn    = ref<boolean>(readOn())       // 模块级 ref，全局唯一
  const palette   = ref<string>(readPalette())   // 'vermilion'|'jade'|'gold'|'moon'|'season'

  setPalette(v)  { palette.value = v; setKV(...) }   // 写入即持久化
  setTradOn(v)   { tradOn.value = v;  setKV(...) }
```

**落 DOM 链路**

```
useSeasonalAccent()  ──▶  computed: accentVars (Record<string,string>)
                                    │
                                    ▼
SeasonalRituals.vue 根元素
  :class="['room-seasonal', 'sr-pal-' + palette]"     ← ★ 关键：类挂在房间根
  :style="accentVars"                                 ← --sr-* 族注入
                                    │
        ┌───────────────────────────┼───────────────────────────┐
        ▼                           ▼                           ▼
  本组件子树                 子组件子树（CSS 变量继承）        AlmanacCalendar
  （装饰 SVG / 统计卡 /      （AlmanacCalendar / Archive /     已有 .ac-pal-* 类
    仪式卡 / 节气环）          Bridge / Depth / Health / …）      → 必须去重
```

**★ 三个必须处理的细节**

| # | 细节 | 处置 |
|---|---|---|
| **D1** | `AlmanacCalendar.vue:271` 已挂 `['ac-pal-' + traditionalPalette]`。若房间根也挂，**内层会覆盖外层**（同特异性，后者胜），四包切换在月历内失灵 | **删掉 `AlmanacCalendar.vue:271` 的 palette 类绑定**，改为消费房间根的 `.room-seasonal.sr-pal-*`。`.ac-traditional` / `.ac-texture` / `.ac-seal` / `.ac-gold` 四个**能力门控**类**保留在月历**（它们是月历内部特性，与主色无关） |
| **D2** | `AlmanacCalendar.vue:122-126` `tradStyle` 注入 `--ac-trad-accent`（随节气时）。房间根也会注入 → **双重注入** | 月历的 `tradStyle` 改为**不再注入 accent**，只注入月历专属的 `--ac-trad-ink-bloom` 等。accent 统一由房间根供给 |
| **D3** | 两组件各读各的 KV 键（§1.4 F3）→ 切包要刷新 | 两者**都改为消费 `useSeasonalAccent()`**。单一真源 ⇒ 切换即时生效，**注释里那句「切换后刷新岁时节生效」可以删掉** |

**「超级自定义」四条要求的落点**

| 要求 | 落点 |
|---|---|
| 可在四包中任选 | `setPalette('vermilion'|'jade'|'gold'|'moon')` + 房间根类切换，持久化到既有 KV 键 |
| 可「随节气」 | `setPalette('season')` → `--sr-accent` = 当前节气色（`seasonalMoodOf` 已有能力，`:121-142`） |
| 可关 | `setTradOn(false)` → `--sr-accent` 回落全局 `--accent`，**逐像素回到今天** |
| 持久化 | 既有 KV 键 `hf:almanac:trad-on` / `hf:almanac:trad-palette`，**不新增键**（备份/恢复链路零改动） |

**不新增第 5 套配色**：四包 + 随节气 = 5 个选项，与现状完全一致。

### 2.6 圆角收敛方案

**统一到 4 档语义（复用现有刻度，不新建）**

| 语义 | Token | 值 | 用途 | 岁时阁现状归位 |
|---|---|---|---|---|
| **容器 / 面板** | `--hf-r-lg` | 16px | 大容器、卡片、分布条、详情面板 | `SeasonalRituals` 统计卡/仪式卡（已是 lg ✅）；`--hf-r-md` 14 处中的**容器类**归此 |
| **控件 / 输入** | `--hf-r-sm` | 8px | 按钮、输入框、chip、节日卡 | `--hf-r-sm` 17 处保持；`--hf-r-md` 14 处中的**控件类**归此 |
| **微标记 / 嵌件** | `--hf-r-xs` | 4px | 小标签、钤印方角、细记号 | 字面 `2px` 3 处 → 此 |
| **胶囊 / 圆形** | `--hf-r-pill` | 999px | 药丸标签、进度条、圆形头像、圆点 | `50%` 17 处 + 字面 `999px` 1 处 → 此 |

**替换映射表（精确到行）**

| 现值 | 处数 | 位置 | 替换为 | 理由 |
|---|---|---|---|---|
| `50%` | **17** | `SeasonalRituals.vue:827,856,871,892,1025,1280,1604`；`AlmanacCalendar.vue:944,1187`；`DirectionCompass.vue:357,358`；`SeasonalDepthPanel.vue:214`；`SeasonalHealthPanel.vue:120,124`；`CivilizationPanel.vue:364`；`ShichenYiJiPanel.vue:203`；**`StarChart.vue:914`** | `var(--hf-r-pill)` | 全部是正圆元素（节气环/节点/删除钮/色点/圆环/320×320 天区盘）。正方形容器用 `50%` 与 `999px` 渲染等价，`pill` 语义更准且可被令牌面板统一调 |
| 字面 `2px` | 3 | `AlmanacCalendar.vue:1117,1131,1137`（钤印方角） | `var(--hf-r-xs)` | 印面是「方」不是「圆」，4px 仍是方角感但归入刻度 |
| 字面 `999px` | 1 | `AlmanacCalendar.vue:1167`（`.ac-palette-chip`） | `var(--hf-r-pill)` | 与 `.ac-palette-chip` 的胶囊语义一致 |
| `--hf-r-md` (10px) | 14 | `SeasonalRituals.vue:953,1183,1456`；`AlmanacCalendar.vue:755,954`；`SeasonalArchivePanel.vue:148,172`；`SeasonalBridgePanel.vue:199`；`SeasonalDepthPanel.vue:217,280`；`SeasonalHealthPanel.vue:116,136`；`SeasonalYearOverviewPanel.vue:211,226,303`；`CivilizationPanel.vue:387` | 容器类 → `--hf-r-lg`；控件类 → `--hf-r-sm` | 10px 是「没有明确语义」的中间值，正是分裂源。按「这块是容器还是控件」判定，规则可机械执行 |
| `--hf-r-hair` (2px) | 4 | — | **保留** | 细记号语义独立 |
| `inherit` | 2 | — | **保留** | 语义正确 |

> **决策：`--hf-r-md`(10px) 全局令牌本身保留**（其它房在用），**只在岁时阁子树内归位**。不动物理刻度值 → 零外溢风险。

### 2.7 章节级标题（H2）规范

**基准：回归项目既有惯例 `.section-title`**（`Settings.vue:1794`，20 视图在用），不发明新体系。

| 级 | 字号 | 字重 | 色 | 字距 | 附加信号 |
|---|---|---|---|---|---|
| H1 | `clamp(20px,3vw,30px)` | 600 | `--text-primary` | 0 | （既有，不动） |
| **H2（新）** | `var(--hf-f-md)` = **16px** | `var(--hf-fw-medium)` = **500** | `var(--text-primary)` | **0.02em** | **左侧 2px 描金竖线 + `padding-left: var(--hf-s-sm)`** |
| H3 | `var(--hf-f-base)` = 14px | 500 | `rgba(232,221,208,.7)` → 改 `--text-secondary` | 0 | 无竖线 |
| H4 | 13px | 500 | `--text-muted` | 0 | 无竖线 |

**H2 与 H3 的三重区分**（16px vs 14px 只差 2px，必须三重叠加才不显弱）：
1. **字号** 16 vs 14
2. **色阶** `--text-primary`（高） vs `--text-secondary`（次）
3. **竖线标记** —— 这是中式信号的唯一来源，比加大字号更克制，且不与 H1 抢

```css
/* 放全局（不 scoped）以便子面板复用；或在 SeasonalRituals.vue scoped 内仅本组件用 */
.sr-h2 {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 0.02em;
  margin: 0 0 var(--hf-s-xs);
  padding-left: var(--hf-s-sm);
  border-left: 2px solid var(--sr-gold, var(--accent));
}
```

**落地成本**：`SeasonalRituals.vue` 有 8 个 `<h3>`（行 116/169/176/241/256/264/277/370）→ 改 `<h2 class="sr-h2">`，并把 `section h3 {}` 规则改为 `section h2 {}`。**一处选择器 + 8 个标签 = 极低成本**。

**注意事项**
- **字重用 500 不用 600**：H1 已是 600，H2 若也 600 会与 H1 撞层级；靠字号+色阶+竖线三重区分足够
- **竖线用描金 `--sr-gold` 而非主强调**：主强调留给「当前选中/今日」等状态语义，竖线是结构装饰，用描金更合「墨骨」气质，也避免竖线颜色随包变导致视觉噪点
- **emoji 前缀**：`section h3` 现无 emoji，但 `SeasonalRituals.vue` 的 8 个 h3 文本自带 emoji（`📊 季节完成统计` / `🌿 四季仪式` / `⏱ 此刻时令` …）。**保留 emoji**（它们是节令识别符，有产品价值），但 H2 层级引入后建议：emoji 保留在 H2 行首，作为「章节标记」的一部分

### 2.8 ★ 隔离手法：五条路径的代价对比（主理人核心追问）

**先说结论：推荐「路径 3（`--sr-accent` 独立族 + 消费点改名）」+「路径 5（`useDesignTokens` 承载圆角/数值刻度）」，并把 `deriveRoomVars` 的缺口作为独立 bug 修复。**
**不推荐直接复用 `useRoomStyle` 的数据通路**（理由见下表路径 4）。**「基于它扩展而不是另造机制」这一要求，通过「复用它的注入点 `.main-content` + 分离状态源 + 修它的缺口」来满足。**

#### 先厘清三个既有机制的真实能力边界（全部读码确认）

| 机制 | 注入点 | 能做什么 | **不能**做什么（关键） |
|---|---|---|---|
| `stores/style.ts` `deriveVars` | **`document.documentElement` 内联** | 全站 accent/bg/text 派生 | ❌ 无房间粒度；圆角**刻意不派生**（注释明写「用户改圆角刻度对风格包场景失效」） |
| `useRoomStyle` `deriveRoomVars` | **`.main-content` 内联**（`App.vue:1283` `mainStyleVars`） | 房间级 accent + bg + text + border 覆盖 | ❌ **不派生 `--accent-text`/`--accent-text-rgb`**（W2 提亮通道）❌ **无浅底翻转**（`LIGHT_FLIP` 那 16 项全缺）❌ 不派生 `--text-high/medium/dim/bright/faint/low`、`--bg-card-rgb`、`--shadow`、`--transition` ⚠️ 额外派生 15 个**非强调**变量（`--bg-primary/secondary/card/surface`、`--text-*` 全族、`--border*`） |
| `useDesignTokens` `roomVars` | **`.main-content` 内联**（`App.vue:1279`） | global→group→room 三层**数值**刻度（圆角/间距/字号/控件/图标），用户可在设计管理面板逐房间改 | ❌ **完全不支持颜色** —— `schema.ts` `toCssVars()` 首行即 `if (typeof v !== 'number' \|\| !Number.isFinite(v)) continue`；`TOKEN_DEFS` 49 条**全部是数值刻度**（radius/space/font/control/icon） |

#### 五条路径

| # | 路径 | 做法 | 代价 / 风险 | 判定 |
|---|---|---|---|---|
| **1** | **room 级 class + 样式表重声明 `--accent`** | `.room-seasonal { --accent: … }`（写在样式表） | ❌ **与 `useRoomStyle` 冲突**：`useRoomStyle` 的 `--accent` 是 `.main-content` 上的**内联**样式，而**内联优先级恒胜于任何样式表规则** ⇒ 用户一旦在材料工坊为 'seasonal' 配了主题，中式色被静默压过。⚠️ 其余可接受 | ❌ 不可单独使用 |
| **2** | **room 级 class + `:style` 内联绑定** | 房间根元素 `:style="{ '--accent': X }"` | ✅ 赢过 `.main-content` 内联（**后代自身声明 > 祖先继承值**，与优先级无关）<br>❌ **致命**：内联值无法做 `[data-bg="light"]` 条件切换 ⇒ JS 必须自己知道当前深/浅底 ⇒ **而项目目前没有响应式的深/浅底状态源**（`data-bg` 只是 `documentElement` 上的 attribute，`style.ts:297/314` 增删，**无任何 Vue 响应式载体**）⇒ 要么新建 MutationObserver，要么把浅底态提升为 store。**这是新增技术债** | ❌ 不推荐 |
| **3** | ★ **`--sr-accent` 独立族 + 消费点改名** | 房间内 183 处 `var(--accent*)` → `var(--sr-accent*)`；**完全不碰 `--accent`** | 代价：183 处机械改名（**按属性语义分类，禁止 sed 全局替换**）<br>✅ **零冲突**：`--accent` 全局语义保持「应用主色」，房间主色语义清晰分离，`useRoomStyle` 与中式调色板**可并存不打架**<br>✅ 浅底翻转**纯 CSS**（`[data-bg="light"] .room-seasonal {…}`），**不需要响应式浅底态**<br>✅ 中式氛围关闭 = `--sr-accent` 回落 `var(--accent)`，**一行**<br>✅ 不受 `deriveVars` 内联时机影响 | ✅ **推荐** |
| **4** | **复用 `useRoomStyle` 数据通路** | `setRoomOverride('seasonal', { accent: '#c5402e' })` | ❌ **语义冲突**：材料工坊的「用户为这个房间手配主题」vs 房间自带的「中式调色板 + 一个开关」——两者都改房间 accent，**谁赢无定义**，用户会困惑<br>❌ `deriveRoomVars` 连带改 `--bg-*`/`--text-*`/`--border*` ⇒ 中式调色板会连房间底色与文字色一起改掉<br>❌ 缺 `--accent-text` 等 16 项 ⇒ 深底强调色文字不达标<br>❌ `DEFAULT_OVERRIDE.accent = '#7c6cf0'`（紫）<br>❌ 无浅底翻转 | ❌ **不推荐**（但**其缺口应独立修复**，见下） |
| **5** | ★ **复用 `useDesignTokens` 承载数值刻度** | 圆角/字号/间距归位后，用户在设计管理面板即可**逐房间继续微调** | ✅ 现成：`--hf-r-*` 8 档已在 `TOKEN_DEFS`（`hair/xs/sm/md/lg/badge/device/pill`），房间层覆盖能力已在<br>⚠️ `schema.ts` 注释已说明**为何 8 档不强行归位**：「4px 高的进度条若归到 8px 会被 CSS 钳制成药丸；徽章胶囊(20px)、设备外框(32px) 归到 16px 会分别变成方角、直角、方块」⇒ **刻度本身不动，只改岁时阁用哪几档** | ✅ **推荐（承载圆角收敛）** |

#### 两个必须修的既有缺陷（独立于本方案，但会绊住本方案）

**缺陷 1 · `useRoomStyle.deriveRoomVars` 缺 16 项（影响所有用材料工坊覆 accent 的用户，不止岁时阁）**
- **缺**：`--accent-text` / `--accent-text-rgb`（**W2 对比度治理的深底 WCAG AA 提亮通道**）、`--text-high/medium/medium-rgb/dim/bright/faint/low`、`--bg-card-rgb`、`--shadow`、`--transition`、以及 `LIGHT_FLIP` 全部 16 项浅底翻转
- **后果**：任何用户在材料工坊把某个房间 accent 改成偏暗/偏浅色，该房间的强调色**文字**（如 `SeasonalArchivePanel` 的 `--accent-text`）仍是全局紫的提亮值 ⇒ **文字与边框脱钩**，且浅底不可读
- **修法（推荐）**：**不要在 `useRoomStyle` 里重写一份派生逻辑**（会与 `stores/style.ts` 的 `deriveVars` 形成第二套真相）。而是把 `stores/style.ts` 的 `deriveVars` / `accentTextRgb` / `deepenForLight` / `LIGHT_FLIP` **抽为共享模块**（如 `modules/theme/accent-contrast.ts` + `modules/theme/theme-derive.ts`），两处共用。`stores/style.ts` 的 `accentTextRgb` 与 `deepenForLight` 目前是**模块私有、未导出** ⇒ 抽为导出即可，**纯搬迁、行为零变化**。

**缺陷 2 · 项目缺「响应式深/浅底状态源」**
- `data-bg` 只在 `stores/style.ts:297/314` 增删 `documentElement` 的 attribute；`useAppearance` 无此项；`stores/config.ts` 的 `background` 是媒体/预设配置，**不是**深浅底开关（深浅底由 `applyEnvironmentConfig` 的 `cfg.background === 'light'` 分支控制，调用点为 `EnvironmentEditor.vue:119` 与 `style.init/activate`）
- ⇒ 若采用**路径 2**（内联 `--accent`），必须先补这个响应式源；采用**路径 3** 则**完全不需要**（浅底翻转交给 CSS `[data-bg="light"]`）
- **这也是路径 3 相对路径 2 的隐性优势**

#### ★ Teleport 陷阱（路径 1/2/3 都要处理）

`SeasonalRituals.vue:298` 有 `<Teleport to="body">`（蜕变光茧浮层），其 SVG 渐变用 `rgba(var(--accent-rgb), 0.5)`（`:308-311`）。
⇒ **Teleport 把 DOM 移到 `<body>` 下，脱离 `.room-seasonal` 子树** ⇒ **拿不到房间作用域的变量，会退回全局紫**。
**修法**：给 Teleport 内的浮层根元素 `.cocoon-overlay` 单独绑同一份 `:style` 变量（Vue 的 `:style` 绑定在 Teleport 后依然生效，因为绑定写在元素自身）。**不要试图用 `:deep()` 穿透**——Teleport 后不是后代关系。

#### 作用域粒度的最终建议（三层，各司其职）

```
:root（全局，不动）
  └─ 应用主色 --accent（紫，79 房共用）+ 全部全局数值刻度
       │
.main-content（房间级，已有通道：mainStyleVars = roomStyleVars + designTokenVars）
  ├─ useRoomStyle  → 用户在材料工坊逐房手配的主题（accent/bg/text/border）
  └─ useDesignTokens → 圆角/间距/字号/控件/图标的 global→group→room 三层数值刻度
       │
.room-seasonal（新增，岁时阁专属）
  └─ --sr-accent 族（主强调 + 独立文字通道）/ --sr-gold 族 / --sr-season-* 族
     └─ 中式氛围关闭时 → --sr-accent 回落 var(--accent)
```

**零外溢保证（三重）**：① `--sr-*` 是新属性名，物理上不可能污染其它房 ② `.room-seasonal` class 只由 `SeasonalRituals.vue` 根元素持有 ③ 中式关闭时回落 `var(--accent)`，**逐像素回到今天的样子**（零强制硬要求）。

### 2.9 硬约束合规自检


| 约束 | 本方案 | ✅ |
|---|---|---|
| 无第三方 UI 库 / 外部字体 / 联网资源 | 全部用现有系统字体栈 + 现有 KV + 现有 CSS 变量机制；零新增依赖 | ✅ |
| 不把配色写死为唯一答案 | 四包 + 随节气 5 选项全部保留且可切换；`--sr-*` 是**通道**不是**固定色** | ✅ |
| 动画时长带单位 | 新增 token 不涉及时长；`--ac-trad-shine` 已带 `5s`；未新增 keyframes | ✅ |
| 禁 `background-clip:text` | 未使用；描金流光继续走 `text-shadow` 辉光（`design-tokens.css:592-595`） | ✅ |
| 关键帧放全局 `design-tokens.css` | 本方案**不新增 keyframes**；`assets/seasonal-room.css` 是全局文件且只放变量 | ✅ |
| 深浅底两套都成立 | §2.4 给出 12 个 token 的深浅双值，全部实算 ≥ 4.6 | ✅ |
| 浅底 WCAG 硬门 | 文字通道独立且实算达标（4.60 ~ 4.68） | ✅ |

---


## 3. 需滕拍板的点（4 个 · 状态更新）

> **状态**：Q1 已由用户锁定（= 决策 D5，C）；Q2/Q3/Q4 待锁。锁定项的**约束条件**已写进下方对应行，实施时必须一并满足。

| # | 议题 | 选项 | 推荐 |
|---|---|---|---|
| **Q1** ✅已锁定 | **苔绿系（`#8a9a7a` / `rgba(139,155,122,…)`）的归属** —— 现状 `JournalPanel` 全篇 + `SeasonalBridgePanel` 5 处自成一套 | **A.** 统一到主强调（`--sr-accent`）→ 真正单色，但失去「日志=苔绿」的产品识别<br>**B.** 保留为**语义辅助色** → 但违反「至多 1 套辅助色」（描金已占位）<br>**C.** 保留但降级为**中性墨绿**（去饱和至近中性）→ 不计色相族 | **C**（用户已锁定 D5）。日志与归档本就属「静默记录」语义，降饱和后既保留识别度又不与主色争。**B 是硬违规，A 破坏产品识别** |
| **Q1-约束** ★ | **C 方案的落地前提：苔绿降饱和后必须「不计色相族」，否则 C1 门槛破。** 这要求 **C1 的「中性」定义必须明确包含降饱和后的苔绿** —— 两件事必须同时做 | — | ① 苔绿去饱和 → ② C1「中性」判定口径增补「已批准降饱和为中性的数据/识别色」。**漏掉② ⇒ 苔绿仍在但被算成第三族 ⇒ C1 不达标**。与需求摘要 §7 决策 5 同源，两份文档必须同步改 |
| **Q2** | **罗盘紫青（`#a98bd0` 福神 / `#6fb6a6` 财神）+ 年方四彩（`#D85A30/#e05c5c/#EF9F27/#85B7EB`）** —— 占 19+4 处，是**数据编码色**不是装饰色 | **A.** 全部统一到主强调 → 四个方位指针同色，**信息完全丧失**<br>**B.** 保留为数据色，但纳入「一屏单主色」的例外白名单（数据可视化不计入色相族） | **B**。方位/年方是**八卦/紫白**的固定语义编码，与品牌主色正交；现行验收口径 C1「非中性色相族数」应加脚注：**数据编码色不计入**。否则任何主色下罗盘都要重设计 |
| **Q2-约束** ★ | **豁免的不是「色相」，是「语义位」。** 若只写「数据色不计入」，实施者可把罗盘紫用作卡片边框 ⇒ **C1 数字达标而实际仍三色同屏** | — | 豁免必须绑定 **① 收敛到各自专用 token（`--sr-compass-*` / `--sr-year-*`）② 只许在语义位出现，不外溢到非数据元素（边框/底纹/按钮）**。豁免清单补 3 类：① 方位指针 ② 年方四彩 ③ **季节标签 / 进度条标记色**（`--sr-season-*` 族，语义标记非装饰） |
| **Q3** | **`--sr-accent` 与 `--sr-accent-text` 是否合并为一值** | **A.** 合并（省 6 个 token）→ 深底或浅底必有一端强调色文字不可读<br>**B.** 分离（12 个 token） | **B**。§2.4 实算已证：4 个包色里 3 个在浅底原色 < 4.5，4 个里 3 个在深底原色 < 4.5。**合并即必然违规** |
| **Q4** | **中式四包/开关的 UI 放哪**（实测底本问题 5：开关藏在 13 屏的第 11 屏，用户无法自救） | **A.** 只留房间首屏（用户进房即见，但**房间外的设置页无从设置**）<br>**B.** 只进 `Settings.vue` 超级自定义段（与 `AlmanacDayCardSettingsPanel` 并列，**房间内无入口**，与现状同样的问题）<br>**C.** ★ **双入口**：房间首屏一个紧凑的四包色卡选择器（`<5` 个色块，零新增面板）+ `Settings.vue` 超级自定义段一个完整面板（`SeasonalThemePanel`，含 6 个开关） | **C**。现状问题是**双缺失**（房间内藏得深 + 设置页完全没有）。C 同时满足「进房即见」与「全局可配」，且**只写一套状态**（`useSeasonalAccent` 单一真源），两个 UI 都是它的视图。<br>⚠️ 若选 C，**房间首屏的色卡选择器必须是新增元素**，会占用首屏空间（当前首屏是「全 0」状态，正好借机重排，见需求摘要决策 3） |

---

## 4. 增补：主理人《实测底本》与两轮补充证据的并入

### 4.1 硬编码计数口径（重要，影响工作量估算）

| 口径 | 定义 | 10 文件合计 | 含义 |
|---|---|---|---|
| 口径 B | 所有色彩表达式（含 `rgba(var(--accent-rgb),…)` 等走令牌的组合） | **306** | 色彩表达式总数（与主理人底本一致） |
| **口径 A** | **纯字面量**（`#hex` + `rgba(数字…)`） | **144** | **真正硬编码、需迁移的量** |

差额 162 处是走令牌的组合（`SeasonalRituals.vue` 内即 76 处 `rgba(var(--accent-rgb),…)`）——**这部分本来就在走令牌体系，不是分裂源**。
⇒ **迁移量按 144 处估算（差 2.1 倍）**。逐文件口径 A：`AlmanacCalendar` 42 / `SeasonalRituals` 37 / `SeasonalBridgePanel` 23 / `SeasonalYearOverviewPanel` 20 / `SeasonalHealthPanel` 8 / `SeasonalArchivePanel` 6 / `DailyAlmanacChip` 6 / `SolarTermPanel` 1 / `AlmanacGlossaryPanel` 1 / **`SeasonalDepthPanel` 0**（全房最干净，是范式样板）。

### 4.2 三组「语义色各自为政」已定位到确切行号与真实语义

| 字面量 | 处数 | 精确位置 | 真实语义 | 应归 |
|---|---|---|---|---|
| `rgba(255,220,150,α)` | 3 | `SeasonalRituals.vue:308`（光茧 SVG 渐变）、`:1818`、`:1849` | **描金辉光** | `--sr-gold` |
| `rgba(255,107,107,α)` | 4 | `:1044`（仪式卡删除钮 hover）、`:1079`（**夏季标签底**）、`:1519`（**夏季分布条**） | **混装**：删除态 + 夏季标记 | 删除态→`--danger`；夏季→`--sr-season-summer` |
| `rgba(251,146,60,α)` | 3 | `:1084`（**秋季标签底**）、`:1523`（**秋季分布条**）、`SeasonalArchivePanel.vue:220`（**秋季填充条**） | **秋季标记** | `--sr-season-autumn` |
| `rgba(232,221,208,α)` | 19 | `SeasonalRituals.vue` 内 | **米白文字**（该值恰为 `--text-primary` 的 rgb） | `--text-primary-rgb` |

### 4.3 ★ 查实一处此前无人发现的语义缺陷：四季标记色有 3 套并行实现，且「春」色是错的

| 位置 | 春 | 夏 | 秋 | 冬 |
|---|---|---|---|---|
| `SeasonalRituals.vue:1515-1527` `.sr-dist-fill.*` | **`rgba(var(--accent-rgb),…)` = 紫** | `rgba(255,107,107)` | `rgba(251,146,60)` | `rgba(124,184,255)` 天蓝 |
| `SeasonalRituals.vue:1078-1090` `.sr-season-tag.*` | **`var(--accent)` = 紫** | `var(--danger)` | `#cf8b6b` | `#7cb8ff` |
| `SeasonalArchivePanel.vue:218-221` `.sap-season-fill.*` | **`rgba(var(--accent-rgb),…)` = 紫** | `var(--danger-rgb)` | `rgba(251,146,60)` | `rgba(124,184,255)` |

三个缺陷：
1. **「春」色当前是紫**（跟随全局 accent），真实色应是竹青 `#6e9c8e` ⇒ **「随节气」下春季节标签显示为紫**，语义错误
2. **「夏」借用了 `--danger` 语义通道**（危险/删除红）⇒ 同一红既表示「删除按钮」又表示「夏季」
3. **「秋」在三处三个值**（`#cf8b6b` / `rgba(251,146,60)`）；**「冬」用浏览器天蓝 `#7cb8ff`**（Tailwind sky-300），与中式靛青 `#5c84a0` 毫无关系

⇒ **这 12 处是 `--sr-season-*` 四 token 最硬的落地证据**：一个 token 族同时消灭 3 个副本、修正「春=紫」的语义错误、拆掉 `--danger` 语义借用。

### 4.4 并入主理人底本的其它确认

| 底本条目 | 我的独立核验 |
|---|---|
| 纯蓝 `#0d6efd` = Chrome 原生 range 默认色 | ✅ 完全确认。`grep -rn "0d6efd" src/` → **0 命中**；`StarChart.vue:757/770/782` 三 range 无 `accent-color` 也无 `::-webkit-slider-thumb`；`design-tokens.css:723` 移动端触控规则**明确排除** `input[type=range]` ⇒ 全局无 range 兜底。**岁时阁子树内其它 range 控件数 = 0**（逐文件核查 16 文件）⇒ **全站唯一一处 range 漏配，3 行 CSS 可解，不需动令牌体系**。全仓另有 `craft/WorkFormModal.vue` MISS（不在岁时阁） |
| 表面 33 bordered / 0 bgOnly / 80 plain | ✅ 与我的分析一致。`--card-bg: rgba(var(--bg-card-rgb), 0.4)`（`design-tokens.css:415`）+ `--bg-card-rgb` 由 `deriveVars` 的 `lighten(bgPrimary, 0.15)` 派生 ⇒ 底色极弱 ⇒ 全部退回边框表达 |
| 圆角 4 套 `16px(14)/10px(6)/8px(8)/50%(1)` | ✅ 是**实测渲染值**；源码侧我查到更完整的分布（`--hf-r-pill` 25 / `--hf-r-sm` 17 / `--hf-r-md` 14 / **`50%` 17** / `--hf-r-lg` 11 / `--hf-r-hair` 4 / **字面 `2px` 3** / **字面 `999px` 1** / `inherit` 2 / `--hf-r-xs` 1）。**源码里越界值是 3 类不是 1 类**，且 `50%` 在源码是 17 处不是 1 处。**修订**：初版记 14 处，漏 `StarChart.vue:914`（320×320 天区圆盘，`.sc-svg`），经 discovery-analyst 指出后独立复核确认 **17 处为准** |
| 标题序列 H1 30px/600 →（跳 H2）→ H3 14px/500 ×8 → H4 13px/700 | ✅ 完全一致（`RoomHeader.vue:166` + `SeasonalRituals.vue` 8 个 `section h3` + `CivilizationPanel` 2 个 h4）。**8 个 section 共用同一个 `section h3` 选择器 ⇒ 改 8 个标签 + 1 处选择器 = 全页章节层到位**，是全案性价比最高的单点 |
| 分屏密度方差比 10.6 | ✅ 认同。目标 ≤3 可作为「章节化 + 折叠」阶段的验收 |
| 全局 StylePack 整站级、圆角刻意不派生 | ✅ 确认 `stores/style.ts:133-135` 注释：「几何刻度不再由风格包派生：统一交由设计令牌系统（`--hf-r-*`）负责……内联 `--radius-*` 会以『内联 > :root 规则』的优先级架空令牌层」⇒ **圆角收敛不要动 `deriveVars`**，走 `useDesignTokens` 路径 5 |

### 4.5 三处「表面矛盾」的澄清

1. **底本说「派生变量是内联到 `document.body.style`」** —— 实测：accent/bg/text 族是内联到 **`document.documentElement`**（`stores/style.ts:234` `root.style.setProperty`），**只有背景色** `document.body.style.background`（`:237`）。不影响结论（两者都在 `.main-content` 之外 ⇒ 房间覆盖赢）。
2. **底本说「房间级主题既没有作用域隔离机制」** —— 实测**有**：`useRoomStyle`（`.main-content` 作用域）+ `useDesignTokens`（`.main-content` 三层数值刻度）两条通道都在。准确表述应是「**有隔离机制，但缺颜色令牌通道**（`useDesignTokens` 纯数值、`useRoomStyle` 语义是整套主题而非房间强调色）**⇒ 这正是本方案 §2.8 要填的空**」。
3. **底本说「全局 accent 不可动（79 房共用）」** —— 确认。`room-graph.ts` 岁时阁 `group: 'world'`，全站 79 房。**本方案零改全局**。

---

## 5. 迁移路径（修订版 · 按 §2.8 路径 3 + 路径 5）

> 相对初版的变更：Step 1 增「修 `deriveRoomVars` 缺口（独立 bug）」与「星盘 3 行」；Step 2 明确**只改 `--sr-*` 族、不碰 `--accent`**；Step 3 圆角归位改由 `useDesignTokens` 承载。

### Step 1 · 基础设施 + 独立 bug 修复（视觉仅星盘滑块变化）
**新建**
- `assets/seasonal-room.css` —— 12 个 `--sr-*` token 定义 + `.room-seasonal` 变量映射 + `[data-bg="light"]` 浅底覆盖块
- `modules/theme/accent-contrast.ts` —— 从 `stores/style.ts` **抽出** `accentTextRgb()` + `deepenForLight()` 为共享导出（**纯搬迁，行为零变化**）
- `modules/almanac/use-seasonal-accent.ts` —— 照抄 `use-almanac-prefs.ts` 范式（模块级 ref + KV + fail-soft），**复用既有键** `hf:almanac:trad-on` / `hf:almanac:trad-palette`
**修改**
- `stores/style.ts` —— 改为 import 共享函数（**纯搬迁**）
- `modules/customization/useRoomStyle.ts` —— `deriveRoomVars` **补齐 16 项缺口**（`--accent-text(-rgb)` / `--text-high|medium|medium-rgb|dim|bright|faint|low` / `--bg-card-rgb` / `--shadow` / `--transition` + `LIGHT_FLIP` 浅底翻转）—— **这是独立 bug，影响所有用材料工坊覆 accent 的用户**
- `components/StarChart.vue` —— 3 个 range 补 `accent-color: var(--accent)`（**3 行，零布局影响**）
**探针**：`--sr-accent` 非空且等于所选包色 / 其它 78 房 `documentElement` 的 `--accent` 仍 `#7c6cf0` / 星盘滑块 computed `accentColor` = `rgb(124,108,240)` / 四态截图 diff **仅滑块区变化** / `useRoomStyle.test.ts` 全绿 + 新增「覆 accent 后 `--accent-text` 存在且对比度 ≥4.5」断言

### Step 2 · 强调色轴贯通（路径 3：只改 `--sr-*`，不碰 `--accent`）
**修改**
- `views/SeasonalRituals.vue` —— 根元素加 `:class="['room-seasonal', 'sr-pal-' + palette]"`；`useSeasonalAccent()` 消费；**Teleport 光茧层 `.cocoon-overlay` 单独绑同一份 `:style`**（§2.8 Teleport 陷阱）
- `components/AlmanacCalendar.vue` —— ① 删 `:271` 的 palette 类绑定（D1，避免内层覆盖外层）② 删 `:122-126 tradStyle` 的 accent 注入（D2，避免双重注入）③ 本地 `traditionalPalette` 改用 composable（D3，消除读/写分离）④ `.ac-traditional`/`ac-texture`/`ac-seal`/`ac-gold` 四个**能力门控**类保留在月历
- 岁时阁 16 文件 —— **183 处 `var(--accent*)` → `var(--sr-accent*)`**，按属性语义三类映射（`color:`→`--sr-accent-text` / `border*:`+`background*:`→`--sr-accent` / 光晕·填充·描边→`--sr-accent-glow`）
- `modules/almanac/seasonal-mood.ts` —— `PALETTE_ACCENT` 不再是色值事实源（消除 CSS/TS 双份 hex）
**探针**
- `grep -rn "var(--accent" 岁时阁 16 文件` → **0 命中**
- 一屏去重色相族 **≤ 2**（四包 × 深/浅 × 开/关 = **16 态全测**）
- `--sr-accent-text` 对当前卡片底对比度 **≥ 4.5**（Playwright 取样实算）
- 切包**不刷新即生效**（原「切换后刷新岁时节生效」的注释可删）
- `trad-on = false` → 截图与改造前**逐像素一致**
- 其它 78 房截图 diff = **0**
- **A10 外溢门（对端要求，与 C1/A9 同级）**：依次进入任意 ≥5 个其它房间，断言 `getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()` 恒为 `#7c6cf0`，且该房截图与改造前基线 **diff = 0**。**机制正确 ≠ 不会外溢**，此项必须实测不得推理代替
- 四态几何探针：节点重叠 0 / 横向溢出 0 / 文本裁切 0
- **Teleport 光茧层**的 computed `--accent-rgb` = 中式色（非紫）

### Step 3 · 字面量归零 + 圆角收敛（走 `useDesignTokens`）+ H2 补齐
**修改**
- 岁时阁 16 文件 —— **144 处**纯字面量按「色系→用途」批量归组：米白 19→`--text-primary-rgb` / 暖金 3→`--sr-gold` / 四季 12→`--sr-season-*`（**顺带修「春=紫」**）/ 苔绿 12→（按 Q1 结论）/ 罗盘 19→罗盘专用 token / 年方 4→年方专用 token / 暖棕底→`--bg-*`
- 岁时阁 16 文件 —— 圆角 3 类越界字面量归位（`50%`×**17**→`--hf-r-pill` / `2px`×3→`--hf-r-xs` / `999px`×1→`--hf-r-pill`）；`--hf-r-md`×14 按容器/控件分流到 `lg`/`sm`；**`--hf-r-md` 全局刻度本身不动**（`schema.ts` 注释已说明 8 档不强行归位的原因）
- `views/SeasonalRituals.vue` —— 8 个 `<h3>` → `<h2 class="sr-h2">`（行 116/169/176/241/256/264/277/370）+ `section h3{}` → `section h2{}`
**探针**
- `grep -rnoE "#[0-9a-fA-F]{3,8}"` 与 `grep -rnoE "rgba?\([0-9]"` 于 16 文件 → **0 命中**（除 token 定义文件）
- **验收脚本必须用 `grep -rnoE` 全量计数，不得写死文件清单** —— 否则下次新增一个圆点即漏检（本次 `50%` 14→17 的修正正是「写死清单漏文件」的活例）
- `getComputedStyle` 取全页 `border-radius` 去重 → 恰为 **{4, 8, 16, 999}**
- **C1 实测口径**：一屏去重色相族 ≤ 2，且白名单色（方位指针 / 年方四彩 / 季节标记）**只出现在语义位** —— 断言「白名单色的 computed 祖先链上不含 `.card` / `.btn` / 边框态容器」
- 标题序列 `document.querySelectorAll('h1,h2,h3,h4')` → H1→H2→H3→H4 **无跳级**；h2 元素数 = 章节数
- 四态几何探针 0 重叠 / 0 溢出 / 0 裁切；浅底全文字 ≥ 4.5
- 页高变化可解释（仅来自 h2 字号提升 + 折叠）

### 探针通用原则
**每步的「零退化」判据 = 截图 diff**（不是肉眼）。Step 1 diff 仅滑块区；Step 2/3 的 diff 必须能逐项归因到该步的改动项。任一步 diff 出现无法归因的像素变化 ⇒ 该步判定失败，回退。

---

## 附录 · 本轮实证过的文件与命令

**读取**：`assets/design-tokens.css`(933) · `modules/almanac/seasonal-mood.ts`(142) · `modules/almanac/seasonal-theme.ts`(83) · `modules/almanac/use-almanac-prefs.ts`(57) · `stores/style.ts`(397) · `stores/designTokens.ts`(219) · `stores/config.ts` · `components/AlmanacCalendar.vue`(1189) · `components/DirectionCompass.vue`(419) · `components/SeasonMoodBackdrop.vue`(389) · `components/StarChart.vue`(range/CSS 段) · `components/SeasonalArchivePanel.vue` · `components/SeasonalBridgePanel.vue` · `components/SeasonalHealthPanel.vue` · `components/SeasonalDepthPanel.vue` · `components/SeasonalYearOverviewPanel.vue` · `components/SolarTermPanel.vue` · `components/AlmanacGlossaryPanel.vue` · `components/DailyAlmanacChip.vue` · `components/CivilizationPanel.vue` · `components/BaziPanel.vue` · `components/ShichenYiJiPanel.vue` · `components/RoomLayout.vue` · `components/RoomHeader.vue`(192) · `components/AlmanacDayCardSettingsPanel.vue` · `views/SeasonalRituals.vue`(1883) · `views/Settings.vue`(section 段) · `views/EnvironmentEditor.vue`(119) · `modules/customization/useRoomStyle.ts`(184) · `modules/customization/useAppearance.ts` · `modules/design-tokens/schema.ts` · `composables/useDesignTokens.ts` · `engine/storage/kv.ts` · `engine/storage/core.ts` · `engine/room-graph.ts`(344) · `router/index.ts`(192) · `docs/seasonal-visual-review-requirements.md`(376) · `audit/岁时阁视觉复盘-实测底本.md`(178)

**grep/统计**：`--accent` 消费分类（color 37 / border 53 / background 47 / 其他 36 / `--accent-text*` 14，共 183）· **硬编码双口径**（口径 B 306 / 口径 A 144，逐文件表 + 唯一色值 Top 25）· 圆角字面量（16 文件，含 `50%`×**17** / `2px`×3 / `999px`×1 精确行号）· `.ac-traditional` / `.ac-pal-` 类绑定位置（全仓各 1 处）· `--ac-trad-*` 消费者 · `--sm-*` 定义与消费者 · `--term-*`（**不存在，为 TS 常量**）· `hf:almanac:*` KV 键全清单（10 键）· `type="range"` 组件清单 + `accent-color` 覆盖普查（全仓，仅 `craft/WorkFormModal.vue` 另一处 MISS）· `0d6efd` 全仓（0 命中）· `:root` 含 `var(--accent-rgb)` 的令牌清单（10 条）· `stores/style.ts` 内联 `--accent*` 清单（10 条）· **四季标记色 3 处并行实现**（`.sr-dist-fill` / `.sr-season-tag` / `.sap-season-fill`）· 三组语义色字面量精确定位（暖金 3 / 纯红 4 / 橙 3 / 米白 19）· `design-tokens/schema.ts` 颜色支持核查（`toCssVars` 数值守卫）· `data-bg` 全部增删点（`style.ts:297/314`）· `applyEnvironmentConfig` 全部调用点

**2026-02 复核（对端 discovery-analyst 交叉校验）**：
- **`50%` 由 14 处修正为 17 处** —— 漏 `StarChart.vue:914`（`.sc-svg`，`width:320px; height:320px; border-radius:50%`，圆形天区盘）。经逐文件 `grep -c` 独立复算：SeasonalRituals 7 / AlmanacCalendar 2 / DirectionCompass 2 / SeasonalDepthPanel 1 / SeasonalHealthPanel 2 / CivilizationPanel 1 / ShichenYiJiPanel 1 / **StarChart 1 = 17**。17 处**全部落在正方形元素**上 ⇒ 换 `--hf-r-pill`(999px) 渲染等价、视觉零差异的结论不变
- **验收工程约束**：圆角越界清零的验收脚本**必须用 `grep -rnoE` 全量计数，不得写死文件清单** —— 否则下次新增一个圆点即漏检
- **新增 A10 外溢门**（§5 Step 2 探针）：进任意 ≥5 个其它房，`documentElement` 的 `--accent` 恒为 `#7c6cf0` 且该房截图 diff = 0。**机制正确 ≠ 不会外溢**，此项须实测不得推理代替
- **两份文档接口**：与 `docs/seasonal-visual-review-requirements.md`（对端，457 行）附录 A 六点交叉校验 —— C1 / C2 / C4 / A9 / H6 / 苔绿 五点一致，H6 一处数据差异（`50%` 处数，以 17 为准，已同步）

**计算**：WCAG 2.x 相对亮度与对比度公式，参考面深底卡 `#1a1612`（lum 0.0125）/ 浅底卡 `#f7f6f2`；提亮/压深二分搜索，步长 0.002，目标比 ≥ 4.6（脚本实算 5 色 × 2 底 × 2 通道）

**结构变更记录**：修订 2 删除了初版的 §3 迁移路径（已被 §5 修订版取代），章节重编号为 §0–§5，交叉引用同步更新。
