# DESIGN.md — 心流工坊 · Heartflow 设计系统

> 设计哲学：**「深夜食堂 · 暖琥珀」**——温暖、私密、文学感的个人心流空间。
> 本文件为 **awesome-design-md 9 章标准格式**，供 Cursor / Claude Code / WorkBuddy 等 AI 代理直接消费。
> **全部数值取真实代码**（`src/assets/design-tokens.css` + `src/stores/style.ts` + `src/assets/animations.css`），可直接套用。
> 最后校准：2026-12-06（与设计令牌 lint、真码主题包和浅底适配同步）。

---

## 1. Visual Theme & Atmosphere（视觉主题与氛围）

- **品牌哲学**：把「记录与生长」做成一种有温度的仪式感。界面如深夜食堂的暖灯，不喧哗、不冷峻。
- **视觉基调**：温暖人文 · 亲密私密 · 文学沉静。
- **核心视觉特征**：暖琥珀主色 · 近黑底 · 衬线标题 · 微光呼吸 · 光门转场。
- **光影与质感**：以「微阴影 + 克制毛玻璃」为主；**禁止**大面积发光渐变与纯扁平无层次。玻璃仅用于浮层/模态，普通面板用实色。

### 主题体系（重要 · 多包而非单色）
Heartflow 是**可换肤**系统，不是单一主色产品。两套事实来源：

1. **基础令牌品牌 = 暖琥珀 `#d4a574`**：`design-tokens.css` 的 `:root` 硬编码默认，全站 CSS 变量以此为基。这是「品牌灵魂」色。
2. **内置风格包（用户运行时可切换）**：`stores/style.ts` 在 JS 层注入并默认激活：
   | 包 id | 名称 | 主色 | 背景 |
   |---|---|---|---|
   | `default-gravity` | 心流科技风 | `#7c6cf0` | `#0a0a0f` |
   | `warm-amber` | 暖琥珀 | `#d4a574` | `#0d0b09` |
   | `deep-ocean` | 深海 | `#38bdf8` | `#020617` |

   ⚠️ **当前事实**：`style.ts` 仍以 `STYLE_PACKS[0].id = 'default-gravity'`（紫包）为默认激活包，故首次启动渲染为紫色，覆盖基础琥珀。这是**既有用户习惯**，不得擅自切换默认（切换会改变所有人的界面）。
2. **中式氛围四包（朱砂 / 青绿 / 金碧 / 月白）**：岁时阁等传统房间的季节性配色；默认跟随全局 `--accent`，用户主动选包后才分叉，日历色独立持久化（见 `modules/almanac/seasonal-theme.ts`）。

> AI 生成 UI 时以**基础琥珀令牌**为参考；不要把紫包默认值当成“错误”去修。

---

## 2. Color Palette & Roles（调色板与角色）

### Primary Colors（主色 · 基础琥珀令牌）
| 角色 | HEX / rgba | CSS 变量 | 场景 |
|---|---|---|---|
| 品牌琥珀（主交互色） | `#d4a574` | `--accent` | 按钮、链接、强调、激活态 |
| 琥珀 RGB（透明度派生） | `212,165,116` | `--accent-rgb` | glow / dim / border 派生 |
| 琥珀微光 | `rgba(212,165,116,0.08)` | `--accent-glow` | 柔光晕 |
| 琥珀暗调 | `rgba(212,165,116,0.2)` | `--accent-dim` | 徽章底 / 激活态底 |

### Brand & Dark（品牌深色背景）
| 角色 | HEX | CSS 变量 |
|---|---|---|
| 主背景（最深） | `#0d0b09` | `--bg-primary` |
| 深背景 | `#14100b` | `--bg-deep` |
| 最深背景 | `#0a0806` | `--bg-deepest` |
| 表面替代 | `#0f0c09` | `--bg-surface-alt` |
| 面板实色 | `#1a1612` | `--bg-panel` |
| 卡片 RGB 基 | `42,36,30` | `--bg-card-rgb` |

