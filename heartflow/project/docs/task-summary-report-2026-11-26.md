# 心流工坊 · 任务总结与交付报告

> 汇报日期：2026-11-26 ｜ 口径：**以 git 提交与实测数值为准**，凡"已达标"必附实测数据
> 覆盖：代码审查（P0/P1）线 + 移动端性能（①②③）线 ｜ 所有任务均已提交，未 push

---

## 一、任务总览

任务台账共 11 项（去重后），全部完成。分两条主线：

| 主线 | 任务 | 状态 | 交付提交 |
|---|---|---|---|
| **A · 代码审查** | A1 前端存储写入串行化 + debounce | ✅ | `d0e11c56` / `9c9ce1a0` |
| | A2 Rust 全局锁中毒 | ✅ | `f04d8a86` |
| | A3 graph.rs `parse_iso_ms` panic | ✅ | `d0e11c56` |
| | A4 backup 任意路径写 | ✅ | `d0e11c56` |
| | A5 gateway.rs JSON 手工拼接注入 | ✅ | `d0e11c56` |
| | A6 index.rs 事务悬挂 + prepare 内循环 | ✅ | `d0e11c56` |
| | A7 restore 未关连接即替换 DB | ✅ | `d0e11c56` |
| **B · 移动端性能** | B1 手机端跳过 WebGL 档位探测（①） | ✅ | `1fd2f7fb` |
| | B2 Web 端 localStorage 写放大 + 写后读放大（②） | ✅ | `0ca20387` |
| | B3 three.js 从首屏入口 chunk 剥离（③） | ✅ | `1fd2f7fb` |
| | B4 89 路由同口径复测 + 报告勘误 | ✅ | `43e4a4c6`（实验基线 `9ae115a9`） |
| **C · 差距清单** | C6 `manualChunks` 框架运行时分离 | ✅ | `c81dad07`（见 4.1） |
| | C4 共享 CSS 去重（36 处 scoped src → 全局单次） | ✅ | `cddd1543`（见 4.2） |
| | C9 首屏静态骨架 + 精选内联 CSS | ✅ | `7a9c5e3f`（见 4.3） |
| | C8 `PerfGovernor` 接线 + A/B 验证 | ✅ | `46286aba`（见 4.5） |
| | C7 `routePrefetch` 默认开 + 生产 A/B | ✅ | `487a66a1`（见 4.6） |
| | C5 空闲期落盘（方案 C 替代 IDB）+ KV 可关 | ✅ | 本批（见 4.7） |

> 台账说明：原 #8–#11 为勘误前旧副本（与 #12–#15 重复，且 ② 的旧归因已被证伪），本轮已删除去重；状态已与真实提交对齐。

---

## 二、主线 A · 代码审查（安全 + 性能隐患）

针对"Review 我的代码，找出潜在的性能问题和安全隐患"的原始诉求，按 P0/P1 分级修复，共 4 个提交：

| 提交 | 内容 | 文件数 |
|---|---|---|
| `d0e11c56` | P0/P1 批次（A1/A3/A4/A5/A6/A7 六项合并） | 7 文件 +185/−41 |
| `f04d8a86` | 消除 Rust 生产代码全部 panic 路径（A2 全局锁中毒根因） | 4 文件 +32/−15 |
| `9fa4699d` | 第 4 批：密钥清零 + 两处零行为变更性能优化 | 5 文件 +74/−35 |
| `9c9ce1a0` | 补 maxWait 与关闭前落盘，消除两条真实数据丢失路径 | 6 文件 +164/−10 |

**关键决策**：
- **P0-2 全局锁中毒**根因不在单个 `unwrap`，而在 Rust 生产代码里散布的 panic 路径 ⇒ 一次性清零全部 panic 路径，而非逐个打补丁。
- **A1 防抖**落地时即引入 `persist-policy.ts` 单一真源（300ms + maxWait 2s），并配 `main.ts` 三重卸载钩子（`beforeunload`/`pagehide`/`visibilitychange`）+ Tauri `onCloseRequested`。这是后续主线 B ② 能直接复用同一策略的前提。
- **★ evergreen 教训**：纯 debounce 在持续输入下被无限重置 ⇒ 落盘无限推迟 ⇒ 崩溃丢全部输入，比"写太多"更危险；`maxWait` 是为此而生。

---

## 三、主线 B · 移动端性能（① ② ③ + 复测）

### 3.1 实验基线（`9ae115a9`，89 路由同口径真机仿真）

