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
| **`D`** | **363.7ms** | **6.4%** | 脚本/依赖初始化片段；**非** `getAdvisors()`（见下方勘误） |

> **勘误（2026-11-25 复测）**：初版把 `D`=363.7ms 归因为 `getAdvisors()` 的整库 parse，
> 实为误判。`getAdvisors()` 只是普通 getter；真正的同步阻塞是 ① `getContext('webgl')`
> 首次建上下文（API 探针实测 **461.1ms**，与 `M9` 同一来源），② 存储写放大：900KB 库
> 下单次 `setKV` 的整库 `stringify`+`setItem`+写后重读 `parse` ≈ **113.6ms**。
> `D` 应按「启动期脚本编译 + 存储初始化」理解，不能当作某个 getter 的开销。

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

### 根因 2 · Web 端单键全量存储的写后读放大（勘误后）

初版此处归因为「`getAdvisors()` 模块级初始化触发整库 parse」，**该归因不成立**：
`getAdvisors()` 经 `loadSchema()` 命中 `_schemaCache` 时并不 parse，模块级调用只付一次
冷启动 parse，实测仅 10–30ms 量级，不足以解释 363.7ms。

真正的放大来自写路径（与根因 3 同源）：
```ts
// engine/storage/core.ts（优化前）
saveSchema(schema) {
  getBackend().save(schema)      // → setItem(STORAGE_KEY, JSON.stringify(整库))
  _schemaCache = null            // 明文态清缓存 ⇒ 下次读必须再整库 parse
}
```
900KB 库实测：单次 `setKV` ≈ **113.6ms**（`getItem` 0.0 + `parse` 4.6 + `stringify` 28.0
+ `setItem` 51.0 + 写后重读 `getItem` 1.0 + **`parse` 30.0**）。首屏连续 23 次写即
23×stringify(351.5ms) + 23×setItem(534.2ms) ≈ **885ms**，叠加写后重读 parse ≈690ms。
这才是「点一下卡一下」的量化来源。修复见本报告「优化后复测」章节的 ②。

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

### 根因 6 · 自适应降级能力（2026-11-26 更新：含勘误）

| 能力 | 状态 |
|---|---|
| `PerfGovernor`（降 DPR/阴影） | ✅ **已接线**：`useHomeReplicaProceduralScene` 的 rAF 循环；KV `perf:adaptive-governor` 默认开可关；A/B 实测 canvas backing store **728→582→473**、FPS **8→15**（详见总报告 4.5） |
| `useAdaptiveQuality.dprCap` | ⚠️ **原报告误判**：`git blame` 证明 HomeSpace/VisualizationStudio 的静态 DPR 上限自初始提交 `4dc2157d` 就存在，从未「无消费方」；本次未改 |
| `routePrefetch`（空闲预取 12 个高频房间） | ✅ **已默认开启**（2026-11-26 生产 A/B 推翻旧 dev 结论）：首进房间 med **1717→1092ms（−36%）**；分片下载从导航时 14.3s 前置到空闲期 5.9~7.6s；首屏 FCP/TBT 无恶化。KV `perf:route-prefetch=false` 可关 |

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
| **2** | **存储写放大治理**：Web 端 `LocalStorageBackend` 加防抖（300ms+maxWait 2s）、`saveSchema` 保留明文缓存消除写后重读 parse、getter 返回浅拷贝快照保 Vue 身份变化 | 根因 2/3（勘误后），实测单次 `setKV` 113.6ms；**已实施** | 连续 23 写：`setItem` **23→1**、写后重读 parse **23→0** |
| **3** | **three.js 从入口 chunk 剥离**（`App.vue` 里 CanvasRoom/SurfaceStage 改 `defineAsyncComponent`；`world-shell` 桶文件拆开 three 的 re-export） | 根因 4 | 首屏 gzip **−约 200–300KB**，并让 `three` 只在 3D 路由下载 |
| **4** | **共享 CSS 去重**（`<style scoped src>` → 拆成「全局一次 + 组件只留差异化部分」，或用 CSS 变量/组合类替代重复规则） | 根因 5 | 单路由 CSS **963KB → 约 60KB** |
| **5** | ~~Web 端存储引入 IndexedDB~~ ✅ **已按方案 C 收口**（2026-11-26，见确认书 / 总报告 4.7） | 根因 3 | 落盘挪出交互帧；IDB 实测仅省 ~22ms，性价比过低 |
| **6** | **补 `build.rollupOptions.manualChunks`**（vendor:vue / vendor:three / vendor:pdf 分离） | 根因 4 | 长期缓存命中提升，避免整包失效 |
| **7** | ~~接线 `routePrefetch`（默认开）+ 先在生产构建重做 A/B~~ ✅ **已实施**（2026-11-26，见报告第九节 / 总报告 4.6） | 根因 6 | 首进房间 med **1717→1092ms（−36%，n=9 合并）** |
| **8** | ~~接线 `PerfGovernor` / `dprCap`~~ ✅ **已实施**（2026-11-26，见总报告 4.5；其中 `dprCap` 部分为原报告误判） | 根因 6 | 弱机 3D 路由：canvas backing store **728→582→473**、FPS **8→15**（KV 关闭时恒定 728） |
| **9** | **首屏骨架 + 关键 CSS 内联**（entry CSS 275KB → 只内联首屏所需） | 根因 4 | LCP **−0.3~0.6s** |
| **10** | ~~把 `getAdvisors` 类模块级存储读取统一改为惰性~~ **已撤销**：该归因经复测证伪（getter 命中缓存不 parse），无需改动 | 勘误 | 零行为变化 |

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