### Accent / Interactive（强调与语义点缀）
| 名称 | HEX | CSS 变量 | 用途 |
|---|---|---|---|
| 琥珀主强调 | `#d4a574` | `--accent` | 主交互 |
| 青绿点缀 | `#5ab8a0` | `--accent-cyan` | 成功/自然/生命类模块 |
| 蓝点缀 | `#6b9fc4` | `--accent-blue` | 知识/冷静类模块 |
| 紫粉点缀 | `#a07c8c` | `--accent-purple` | 情感/关系类模块 |

### Neutral / Gray Scale（中性文字阶 · 实测于 `#0d0b09`）
> ⚠️ 对比度纪律（2026-12-06 真码值）：W2 治理后信息级文字 alpha 已整体上调；深底 `secondary 0.55 / medium 0.64 / dim 0.60 / low 0.60 / faint 0.58 / muted 0.58`，浅底 `[data-bg="light"]` 翻转为 `0.85 / 0.88 / 0.84 / 0.92 / 0.80 / 0.85`。**不要按旧表 0.3/0.4/0.5 生成 UI**。

| 角色 | 深底 rgba | 浅底 rgba | CSS 变量 | 用途 |
|---|---|---|---|---|
| 主文字 | `#e8e0d8` | `rgba(31,27,22,0.95)` | `--text-primary` | 正文/标题 |
| 高亮文字 | `rgba(232,224,216,0.88)` | `rgba(31,27,22,0.95)` | `--text-high` | 强调句 |
| 明亮文字 | `rgba(232,224,216,0.7)` | `rgba(31,27,22,0.90)` | `--text-bright` | 强调正文 |
| 次级文字 | `rgba(232,224,216,0.55)` | `rgba(31,27,22,0.85)` | `--text-secondary` | 标签/说明 |
| 中文字 | `rgba(232,224,216,0.64)` | `rgba(31,27,22,0.88)` | `--text-medium` | 次级正文 |
| 弱化文字 | `rgba(232,224,216,0.60)` | `rgba(31,27,22,0.84)` | `--text-dim` | 占位/辅助 |
| 低文字 | `rgba(232,224,216,0.60)` | `rgba(31,27,22,0.92)` | `--text-low` | 辅助信息 |
| 极淡文字 | `rgba(232,224,216,0.58)` | `rgba(31,27,22,0.80)` | `--text-faint` | 非信息性装饰 |
| 装饰级 | `rgba(232,224,216,0.58)` | `rgba(31,27,22,0.85)` | `--text-muted` | 装饰 fallback |
| 禁用文字 | `#e0e0e0` | `#8a8a8a` | `--text-disabled` / `--text-muted-alt` | disabled 态 |

### Surface & Borders（表面与边框）
| 角色 | rgba / HEX | CSS 变量 |
|---|---|---|
| 卡片表面（半透） | `rgba(42,36,30,0.6)` | `--bg-card` |
| 卡片悬停 | `rgba(55,48,40,0.7)` | `--bg-card-hover` |
| 实色抬升面 | `rgba(35,30,24,0.8)` | `--bg-elevated` |
| 极淡表面 | `rgba(255,255,255,0.03)` | `--bg-surface` |
| 边框（标准） | `rgba(212,165,116,0.12)` | `--border-color` |
| 边框（轻） | `rgba(212,165,116,0.06)` | `--border-light` |
| 卡片别名底 | `rgba(42,36,30,0.4)` | `--card-bg` |

### Semantic Colors（语义色）
| 语义 | HEX | CSS 变量 |
|---|---|---|
| 成功 | `#34d399` | `--success` |
| 成功浅 | `#6aba7a` | `--success-light` |
| 危险 | `#ff6b6b` | `--danger` |
| 错误 | `#ef4444` | `--error` |
| 警告 | `#f0c040` | `--warning` |

### Shadow Colors（阴影）
| 角色 | 值 |
|---|---|
| 标准阴影 | `--hf-shadow` = `--hf-shadow-md` = `0 6px 24px`（颜色随消费点 alpha） |
| 阴影刻度 | `--hf-shadow-xs/sm/md/lg/xl/2xl/drawer` + `--hf-ring-focus`；存量 104 处裸投影仅提示，新增必须用刻度 |
| 琥珀微光 | `0 0 40px rgba(212,165,116,0.06)` (`--shadow-glow`) |
| 语义色文字 | `--hf-text-success/danger/warning/info`：深底亮色，浅底加深版（#1f7a56 / #b42318 / #8a5a00 / #24577a） |
| 别名层 | `--color-text-*` / `--color-border-*` / `--color-background-*` / `--border-radius-*` 均指向上述语义令牌，**不复制色值**，深/浅底自动翻转 |