生产构建 + 自带 gzip 静态服务器 + Playwright 真实 Chromium，390×844 / DPR3 / isMobile / Android UA + **CPU 4× 节流** + 4Mbps/RTT100ms，89 路由每条独立新页。

| 指标 | 基线实测 | 对标（抖音） |
|---|---|---|
| TBT p50 | **1249ms** | ≤300ms（差 4×） |
| 稳态 FPS p50 | **14** | 50–60 |
| 最长单条长任务 | **2127ms**（`start=139ms`，首帧前） | — |
| 首屏 gzip | 575,377 B | — |

**核心结论：卡 = 主线程阻塞，不是网络**（热缓存每路由仅传 17.9KB，TBT 仍 1–3.4s）。

**★ 归因勘误**：原报告把 CPU Profiler `D`=363.7ms 归因 `getAdvisors()` 整库 parse 是**误判**——getter 命中缓存不 parse。真因是 `getContext('webgl')` 建上下文（实测 461.1ms，微基准首次 958ms）+ 写放大（900KB 库单次 `setKV`≈113.6ms，23 次写≈885ms）。已在 `43e4a4c6` 修正归因表、根因章节与行动清单。

### 3.2 三项修复

| 项 | 改动 | 验证 |
|---|---|---|
| **① WebGL 探测短路** | `useAdaptiveQuality.detectedTier` 改惰性 getter；`device-tier` 先算不含 GPU 的基础档，low 则短路（GPU 线索只扣分，结论不变）；GPU 探测加记忆化 + `WEBGL_lose_context` 释放 | adaptive **18/18**；API 探针 `getContext` **1→0** |
| **② 写放大治理** | `LocalStorageBackend` 防抖（复用 `persist-policy` 单一真源）+ 同步 `flush()`；`saveSchema` 明文态保留缓存；15 个 getter + `getKV` 返回浅拷贝快照（保 Vue `Object.is` 身份变化，否则界面静默不更新）；跨标签页 `storage` 事件失效；加密态切换立即落盘；`exportAllData` 改 JSON round-trip | storage **103/103**；回归「23 次 `setKV` → 1 次 `setItem`」通过 |
| **③ three.js 剥离** | `world-shell` 桶拆出 `three.ts`；`ensureShellRegistered(kind)` 动态注册；Surface 改 `defineAsyncComponent` | world-shell+canvas **142/142**；入口 chunk 内 three 符号全 0 |

**② 的两个隐藏缺陷（一并修掉）**：
- 缓存持有 Vue reactive Proxy 时，`exportAllData()` 的 `structuredClone(loadSchema())` 抛 `DataCloneError`（已实测 `structuredClone(new Proxy(...))` 必抛）⇒ 改 JSON round-trip（schema 本就 JSON 落盘，语义等价）。
- `clear()` 后防抖窗口内旧 pending 会把已清数据"复活" ⇒ `clear()` 取消挂起写并丢弃 pending。

### 3.3 复测结果（同口径 89 路由）

| 指标 | 基线 | 优化后 | 变化 |
|---|---|---|---|
| 首条长任务 dur | 1666ms | **871ms** | **−48%** |
| `getContext('webgl')` | 461.1ms (n=1) | 0 (n=0) | 完全消除 |
| `localStorage.setItem` | 29 次 | **2 次** | −93% |
| `JSON.parse` | 69 次 | **18 次** | −74% |
| 首屏入口 gzip | 575,377 B | **385,155 B** | **−33%（−190KB）** |
| 首屏 transfer | 688,377 B | 498,064 B | −27.7% |
| 首屏 heap | 10.56 MB | 8.12 MB | −23% |
| 首屏 load | 2952ms | 2576ms | −12.7% |
| 全路由 TBT p50 | 1249ms | 1244ms | **持平（诚实披露）** |

**如何解读"首屏大涨、全路由 p50 持平"**（不是失败）：
1. ①③ 是**一次性启动成本**，只在冷启动（首路由 `/`）发生；89 路由里 88 个是同一 SPA 的 hash 跳转，该成本已付过。
2. ② 的收益依赖**连续写入**；探针每条都是全新页面、空 localStorage，仅触发 2 次写，写放大无从体现。真实收益在"数据积累后点一下卡一下"的交互路径。
3. 配对比较：42 条 TBT 改善 / 47 条恶化，剔除 >2500ms 明显噪声后 TBT 差 p50 仅 +2ms ⇒ 稳态（非首屏）本轮三项不解决，符合"启动优化"定位。
4. 稳态 FPS 14→13（噪声内），仍是抖音对标 4× 差距的主因，不在本轮范围。

