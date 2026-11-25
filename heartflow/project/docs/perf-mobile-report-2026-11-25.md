# Heartflow 移动端性能真机实验报告

**日期**：2026-11-25
**结论一句话**：手机端「卡」的主因**不是网络慢，而是主线程被占死**——首屏前有约 **2.1 秒连续阻塞**（单条长任务），交互时每次写库还要**整库序列化**（真实数据量下 120–200ms），叠加**单路由 963KB 的样式表**，导致「点一下卡一下、切页面卡一下」。

---

## 一、实验方法（可复现）

| 项 | 取值 | 说明 |
|---|---|---|
| 构建 | `vite build`（**生产构建**） | dev 模式有 HMR 与未压缩代码，测出来是假数据 |
| 服务 | 自带 gzip 静态服务器 | `vite preview` 默认不带压缩，会失真；对齐真实 CDN |
| 浏览器 | Playwright + 真实 Chromium 1234（headless） | 非模拟器，是真浏览器内核 |
| 视口 | 390×844 / **DPR 3** / isMobile / hasTouch / Android UA | 主流安卓机 |
| CPU | **节流 4×** | 中低端机在负载下的典型倍率 |
| 网络 | 4Mbps ↓ / 1Mbps ↑ / **RTT 100ms** | 移动 4G 典型值 |
| 覆盖 | **89 条路由全量**，每路由独立新页 | 避免路由间缓存与状态污染 |
| 采集 | navigation timing、LCP、longtask、TBT、rAF 帧率、JS 堆、transferSize、控制台错误 | PerformanceObserver + CDP |

**仿真参数会显著影响绝对值**（尤其 GPU 相关项，本环境是 SwiftShader 软件渲染）。下文所有结论均基于同一组参数，横向对比有效，绝对值偏悲观。

---

## 二、实测总览（89 路由，生产构建）

| 指标 | p50 | p90 | max | 参照 |
|---|---|---|---|---|
| LCP | **2052ms** | 2232ms | 2292ms | 抖音自述问题态 FCP >800ms |
| load | 1568ms | 1674ms | 2952ms | — |
| **TBT（总阻塞时间）** | **1249ms** | 1558ms | **3363ms** | 抖音目标 TTI ≤ 300ms |
| 长任务数 | 3 | 4 | 6 | — |
| **单条最长长任务** | **1062ms** | 1159ms | **2033ms** | 单条 >1s = 界面完全冻结 |
| **稳态 FPS** | **14** | 50 | 60 | 抖音要求 50–60 |
| 传输量 | 19KB（热缓存） | 89KB | 688KB（冷启动） | — |
| JS 堆 | 11.6MB | 12.7MB | 13.4MB | — |
| DOM 节点 | 486 | 632 | 2867 | — |
| **运行时错误路由** | **0** | | | 功能层无回归 |

### 冷启动首访（`/`）
```
传输 672KB（index.js 575KB gzip + index.css 48KB gzip）
load 2952ms · 单条长任务 1189ms · TBT 1139ms · FPS 10
```

### 关键对照
> **热缓存下每条路由只传 17.9KB，但 TBT 依然 1.0–3.4 秒。**
> ⇒ 网络不是瓶颈，**主线程才是**。用户说的「卡」是阻塞感，不是慢。

### 最差路由
| 路由 | TBT | 最长任务 | FPS | DOM |
|---|---|---|---|---|
| `/advisors` | 3363ms | 2033ms | 37 | 1202 |
| `/goals` | 3075ms | 1916ms | 23 | 1186 |
| `/constitution/editor` | 2855ms | 1615ms | 32 | 1476 |
| `/knowledge` | 2742ms | 1616ms | 16 | 1059 |

FPS 跌到 0–2 的路由（`/reward` `/anchor` `/worklog` `/map` `/body-wisdom` `/plugin-market` …）：采样窗内主线程被长任务连续占满，rAF 回调排不上队 → 界面「冻住」。

---

## 三、根因分析（CPU Profiler 实测归因）