### 琥珀色阶（暖光 3500K 系列）
`--amber-50 #fde8c8` · `--amber-100 #f5d5a0` · `--amber-200 #e8c078` · `--amber-300 #dbaa58` · `--amber-400 #cf9640` · `--amber-500 #c28130` · `--amber-600 #a66a24` · `--amber-700 #8a541c` · `--amber-800 #6e4016` · `--amber-900 #523010`

---

## 3. Typography Rules（排版规则）

### Font Family（⚠️ 远程字体默认关闭 · 宪法门控）
> 2026-12-06 真码：`index.html` **无任何外链**，远程 webfont 由 `src/modules/guard/useRemoteFonts.ts` 按宪法第 1 条「本地私有」默认关闭；仅在宪法页面主动开启「允许远程字体加载」后才运行时注入 `<link>`。关闭时全部回落系统字体栈，`--font-*` 已带 fallback，不会白屏。默认交付一律按**离线可渲染**设计。

| 用途 | 字体栈 | CSS 变量 |
|---|---|---|
| 标题（中） | `'Noto Serif SC', 'Noto Sans SC', 'Source Han Serif SC', serif` | `--font-heading-zh` |
| 正文（中） | `'Noto Sans SC', 'Noto Sans', system-ui, -apple-system, sans-serif` | `--font-body-zh` |
| 标题（英） | `'Poppins', 'Arial', sans-serif` | `--font-heading-en` |
| 正文（英） | `'Lora', 'Georgia', serif` | `--font-body-en` |

### Type Scale（完整层级）
| 级别 | 字号 | 字重 | 行高 | 字距 | 用途 |
|---|---|---|---|---|---|
| Display Hero | 40px | 600 | 1.15 | -0.02em | 首页主标题 |
| H1 | 32px | 600 | 1.20 | -0.01em | 视图标题 |
| H2 | 26px | 600 | 1.25 | 0 | 区块标题 |
| H3 | 21px | 600 | 1.30 | 0 | 卡片标题 |
| H4 | 18px | 500 | 1.40 | 0 | 子标题 |
| Body | 14px | 400 | 1.60 | 0 | 正文 |
| Small | 13px | 400 | 1.50 | 0 | 辅助说明 |
| Nano | 11px | 500 | 1.40 | 0 | 大写标签/徽章（uppercase） |

**设计哲学**：衬线标题传递「书写与沉思」，无衬线正文保证长文可读；字体栈只表达偏好，**离线系统回退必须可读**，不得把远程字体当成渲染前提。字号阶梯实际由 `--hf-f-micro..7xl` 经 `--hf-font-scale` 缩放，字距保持 0（旧表的负 tracking 已废弃）。

---

## 4. Component Stylings（组件样式）

> 所有组件**必须走共享基类**（见 `src/components/ui/`），禁止各视图自起 `.btn-save/.panel-*` 等散类名。

### Buttons（4 变体）
```css
/* Primary */
.btn-primary { background: var(--accent); color: #1a1208; border: none;
  border-radius: var(--hf-r-md); padding: 10px 20px; font-weight: 600;
  transition: var(--transition); }
.btn-primary:hover { filter: brightness(1.08); box-shadow: var(--shadow-glow); }
.btn-primary:active { transform: translateY(1px); }
.btn-primary:disabled { background: var(--text-muted-alt); cursor: not-allowed; }

/* Secondary */
.btn-secondary { background: transparent; color: var(--accent);
  border: 1px solid var(--border-color); border-radius: var(--hf-r-md); padding: 10px 20px; }

/* Ghost */
.btn-ghost { background: transparent; color: var(--text-medium); border: none;
  border-radius: var(--hf-r-md); padding: 10px 20px; }
.btn-ghost:hover { background: var(--bg-surface); color: var(--text-primary); }

/* Danger */
.btn-danger { background: var(--danger); color: #1a0a0a; border: none;
  border-radius: var(--hf-r-md); padding: 10px 20px; font-weight: 600; }
```
> 全站按钮圆角统一 `var(--hf-r-md)=10px`，padding 纵向 ≥10px（满足 44px 触控高度需配合字号）。