---

## 四、差距清单后续实施

### 4.1 第 6 项 `manualChunks` — ✅ 已实施（2026-11-26）

**实测发现修正了原方案**：three（175.82 kB gz）/ pdf（107 kB gz）经 ③ 的动态 `import()` **已自动拆为独立懒加载 chunk**，`index.html` 无 preload；手动指定它们零收益且有破坏懒加载边界的风险。故只对**常驻框架运行时**（vue / @vue / vue-router / pinia）做 `manualChunks` 分离。

| 指标（同源码、仅配置不同的两次构建） | 基线 `dist-vc-base` | 优化 `dist-vc-opt` | 变化 |
|---|---|---|---|
| 入口 chunk gzip | 384.84 kB | **339.15 kB** | −45.69 kB |
| vendor-vue chunk gzip | — | **45.80 kB**（独立） | 新增（入口静态依赖，modulepreload） |
| 首屏 transfer（89 路由探针） | — | 498,880 B | 与优化前 498,064 B 持平（+816B 噪声内） |
| `index.html` 外链 | 仅入口 JS + CSS | + vendor modulepreload | 宪法第 1 条守住，**无远程外链** |
| three / pdf preload | 无 | **无** | 懒加载边界完好 |

**收益定位**：manualChunks **不减首屏总字节**（入口减的 45.7 kB 就是 vendor 独立出去的部分），收益在**长期缓存粒度**——框架版本由 `package-lock.json` 锁定（vue 3.5.44 / router 4.6.4 / pinia 3.0.4），vendor 内容稳定 ⇒ hash 不随业务迭代漂移，业务发布后框架 chunk 仍可命中缓存。已确认 vendor 内无任何业务字符串（getKV / almanac / courtyard 等计数全 0）。

**验证**：`vue-tsc EXIT=0`；89 路由探针 `errorRoutes=0 / errRoutes=0`（运行时零报错、懒加载正常）；入口 — 无静态 three 符号。

### 4.2 第 4 项 共享 CSS 去重 — ✅ 已实施（2026-11-26）

**根因实证**：`knowledge-shared.css`（53.6KB）被 18 个组件用 `<style scoped src>` 各自编译一份带不同 `data-v` 哈希的副本 ⇒ 单文件膨胀到 986KB raw。craft 9 处、guard 4 处、will 2 处同理，共 36 处。

**改法**：视图层 `<script>` 全局 `import` 一次共享 CSS（SPA 单路由同时只挂载一个视图，无跨路由污染）；删掉全部 32 个子组件的 `<style scoped src>`（替换为说明注释）。**先以 will 路由试点**验证数值零变化后才推广。

| 路由 CSS chunk | 基线 raw / gzip | 去重后 raw / gzip | 削减 |
|---|---|---|---|
| KnowledgeTower | 986,842 / 118,616 | **105,000 / 13,695** | **−882KB（−89%）/ gzip −88%** |
| Craft | 395,663 / 48,179 | **45,112 / 7,264** | **−351KB（−89%）/ gzip −85%** |
| GuardRoom | 283,952 / 33,430 | **139,099 / 18,150** | −145KB（−51%）/ gzip −46% |
| Will | 12,935 / 1,430 | **4,407 / 1,066** | −8.5KB（−66%） |

**视觉零变化验证（非肉眼，逐字段数值 diff）**：自建 computed-style 快照探针（`audit/_shared_css_snapshot.mjs` + `_shared_css_diff.mjs`），对四路由 `.kt*/.craft*/.guard*/.will*` 关键元素的 color/bg/font/padding/margin/border/radius/position/display/width/height/opacity 逐字段对比。首轮 5 处 diff 全是入场动画中间态（opacity 0→1、width/height 随 transform 抖动）；延长等待到 4.5s 后**仅剩 1 处** `guard` 根元素内容高度 14931→14919（0.08%，动态内容数量差异），**所有样式属性字段全零差异**。四路由 `errs=0`。

**前提核验**：4 个 shared.css 类名前缀高度唯一，零 `:deep` 穿透语法；裸单类选择器虽有跨组交集（`.orn-line`/`.stat-label` 等），但 SPA 单路由隔离使其不实践污染（will 路由早已全局 import 且长期无事故，即实证）。

### 4.3 第 9 项 首屏静态骨架 + 精选内联 CSS — ✅ 已实施（2026-11-26）

