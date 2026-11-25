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

## 四、剩余待办（差距清单 4–9，未实施）

以下为实验报告"差距清单"里**本轮未授权实施**的项，按风险/收益排序，供下一步决策：

| 序 | 项 | 预期收益 | 风险 |
|---|---|---|---|
| 4 | 共享 CSS 去重（`<style scoped src>` 拆全局一次 + 差异化） | 单路由 CSS 963KB → 约 60KB | 中（需逐组件核对作用域） |
| 6 | `build.rollupOptions.manualChunks`（vue/three/pdf 分离） | 长期缓存命中提升 | **低**（纯配置） |
| 9 | 首屏骨架 + 关键 CSS 内联 | LCP −0.3~0.6s | 中 |
| 8 | 接线 `PerfGovernor` / `dprCap` | 3D 路由弱机保帧率 | 中（当前是死代码） |
| 7 | 接线 `routePrefetch`（默认开） | 首进房间分片下载前置 | 中高（**须先在生产构建重做 A/B**，旧结论基于 dev 模式） |
| 5 | Web 端存储引入 IndexedDB | 交互卡顿 −100~200ms/次 | **高**（异步化改造，波及全存储层） |

**建议顺序**：先 6（低风险纯配置）→ 4（收益最大）→ 9 → 8 → 7（先 A/B）→ 5（架构级，单独立项）。

---

## 五、验证与已知限制

**统一验证**：`vue-tsc --noEmit` EXIT=0；所有改动精确 `git add`、分提交，**未 push**。

**已知限制**：
1. `backup-recovery.test.ts` 仍有 1 个**既有基线失败**（`payload.v` 期望 1 实为 2，`vault-cipher` PBKDF2_VERSION_CURRENT=2，非本轮改动）。
2. 本环境 SwiftShader 软件渲染，GPU 项（WebGL 建上下文、3D 帧率）绝对值偏悲观；横向对比与占比结论不受影响。
3. 稳态 FPS 与 TBT 差距未触及，需后续按第四节顺序推进。

**产物**：实验基线 `audit/_perf_mobile_result.json`、复测 `audit/_perf_mobile_result_opt2.json`；详细方法论见 `perf-mobile-report-2026-11-25.md`。