### Cards
```css
.card { background: var(--bg-card); border: 1px solid var(--border-light);
  border-radius: var(--hf-r-lg); padding: 20px; box-shadow: var(--shadow); }
.card--elevated { background: var(--bg-elevated); }
```

### Inputs
```css
.input { background: var(--bg-surface); color: var(--text-primary);
  border: 1px solid var(--border-color); border-radius: var(--hf-r-md);
  padding: 10px 12px; }
.input::placeholder { color: var(--text-dim); }
.input:focus { outline: none; border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(212,165,116,0.20); }
```

### Navigation（侧栏/顶栏）
```css
.nav-item { color: var(--text-medium); padding: 10px 14px; border-radius: var(--hf-r-md); }
.nav-item:hover { background: var(--bg-surface); color: var(--text-primary); }
.nav-item--active { color: var(--accent); background: var(--accent-dim);
  box-shadow: inset 2px 0 0 var(--accent); }
```

### Badges / Tags
```css
.badge { display: inline-flex; align-items: center; padding: 2px 8px;
  border-radius: 999px; font-size: 11px; font-weight: 500; letter-spacing: 0;
  background: var(--accent-dim); color: var(--accent); }
```

### Modals / Dialogs
```css
.modal-mask { position: fixed; inset: 0; background: rgba(10,8,6,0.6);
  backdrop-filter: blur(8px); display: grid; place-items: center; z-index: 1000; }
.modal { background: var(--bg-elevated); border: 1px solid var(--border-color);
  border-radius: var(--hf-r-lg); padding: 24px; box-shadow: var(--shadow);
  animation: summon-fade-in 0.32s cubic-bezier(0.22,1,0.36,1); }
```

---

## 5. Layout Principles（布局原则）

- **Spacing System**：基数 4px；真码刻度 `--hf-s-xxs 2 / xs 4 / sm 8 / md 12 / lg 16 / xl 20 / 2xl 24 / 3xl 32 / 4xl 40 / 5xl 48 / 6xl 64`（旧 `--spacing-*` 为别名）。
- **Grid**：内容最大宽 `1200px`；桌面应用主区采用 `padding: 24px` 容器；多栏间距 `16–24px`。
- **Container**：视图根容器 `max-width: 1200px; margin: 0 auto; padding: 24px`。
- **Section Spacing**：区块间 `24–40px`；卡片网格 `gap: 16px`。
- **留白哲学**：心流空间需「呼吸感」——内容密度高时用 `gap:16px` 而非 8px；避免满屏卡片堆叠，每屏保留 ≥1 处负空间。
- **圆角**：`--hf-r-hair 2 / xs 4 / sm 8 / md 10 / lg 16 / badge 20 / device 32 / pill 999`（档位不可合并：2px 是进度条、20px 是徽章、32px 是设备外框）。

---

## 6. Depth & Elevation（深度与层级）

### Shadow System
| 级别 | box-shadow |
|---|---|
| `--hf-shadow-xs` | `0 2px 8px` |
| `--hf-shadow-sm` | `0 4px 16px` |
| `--hf-shadow-md` | `0 6px 24px`（`--hf-shadow` 同值） |
| `--hf-shadow-lg/xl/2xl` | `0 8px 32px` / `0 12px 48px` / `0 20px 60px` |
| `--hf-shadow-drawer` | `-4px 0 28px` |
| `--hf-ring-focus` | 双环焦点（不拿普通投影代替） |
| `--shadow-glow` | `0 0 40px rgba(212,165,116,0.06)`（艺术层，不属 elevation 刻度） |

### Surface Layers
`background(#0d0b09) → surface(rgba 白0.03) → card(rgba 42,36,30,.6) → elevated(rgba 35,30,24,.8) → overlay(模态)`

### Z-index Scale
`--hf-z-base 0 · raised 1 · local 10 · panel 100 · dialog 1000 · overlay 2000 · toast 10000`（无单位；层内次序用 `calc(档位 ± n)` 保序，唯一裸值 10001 为路线进度条）