---

## 七、优化后复测（2026-11-25 · ①②③ 已实施）

用户批准按「差距清单」实施 ①②③，均已完成。复测用**与首轮完全相同**的口径：
生产构建 + 移动端仿真（390×844 / DPR3 / isMobile / Android UA / CPU 4× 节流 /
4Mbps↓1Mbps↑ / RTT 100ms / gzip 静态服务），全量 89 路由逐一加载。

### 7.1 实施项

| 项 | 改动 | 验证 |
|---|---|---|
| **① 跳过手机端 WebGL 探测** | `useAdaptiveQuality` 的 `detectedTier` 改惰性；`device-tier` 在「基础档已为 low」时短路跳过 WebGL，并对 GPU 探测加记忆化 + `WEBGL_lose_context` 释放 | adaptive 测试 **18/18**；API 探针 `getContext` 调用 **1→0** |
| **② 存储写放大治理** | `LocalStorageBackend` 加防抖（300ms + maxWait 2s，单一真源 `persist-policy.ts`）；`saveSchema` 明文态保留缓存；15 个 getter + `getKV` 返回浅拷贝快照；跨标签页 `storage` 事件失效缓存；加密态切换立即 flush；`exportAllData` 改 JSON round-trip 防 Proxy `DataCloneError` | storage 测试 **103/103**；单元测试「23 次 setKV → 1 次 setItem」通过 |
| **③ three.js 从入口剥离** | `world-shell` 桶文件拆出 `three.ts`；`Hall3DSurface`/`SurfaceStage` 改 `defineAsyncComponent` + 动态 `import()` | world-shell+canvas **142/142**；入口 chunk 内 three 符号全 0 |

### 7.2 API 级归因对比（单路由冷启动，CPU 4×）

| API | 基线（dist-perf） | 优化后（dist-opt2） | 变化 |
|---|---|---|---|
| `getContext('webgl')` | **461.1ms**（n=1） | **0**（n=0） | 完全消除（①） |
| `gl.getParameter` / `getExtension` | 0.9 / 0.4ms | 0 / 0 | 消除 |
| `JSON.parse` | 69 次 / 10.3ms | **18 次 / 1.7ms** | −74%（②写后重读） |
| `localStorage.setItem` | 29 次 / 6.4ms | **2 次 / 0.8ms** | −93%（②防抖） |
| `JSON.stringify` | 29 次 / 3.5ms | **2 次 / 0.5ms** | −93%（②防抖） |
| 首条长任务 | `start=145 dur=1666ms` | `start=109 dur=871ms` | **−795ms（−48%）** |

首条长任务从 1.67s 降到 0.87s，是 ①（WebGL）+ ②（写放大）+ ③（脚本编译量下降）
叠加的直接结果——这是「首帧前冻住」体感改善的最强证据。