对 `/goals` 做 CDP CPU 采样（0.5ms 间隔），**跨路由结果一致** ⇒ 属启动期固定成本：

| 热点 | 耗时 | 占比 | 身份 |
|---|---|---|---|
| `(program)` | 1874.8ms | 33.1% | 脚本编译/解析 + 渲染管线（入口 1.79MB 的代价） |
| `(idle)` | 1378.7ms | 24.3% | 等网络 |
| **`M9`** | **1216.7ms** | **21.5%** | `detectDeviceTier()` → **创建 WebGL 上下文** |
| **`D`** | **363.7ms** | **6.4%** | `getAdvisors()` → **整库 `JSON.parse`** |

长任务条目：`start=139ms dur=2127ms` —— 一条连续 2.1 秒的主线程阻塞，**发生在首帧之前**。

### 根因 1 · 首屏前探测 WebGL，代价 1.2 秒，且在手机上白花

```ts
// modules/adaptive/device-tier.ts
const canvas = document.createElement('canvas')
const gl = canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')
```
微基准（同一移动仿真环境）：
```
WebGL 上下文创建（首次）:  958 ms   ← device-tier.ts
WebGL 上下文创建（第二次）:  4.6 ms
仅读 hardwareConcurrency/deviceMemory: 0.5 ms
```

调用链：
```
App.vue:32  <CanvasRoom ... />          ← 无条件挂载
  └─ CanvasRoom.vue:367  const quality = useAdaptiveQuality()
       └─ useAdaptiveQuality.ts:34  const detectedTier = detectDeviceTier()   ← 急切调用，非惰性
```

**讽刺之处**：`useAdaptiveQuality.ts:39-41` 里，手机会被强制判为 `low` 档
```ts
if (!override.value && bp.isPhone.value) return 'low'
```
⇒ **手机上探测结果被直接丢弃，但这 958ms 照付**。先判机型、再决定要不要探测，即可省掉这整块。

> 注：958ms 是软件渲染（SwiftShader）下的最坏值；真机 GPU 通常 50–200ms。但低端 Android WebView 上首次建上下文仍可达数百毫秒，机制成立。

### 根因 2 · 模块级初始化就整库解析

```ts
// modules/advisor/coordinator.ts:59   ← 类属性初始化 = import 时执行
advisors: AdvisorProfile[] = storage.getAdvisors(),
```
→ `loadSchema()` → `localStorage.getItem` + **整库 `JSON.parse`** + `hydrate`。
放在模块顶层意味着**任何页面只要 import 到它就在首屏前付这笔钱**，与路由无关。

### 根因 3 · Web 端存储是「单 key 全量库」，且写后清缓存

```ts
// engine/storage/core.ts — LocalStorageBackend（Web/手机走这条）
save(schema) { localStorage.setItem(STORAGE_KEY, JSON.stringify(schema)) }   // 整库序列化 + 同步写
```
```ts
// saveSchema：明文态把缓存清空 ⇒ 下次读必须重新整库解析
if (encActive.value) { _schemaCache = schema } else { _schemaCache = null }
```
调用点 **778 处**（691 处在 modules）。全库写放大曲线（实测）：

| 库大小 | JSON.parse | JSON.stringify | localStorage.setItem |
|---|---|---|---|
| 187KB | 3.7ms | 6.6ms | 4.4ms |
| 937KB | 13.5ms | 21.4ms | 26.9ms |
| **3756KB** | 47.2ms | **95.8ms** | **103.4ms** |

⇒ 真实用户数据累积到 1–3MB 后，**任何一次状态变更 = 约 120–200ms 主线程同步阻塞**，再叠加写后清缓存导致的重新解析。**这就是「点一下卡一下」的来源。**
（桌面端走 Tauri→SQLite，无此问题——所以「桌面流畅、手机卡」是架构差异，不是错觉。）

### 根因 4 · 首屏必下 608KB gzip，其中 3D 库被静态打进首屏