### Backdrop Effects（玻璃纪律 ⚠️）
> `backdrop-filter` 在 54 文件使用，含 `blur(2px)×11`、`blur(0)×5` 等无效装饰；webview 下昂贵。
- **允许**：模态遮罩 `blur(8px)`、浮层 `blur(12px)`。
- **禁止**：普通面板/卡片用玻璃；`blur<4px` 或 `blur(0)` 视为无效，删除。
- 统一令牌：`--glass-blur: 8px; --glass-bg: rgba(42,36,30,0.55);`

---

## 7. Do's and Don'ts（设计规范与禁忌）

**Do's**
1. 中文标题声明 Noto Serif SC 字体栈，但必须能在**离线系统回退**下可读；不擅自开启远程字体。
2. 承载信息的文字对比度 ≥ WCAG AA，深/浅底都测（`--hf-text-*` 语义色已双档）。
3. 组件优先复用 §10 的真实共享原语，不假设 `src/components/ui/` 存在。
4. 动效缓动只引用 `--hf-ease-*`，时长用 `--hf-motion-*`，并受 `--hf-animate-speed` 调速。
5. 玻璃仅用于模态/浮层；普通面板用实色 `--bg-elevated`。
6. 用 `--accent-cyan/blue/purple` 做模块语义点缀，保持琥珀主色统一。
7. 尊重 `--hf-animate-speed` 等宪法调速变量（见 §9），勿硬编码秒数绕过。

**Don'ts**
1. ❌ 把远程字体当作渲染前提，或在 `index.html` 写死外链（违反宪法第 1 条）。
2. ❌ 按旧 alpha（0.3/0.4/0.5）写信息级文字；一律消费当前 `--text-*` 双主题档。
3. ❌ 每视图自起 `.btn-*`/`.panel-*` 散类名。
4. ❌ 新增 `backdrop-filter` 与渐变装饰；存量数量以 lint/探针为准，不按旧文档口径。
5. ❌ 用青紫 AI 渐变、纯发光、英雄指标卡等 AI slop 套路。
6. ❌ `blur<4px` 或 `blur(0)` 的伪玻璃。
7. ❌ 布局属性（width/height/left/top）做动画——只用 transform/opacity。

---

## 8. Responsive Behavior（响应式行为）

> 产品为 Tauri **桌面应用**（`body{overflow:hidden}`），主场景固定窗口；以下用于窗口缩放与未来移动端。

- **Breakpoints**：`sm 640 / md 1024 / lg 1440 / xl 1920`（桌面为主，`lg` 为最佳视窗）。
- **Touch Targets**：交互元素最小 `44×44px`（按钮 padding 纵向 ≥10px + 14px 字号达标）。
- **折叠策略**：`lg` 以下多栏转单栏；侧栏可收起为图标栏；卡片网格 `lg 3列 / md 2列 / sm 1列`。
- **Font Scaling**：`clamp()` 流式字号；用户系统字号放大时不破版（禁固定 px 强约束关键尺寸）。
- **显示密度**：环境编辑器 `density`（`compact 0.94` / `normal 1` / `spacious 1.06`）经 `root.style.zoom` 整窗均匀缩放，间距与字号同比例变化。

---

## 9. Agent Prompt Guide（AI 代理提示指南）

**Quick Reference**
- 主题：暖琥珀深色（`--bg-primary #0d0b09` / `--accent #d4a574` 为基础令牌；运行时可切换紫/蓝包）
- 字体：标题 Noto Serif SC + Poppins；正文 Noto Sans SC + Lora
- 圆角：`--hf-r-*` 刻度；间距 `--hf-s-*`；阴影 `--hf-shadow-*`
- 动效：`--hf-ease-*` / `--hf-motion-*`；仅 transform/opacity
- 组件：一律走 `src/components/ui/` 基类

### 宪法软效果调速变量（运行时由 `useEffect(target)` 注入，A2 接线目标）
以下 8 个 `--hf-*` 变量由宪法引擎在 `:root` 注入，组件动效/视觉应**消费**它们而非硬编码，确保宪法第2条「超级自定义」生效：