### 7.3 全量 89 路由统计（p50，同口径）

| 指标 | 基线 | 优化后 | 变化 |
|---|---|---|---|
| 首屏入口 gzip | 575,377 B | **385,155 B** | **−190,222 B（−33%）** |
| 首屏 transfer | 688,377 B | **498,064 B** | **−190,313 B（−27.7%）** |
| 首屏 heap | 10,562,597 B | **8,124,749 B** | **−2,437,848 B（−23%）** |
| 首屏 load | 2,952ms | **2,576ms** | −376ms（−12.7%） |
| 全路由 load p50 | 1,568ms | 1,586ms | +18ms（噪声内） |
| 全路由 TBT p50 | 1,249ms | 1,244ms | −5ms（噪声内） |
| 全路由长任务 max p50 | 1,062ms | 1,071ms | +9ms（噪声内） |
| 全路由 FPS p50 | 14 | 13 | −1（噪声内） |

### 7.4 如何解读「首屏大涨、全路由 p50 持平」

这是**预期且诚实**的结果，不是失败：

1. **①③ 是一次性启动成本**，只在冷启动（首路由 `/`）发生。89 路由里 88 个是同一 SPA
   内的 hash 跳转，`getContext` 与入口 chunk 下载都已付过，故 p50 被其余 88 个路由稀释。
2. **② 的收益依赖"有连续写入"**。89 路由探针每条都是全新页面、空 localStorage，
   触发的写入仅 2 次，写放大（原本 23+ 次）无从体现；其收益在真实用户「数据积累后
   点一下卡一下」的交互路径上，而非冷启动空库。
3. **配对比较**：89 路由中 42 条 TBT 改善、47 条恶化，剔除 >2500ms 明显噪声后
   TBT 差 p50 仅 +2ms、均值 −12.8ms ⇒ 稳态（非首屏）本轮三项不解决，符合"启动优化"定位。
4. 首屏示例路由 `/timeline`：TBT 1285→1043ms、长任务 max 1114→921ms、load 1674→1455ms，
   降幅清晰；但 `/time-corridor` 出现 TBT 3205ms 的离群值（3D 路由 + SwiftShader 帧率抖动），
   说明**软件渲染的 3D 稳态成本仍是下一阶段主要矛盾**，非本轮三项范围。

### 7.5 结论

- **首帧前冻住 1.67s → 0.87s**：①②③ 对"用户开 App 第一次卡"这个问题是有效的，
  归因与修复闭环。
- **首屏传输 −190KB / 堆 −2.4MB**：③ 的收益是确定性的、与路由无关。
- **写放大**：单元测试证明 23 次写从 23 次整库落盘压到 1 次；此项收益要在真实数据
  积累后的交互中体现，冷启动空库探针看不到。
- **稳态 FPS 14→13**：本轮（①②③）未触及。后续「共享 CSS 去重」「第 9 项首屏骨架」
  「PerfGovernor 接线」已于 2026-11-26 陆续完成（见总报告 4.1~4.5），
  3D 路由弱机 A/B 实测 FPS 8→15；全路由稳态 FPS 仍未系统改善。

### 7.6 复测命令

```bash
# 构建
NODE_OPTIONS="--max-old-space-size=8192" npx vite build --outDir dist-opt2
# 全量 89 路由
NODE_PATH="C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules" \
  node audit/_perf_mobile_probe.mjs dist-opt2 audit/_perf_mobile_result_opt2.json
# API 级归因
NODE_PATH="..." node audit/_perf_diag_api.mjs dist-opt2
# 存储测试
NODE_OPTIONS="--max-old-space-size=8192" npx vitest run src/engine/storage.test.ts \
  src/engine/storage/__tests__ --no-file-parallelism
```
原始结果：`audit/_perf_mobile_result.json`（基线）· `audit/_perf_mobile_result_opt2.json`（优化后）。

---

## 八、后续更新（2026-11-26）：第 8 项接线 A/B 实测