**勘察先行的两个关键发现**（详见 `perf-firstpaint-feasibility-2026-11-26.md`）：
① 历史探针 FCP/LCP 恒 0 是 `load+700ms` 采样过早的假象，实测首屏 FCP≈4.2s；
② 全量内联 design-tokens 的 `:root`（21KB）会因 `--ac-trad-noise` 的 data-URI
`feTurbulence` 让 headless Chrome 卡死 >5min ⇒ 只内联 ~0.6KB 骨架 CSS。

**实施**：`index.html` 的 `#app` 放静态 `✦` + 「正在进入…」（不写品牌名，守超级自定义），
head 内联精选深底/字体/布局样式；Vue `app.mount()` 整体替换。零外链、零 data-URI。
探针改为等 paint entry 出现再采样（8s 兜底）。

| 指标（89 路由 p50） | 基线 | 优化后 | 变化 |
|---|---:|---:|---:|
| **FCP** | 1,952 ms | **312 ms** | **−84%** |
| **LCP** | 2,768 ms | **2,204 ms** | **−20%** |
| transfer | 19,228 B | 19,229 B | +1 B（零成本） |
| load / 可交互 | 1,994 ms | 1,725 ms | 噪声内（三次交替采样 load 双向波动） |

首屏 `/` 三次交替采样：FCP 4572/4048/4152 → **668/792/664ms（均值 −83%）**。
14 条 LCP 恶化路由中 13 条 FCP 反而改善 1.0–1.5s 且 load 同步变慢（同轮噪声）。
**诚实边界**：骨架解决「白屏等待感」，不改变 JS 执行/可交互时间；LCP 收益小于 FCP
是因骨架元素被后续更大的真实内容按规范刷新。`vue-tsc EXIT=0`、89 路由 `errs=0`。

### 4.4 剩余未实施项

| 序 | 项 | 预期收益 | 风险 |
|---|---|---|---|
| 5 | ~~Web 端存储引入 IndexedDB~~ → **方案 C 空闲期落盘** | 落盘挪出交互帧 | **低**（不改格式/API/关闭兜底） |

第 5、7、8 项均已于 2026-11-26 完成并验证（见 4.5 / 4.6 / 4.7）。差距清单 4/5/6/7/8/9 全部收口。

### 4.6 第 7 项 `routePrefetch` 默认开 + 生产 A/B — ✅ 已实施（2026-11-26）

**旧结论证伪**：原「预取无效」基于 dev 模式。`App.vue:1233` 调用点与 12 个 loader 路径自初始提交即在，
生产构建下只需改默认值（两处 `false → true`），KV `perf:route-prefetch=false` 可关（超级自定义）。

| 生产 A/B（4×CPU / 4G / 三轮交替 × 每态 3 次，合并 n=9） | KV=`false` | KV=`true` / 默认 |
|---|---:|---:|
| 首进房间耗时中位数 | 1717 ms | **1092 ms（−36%）** |
| Timeline chunk 下载时点 | 导航时 ~14.3 s | **空闲期 5.9~7.6 s** |
| 首屏 FCP / TBT | 652~684 / 1248~1826 ms | 636~708 / 1215~1386 ms（无恶化） |
| 预取成功分片 / 运行时错误 | 0 / 0 | 6~10 / 0 |

**验证**：默认态（不写 KV）三轮均观测到 6~9 个分片被预取 ⇒ 默认开生效；首屏 TBT 单轮偏值经交替顺序
复验证明为负载噪声。`vue-tsc EXIT=0`；原始数据 `audit/_route_prefetch_ab{,2,3}.json`。
**边界**：不省字节，只挪下载时点；12s 窗口完成 6~10/11 个分片（高频优先）。

### 4.7 第 5 项「空闲期落盘」— ✅ 已实施（2026-11-26）

**方案变更**：原「Web 端引入 IndexedDB」经同口径实测否决——900KB 库 setItem 30.1ms vs IDB put 同步段
7.5ms，每次仅省 ~22ms，却要推翻关闭前同步落盘 / 跨标签 `storage` 事件 / 启动期同步 `peekRaw()`
三个安全契约；「按域分片」实测 42ms 反而更慢。详见 `storage-idb-scope-2026-11-26.md`。
用户拍板改做**方案 C + 默认开可关 KV**。