产物盘点（`vite build`）：
```
JS  199 chunk / 10.82MB 未压缩 / 3.46MB gzip
CSS 106 chunk /  5.23MB 未压缩 / 0.73MB gzip
首屏 = index.js 1.79MB(raw) 561.6KB(gzip) + index.css 275.3KB(raw) 46.7KB(gzip) = 608KB gzip
```

**three.js 整个在入口 chunk 里**，链路：
```
main.ts → App.vue
  ├─ :330 import CanvasRoom.vue → modules/world-shell/index.ts（桶文件）
  │     └→ courtyard-3d.ts / stars-3d.ts → import * as THREE from 'three'
  └─ :331 import SurfaceStage.vue → Hall3DSurface.vue / Map2DSurface.vue → 同样 → three
```
`three.module.js` 本身 1274KB raw / 258KB gzip（tree-shake 后仍占入口大头）。

**放大器**：`vite.config.ts` **完全没有 `build` 段** ⇒ 无 `manualChunks`、无 vendor 拆分、无 chunk 体积告警。

### 根因 5 · 共享 CSS 被重复打包，单路由 963KB

`<style scoped src="...">` 会给每条选择器加各自 scope id，**scope id 不同 ⇒ 无法去重**：

| 共享 CSS | 引用组件数 | 源码 | 构建产物 |
|---|---|---|---|
| `knowledge-shared.css` | **19** | 56KB | **963KB** |
| `craft-shared.css` | 10 | 44KB | 386KB |
| `guard-shared.css` | 5 | 44KB | 277KB |

数字精确吻合（19×56KB≈1064KB vs 实测 963KB）。⇒ 每次路由切换都要解析几十万字节的样式表并做样式重算。

### 根因 6 · 自适应降级能力全是死代码

| 能力 | 状态 |
|---|---|
| `PerfGovernor`（降 DPR/阴影） | **零消费方** —— 只有自身定义文件 |
| `useAdaptiveQuality` | 已接 CanvasRoom，但 `dprCap` **无任何消费方** |
| `routePrefetch`（空闲预取 12 个高频房间） | **默认关闭**（`perf:route-prefetch` 默认 false） |

`routePrefetch.ts` 注释自述：「经 A/B 实测未能消除首进卡顿（首进卡顿源于 dev 编译产物 / 渲染管线，非懒加载分片本身）」。
**这个结论的口径有问题**——A/B 是在 **dev 模式**做的，而生产模式下 4G 网络下 chunk 下载本身就是大头。

---

## 四、对标抖音：我们的「卡」和抖音的「慢」不是一回事

抖音公开实践中的关键阈值与做法：

| 维度 | 抖音（公开实践） | Heartflow 实测 | 差距 |
|---|---|---|---|
| 首屏可交互 | TTI 中位 420ms，目标 ≤ **300ms**（人类感知流畅阈值） | TBT **1249ms** | **≈4×** |
| 冷启动 FCP | 优化后 <800ms | 2052ms | 2.6× |
| 帧率 | 50–60fps | **14fps**（p50） | 4× |
| 阻塞容忍 | 单任务不超 50ms（超出即计入 TBT） | 单任务 **1062ms** | 20× |

抖音的**方法论**（可直接借鉴的四条）：

1. **启动任务调度框架**：把初始化按阶段拆分，`Application.onCreate` / `Activity.onCreate` / View 构建 / 渲染 / 首屏数据加载，每阶段定义必须完成的任务，其余延后或异步。
2. **非首屏组件坚决不提前初始化**（评论弹窗、底部 Tab 懒加载模块），避免"看起来没用的东西抢首屏资源"。
3. **首屏数据三件套**：预加载 + 缓存 + 网络优先级调度。
4. **启动耗时归因五分类**：CPU Time / CPU Schedule / IO Wait / Lock Wait / IPC，逐项定责。

**对标结论**：抖音优化的是**时间**（秒开），我们的问题是**阻塞**（主线程被占死）。
用户在手机上的体感是「卡」而非「慢」——因为界面冻住 1 秒比加载慢 1 秒更难受。