- 接线点：`useHomeReplicaProceduralScene.ts` 的持续 rAF 循环（唯一有 DPR + 阴影双档可降的 3D 场景）。
- 开关：`perf:adaptive-governor`（KV，默认 `true`，用户可设 `false` 关闭）；健康帧率下调控器恒返回 `null`，强机零行为变化。
- 同口径 4×CPU + DPR3 生产构建 A/B（开关各 24 次采样 × 500ms）：

| KV 开关 | `.hr-canvas.width` | FPS 中位数 | 错误 |
|---|---|---|---:|
| `false` | 728 恒定（零降级） | 8 | 0 |
| `true`（默认） | **728 → 582 → 473**（DPR 1→0.8→0.65，精确匹配倍率） | **15** | 0 |

- 验证：`vue-tsc EXIT=0`；`perf-governor.test.ts` + `useHomeReplicaProceduralScene.test.ts` **9/9 通过**。
- 诚实边界：SwiftShader 软件渲染下绝对值偏悲观；本项只改善 3D 弱机路由，全路由稳态 FPS 与 TBT 未系统改善。
- 原始 A/B 数据：`audit/_perf_governor_ab.json`（探针 `audit/_perf_governor_ab.mjs` 留盘不入库）。

---

## 九、routePrefetch 生产构建 A/B（2026-11-26）

- **旧结论证伪**：原「预取无效」来自 dev 模式；生产构建 + 4G 下分片下载是首进房间的大头。
- 口径：生产构建 / 390×844 / DPR3 / CPU 4× / 4G(4Mbps, RTT100ms) / gzip；
  三轮交替顺序 × 每态 3 次独立新页，KV 三态（关/开/源码默认）共 27 次导航。

| 指标（合并 n=9/态） | KV=`false` | KV=`true`（及源码默认） |
|---|---:|---:|
| 首进房间耗时中位数 | 1717 ms | **1092 ms（−36%）** |
| Timeline chunk 下载时点 | 导航时 ~14.3 s | **空闲期 5.9~7.6 s** |
| 首屏 FCP 中位数 | 652~684 ms | 636~708 ms（噪声内） |
| 首屏 TBT 中位数（三轮） | 1248 / 1350 / 1826 | 1215 / 1344 / 1386（同轮均不高于关） |
| 预取成功分片 / 运行时错误 | 0 / 0 | 6~10 / 0 |

- **诚实边界**：预取不省字节（Timeline chunk 仍 51.9KB gzip），只是把下载从导航时挪到空闲期；
  12s 窗口内完成 6~10/11 个分片（高频优先，Timeline 三轮均在前两位被预取）；
  首屏 TBT 在单轮默认态出现 1676/1697ms 偏值，交替顺序复验证明为负载噪声
  （默认态先跑时 TBT 1697 < 同轮关 1826）。
- 验证：默认态（不写 KV）三轮均观测到 6~9 个分片被预取 ⇒ 默认开生效；`vue-tsc EXIT=0`。
- 原始数据 `audit/_route_prefetch_ab{,2,3}.json`，探针留盘不入库。

---

## 十、第 5 项收口（2026-11-26）：方案 C 空闲期落盘

- 原「引入 IndexedDB」经同口径实测否决（只省 ~22ms，须推翻三个安全契约），
  改做空闲期落盘：保留 localStorage 单键 + 同步 flush，仅把防抖到期的落盘
  从交互帧挪到 `requestIdleCallback`（带 maxWait timeout 兜底）。
- KV `perf:idle-flush` 默认开、可关（宪法第 2 条）。
- A/B（CPU 4×，834KB 库）：关态 setItem **不在** idle 回调（0/1），开态与源码默认态 **均在** idle 回调（1/1）；
  setItem 耗时两态可比（15.4 / 18.8ms）⇒ 收益是「挪出交互帧」而非「写更快」。
- 验证：新增 5 条定向单测全过；存储层全量 HEAD 基线 14 失败/165 通过 vs 本轮 14/170 ⇒ 零回归；`vue-tsc EXIT=0`。
- 边界：不省字节、不改格式/关闭兜底/跨标签/加密态/桌面端；库容量接近 5MB 时另立 5b 项。
- 原始 `audit/_idle_flush_ab.json` / `audit/_idle_flush_big.json`，确认书 `storage-idb-scope-2026-11-26.md`。