| 变量 | 默认 | 语义 |
|---|---|---|
| `--hf-animate-speed` | `1` | 全局入场/过渡时长倍率（除法缩放，启用 0.9 更从容） |
| `--hf-breathing-speed` | `1` | 呼吸/微光节奏倍率 |
| `--hf-particle-density` | `1` | 引力场粒子密度 |
| `--hf-empty-space` | `1` | 负空间留白倍率 |
| `--hf-night-dim` | `1` | 夜间调光强度 |
| `--hf-sabbath` | `1` | 安息日（静默）强度 |
| `--hf-scene-transition` | `1` | 场景转场节奏 |
| `--hf-silence` | `1` | 沉默/降噪强度 |

> 接入约定：组件动画时长写 `calc(0.5s / var(--hf-animate-speed, 1))`，绝不写死 `0.5s`。

### 主题切换 API（前端 `stores/style.ts`）
- `useStyleStore().activate(id)` 切换内置包；`createFromBaseColor(name, color, mode)` 从基础色生成包；`importPack(share)` / `exportPack(id)` 导入导出 `.stylepack`。
- 环境编辑器覆盖：`applyEnvironmentConfig(cfg)` 支持 `accentColor` / `background`(default|dark|light|nature|ocean) / `fontFamily`(serif|sans-serif|monospace) / `transition`(none|slide|normal) / `density`。

### Component Prompts（可直接复制）
1. `基于 DESIGN.md 生成 BaseButton.vue，含 primary/secondary/ghost/danger 四变体，用 --accent 与 --hf-r-md`
2. `基于 DESIGN.md 生成 BaseCard.vue，半透 --bg-card + --border-light + --hf-r-lg + --shadow`
3. `基于 DESIGN.md 生成 BaseInput.vue，focus 用 --accent 3px ring`
4. `基于 DESIGN.md 生成 BaseModal.vue，遮罩 --glass-blur 8px + summon-fade-in 入场`
5. `把现有 views/Home.vue 中的 .panel-* 散样式重构为使用 BaseCard/BaseButton`

### Iteration Guide
1. 先对齐色彩与字体，再动组件，最后动效。
2. 每改一组件，跑 `vue-tsc --noEmit` + `eslint . --quiet` + `madge --circular` + `vitest run`。
3. 玻璃/渐变每加一处，问「能否用实色+阴影替代？」
4. 任何新文字色，先用对比度检查（≥AA）。
5. 不引入新设计 token，优先复用现有 `--accent-*`/`--text-*`/`--hf-s-*`；缺别名时补 `design-tokens.css` 的**映射层**，不复制色值。
6. 动效时长受 `--hf-animate-speed` 影响，勿硬编码秒数；缓动用 `--hf-ease-*` 而非裸关键字。
7. 组件默认 `scoped` 样式 + props 控制变体，避免全局污染。
8. 完成后用真机窗口缩放验证不破版。

---

## 10. 共享原语清单（实际落地 · 2026-09 补充）

> 本节把 §4 的「共享基类」对齐到仓库**真实结构**。当前共享原语**不在** `src/components/ui/`（该目录不存在），而是落在 `src/components/` 与 `src/assets/states.css`。新增 / 补全 UI 时请**优先复用**下列已落地原语，禁止重造散写版本。

### 空态 EmptyState（必用）
- 文件：`src/components/EmptyState.vue`（`.hf-empty*` scoped 样式）。已接入：ComponentMarket / DataAsset / HomeSpace / Study / EmotionGarden / Constitution。
- Props：`icon`(emoji) · `title`(主文案) · `hint`(引导语) · `ctaLabel`(默认「新建」) · `glow`(默认 `true`) · `ctaDisabled`；事件 `@cta`。
- **规则**：所有「无内容」占位统一用 `<EmptyState>`，禁止再散写 `.empty-*` 三件套（icon/text/hint 各写各的 scoped）。
- **无操作按钮的空态必须显式传 `cta-label=""`**，否则会渲染默认「新建」按钮。
- **氛围型房间保留 `glow` 默认呼吸光晕**（如情绪花园）；普通房间用 `:glow="false"` 保持安静。
- 样式：虚线边框卡片 + `--bg-surface` 底 + 呼吸光晕；受宪法调速钩子控制（`--hf-empty-space` 留白 / `--hf-silence` 沉默 / `--hf-breathing-speed` 节奏）。