### 我们的差距清单（按投入产出排序）

| # | 优化项 | 依据 | 预估收益 |
|---|---|---|---|
| **1** | **手机端跳过 WebGL 探测**（先判 `bp.isPhone` 再决定是否 `detectDeviceTier`；或改惰性 `computed`） | 根因 1，微基准 958ms | 首屏前主线程 **−0.5~1.2s** |
| **2** | **`getAdvisors()` 移出模块级初始化**（改惰性 getter / 移到组件 onMounted） | 根因 2，实测 363.7ms | 首屏前 **−0.36s** |
| **3** | **three.js 从入口 chunk 剥离**（`App.vue` 里 CanvasRoom/SurfaceStage 改 `defineAsyncComponent`；`world-shell` 桶文件拆开 three 的 re-export） | 根因 4 | 首屏 gzip **−约 200–300KB**，并让 `three` 只在 3D 路由下载 |
| **4** | **共享 CSS 去重**（`<style scoped src>` → 拆成「全局一次 + 组件只留差异化部分」，或用 CSS 变量/组合类替代重复规则） | 根因 5 | 单路由 CSS **963KB → 约 60KB** |
| **5** | **Web 端存储引入 IndexedDB**（异步、不阻塞主线程）+ 写去抖 + 保留缓存 | 根因 3 | 交互卡顿 **−100~200ms/次** |
| **6** | **补 `build.rollupOptions.manualChunks`**（vendor:vue / vendor:three / vendor:pdf 分离） | 根因 4 | 长期缓存命中提升，避免整包失效 |
| **7** | **接线 `routePrefetch`**（默认开），但**必须先在生产构建下重做 A/B** | 根因 6 | 首进房间分片下载前置 |
| **8** | **接线 `PerfGovernor` / `dprCap`** | 根因 6 | 3D 路由弱机保帧率 |
| **9** | **首屏骨架 + 关键 CSS 内联**（entry CSS 275KB → 只内联首屏所需） | 根因 4 | LCP **−0.3~0.6s** |
| **10** | **把 `getAdvisors` 类模块级存储读取统一改为惰性**（全仓扫描顶层副作用） | 根因 2 同类 | 防止复发 |

---

## 五、复现方式

```bash
cd project/frontend

# 1) 生产构建（避开沙箱批量删除保护，用新目录）
npx vite build --outDir dist-perf --emptyOutDir false

# 2) 全量 89 路由移动端性能探针
NODE_PATH="C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules" \
  node audit/_perf_mobile_probe.mjs dist-perf audit/_perf_mobile_result.json

# 3) 单路由 CPU 归因（Profiler 采样到函数级）
MSYS_NO_PATHCONV=1 NODE_PATH="..." node audit/_perf_cpu_attrib.mjs dist-perf /goals

# 4) 微基准（WebGL 探测成本 / 存储写放大曲线）
NODE_PATH="..." node audit/_perf_micro_bench.mjs
```

探针脚本（audit/ 下，scratch 未入库）：
`_perf_mobile_probe.mjs`（全量性能+回归）· `_perf_cpu_attrib.mjs`（CPU 归因）· `_perf_micro_bench.mjs`（微基准）· `_entry_chunk_analysis.mjs`（产物盘点）· `_find_hot_fn.mjs`（热点函数反查）

---

## 六、诚实声明

1. 本环境为 **SwiftShader 软件渲染**，GPU 相关绝对值（WebGL 建上下文 958ms、3D 帧率）**偏悲观**；真机通常显著更快。横向对比与占比结论不受影响。
2. 存储写放大曲线用的是**合成数据**；真实 schema 字段更多，`hydrate` 已确认很轻（无深拷贝）。
3. TBT 采用 INP 口径（长任务超出 50ms 的部分求和），非 Chrome DevTools 原生 TBT 实现。
4. 探针跑的是 **Web 端**（localStorage 路径）。Tauri 桌面端走 SQLite，根因 3 不适用——这也解释了桌面端实测 119 FPS / 0 长任务而手机端如此之差。