**实现**：`LocalStorageBackend._schedulePersist()` 防抖到期后，开态改走
`requestIdleCallback(_flushNow, { timeout: 剩余 maxWait })`；关态或 maxWait 耗尽仍同步落盘。
开关 `perf:idle-flush` 默认 `true`，读模块级热缓存 `_schemaCache`（零 I/O、无循环依赖），
设 `false` 立即回归原行为；`_idleHandle` 与 `_saveTimer` 互斥，`clear/flush/load` 统一取消。

| 真机 A/B（390×844 / DPR3 / CPU 4×，834KB 库） | KV=`false` | KV=`true` / 源码默认 |
|---|---:|---:|
| 落盘发生在 idle 回调内 | **0/1（交互帧内）** | **1/1** |
| setItem 中位耗时 | 15.4 ms | 18.8 ms（默认态 62.6ms 为冷缓存噪声） |
| 运行时错误 | 0 | 0 |

**验证**：新增 `idle-flush.test.ts` **5/5**；存储层全量 HEAD 基线 14 失败/165 通过 vs 本轮
14 失败/170 通过 ⇒ 零回归；`vue-tsc EXIT=0`。原始数据 `audit/_idle_flush_ab{,_big}.json`。
**边界**：收益是把阻塞挪出交互帧，不是写更快；不省字节，不改格式/关闭兜底/跨标签/加密态/桌面端；
localStorage 5MB 容量问题另立 5b 项。

### 4.5 第 8 项 `PerfGovernor` 接线 — ✅ 已实施（2026-11-26）

**勘察勘误**：原报告「`dprCap` 无消费方」是误判——`git blame` 证明 HomeSpace/VisualizationStudio
的静态 DPR 上限自初始提交 `4dc2157d` 就存在。真死代码只有 `PerfGovernor`。
**接线点选择**：`useHomeRoomScene3D` 是事件驱动渲染（无 rAF），接调控器无 sample 时机；
唯一具备持续 rAF 循环且同时有 DPR + 阴影双档可降的是 `useHomeReplicaProceduralScene`（HomeReplicaView）。

**实现**：KV `perf:adaptive-governor`（默认 `true`、用户可关）门控；健康帧率下调控器恒返回
`null`（强机零行为变化）；持续低帧时按 `[1, 0.8, 0.65]` 逐级降 DPR、`[512, 256]` 降阴影图。
DPR 变化同步 `setPixelRatio` + `resize()`；阴影变化 dispose 旧 map 并置 `needsUpdate`。

| A/B 实测（生产构建 / 4×CPU / DPR3 / 各 24 次采样 × 500ms） | KV=`false` | KV=`true`（默认） |
|---|---:|---:|
| `.hr-canvas.width` | 728 恒定 | **728 → 582 → 473**（倍率精确匹配 0.8/0.65） |
| FPS 中位数 | 8 | **15** |
| 运行时错误 | 0 | 0 |

**验证**：`vue-tsc EXIT=0`；`perf-governor` + `useHomeReplicaProceduralScene` 单测 **9/9 通过**；
A/B 原始 JSON `audit/_perf_governor_ab.json`。**边界**：关闭开关时尺寸恒定、零行为变化；
SwiftShader 绝对值偏悲观；本项只改善 3D 弱机路由，不改善全路由稳态 FPS/TBT。

---

## 五、验证与已知限制

**统一验证**：`vue-tsc --noEmit` EXIT=0；所有改动精确 `git add`、分提交，**未 push**。

**已知限制**：
1. `backup-recovery.test.ts` 仍有 1 个**既有基线失败**（`payload.v` 期望 1 实为 2，`vault-cipher` PBKDF2_VERSION_CURRENT=2，非本轮改动）。
2. `constitution-compliance.test.ts` 有 1 条**既有基线失败**：`VisualChartPanel.vue:102` 的 dev-only `fetch('/data/sample.json')`（`3e355bd8` 引入）未纳入 `SANCTIONED_NETWORK_FILES`；本轮未触碰该文件（且工作区有并发线程正在改动），按「非己勿动」不修，留归该线程处理。
3. 本环境 SwiftShader 软件渲染，GPU 项（WebGL 建上下文、3D 帧率）绝对值偏悲观；横向对比与占比结论不受影响。
4. 稳态 FPS 与 TBT 未系统改善（第 7/8/5 项分别解决首进房间、3D 弱机路由、落盘时机）；
   localStorage 5MB 容量上限仍在，库接近上限时另立 5b 项做 IDB 溢出。

**产物**：实验基线 `audit/_perf_mobile_result.json`、复测 `audit/_perf_mobile_result_opt2.json`；详细方法论见 `perf-mobile-report-2026-11-25.md`。