### 全局交互状态原语（states.css，零特异性 `:where()` 兜底）
- `.hf-state*` 内联状态条（loading/success/error/warning/info）+ `__icon` / `__text` / `__action`。
- `.hf-spinner` 行内加载圈；`.hf-shimmer` 骨架闪烁（仅动 `background-position`）。
- `.hf-sr-only` 屏幕阅读器专用文本；`.hf-tap-safe` 触屏最小命中区（≥24×24）。

### 房间页头（RoomLayout / RoomHeader）
- 53 个房间已接 `RoomLayout → RoomHeader`；页头类名口径 `.rh-title / .rh-kicker / .rh-subtitle / .rh-ornament / .rh-orn-line / .rh-orn-diamond`。
- 旧 `.wl-* / .sr-* / .ce-* / .header-kicker / .orn-*` 已失效，迁移时勿复用。
- 其余约 35 间裸写头部应逐步迁移到 RoomLayout（见后续「统一 padding / 头部」轴）。

### 令牌治理红线（重申）
- 组件 / scoped 样式**新增禁止硬编码色值**（令牌定义文件除外）；带透明度令牌色一律 `rgba(var(--xxx-rgb), a)`。存量 10016 处提示级裸色属刻度外装饰色，需先建色板刻度才能收敛，不批量“改造”。
- 间距走 `--hf-s-*`、圆角走 `--hf-r-*`、z 轴走 `--hf-z-*`、阴影走 `--hf-shadow-*`、`--hf-ease-*` 管缓动；动效时长走 `--hf-motion-*` 并受 `--hf-animate-speed` 调速。
- 缺语义名时补 `design-tokens.css` 的别名映射（如 `--color-text-*` → `--text-*`），由 lint 的 undefined-token 闸门兜底；禁止在组件里写无定义、无 fallback 的 `var()`。
- 动画只动 `transform` / `opacity` / `background-color`；CSS 自定义属性当 `<time>` 必须带单位（`${n}ms`），否则回退 `0s` + `infinite` 致整屏高频闪。


---

## 12. 装饰预算（2026-12 审美治理）

把「暖黑底 + 克制的琥珀」落到可执行的数字上；守卫脚本 `scripts/gates/check-decor-budget.mjs` 按只降不升的阈值卡住回潮。

| 项 | 预算（必须 ≤） | 说明 |
| --- | --- | --- |
| `infinite` 动画声明总数 | **315** | 现为 315。新增常驻循环一律先抵掉旧的 |
| `backdrop-filter` 声明总数 | **236** | 现为 236。毛玻璃只留给顶/底常驻 chrome 与模态；背景不透明度 ≥0.82 的元素不再叠 blur，内容卡片优先半透明纯色 |
| 常驻无限动画可动属性 | transform / opacity / color / background-color / fill / stroke / stroke-opacity / stroke-dash* / visibility | 覆盖 `box-shadow`、`filter`、`text-shadow`、`background-position`、`width/height`、SVG `r`、`top/left` 的无限循环属于违规 |
| 高开销 infinite 例外 | 4 条白名单 | 骨架屏 `hf-shimmer-move`、路由进度 `rp-shimmer`、扫码线 `lqs-scan`、庆祝事件 `celebRipple`；不新增常驻氛围例外 |

- **默认安静**：背景纹理（颗粒/玻璃/金属/水面/时间河流光）保持静态；呼吸、浮动只保留在核心主体上，且只动 `opacity` / `transform`。
- **全局壳层**：侧栏品牌徽记、侧栏底部光痕、侧栏任务点、全局颗粒层均已去掉无限循环或改为 opacity 脉冲；全屏常驻脉冲仅保留 `.ambient-glow` 一盏。
- **豁免路径**：系统 `prefers-reduced-motion: reduce` 由 `states.css` 统一兜底，无需组件各自实现。
- **新增装饰流程**：先减后加 —— 新加一处常驻循环必须删掉一处旧循环，且不得使用高开销属性；守卫闸门会在超预算时报错。
