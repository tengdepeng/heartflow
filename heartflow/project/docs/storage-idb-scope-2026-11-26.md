# 第 5 项「Web 端引入 IndexedDB」范围边界确认书

日期：2026-11-26 ｜ 状态：**方案 C 已实施并提交（2026-11-26）；原 IDB 方案否决**
口径：真实 Chromium / CPU 4× 节流（与移动端性能报告同口径）/ 900KB 模拟库

---

## 一、结论先行

1. **不建议按原计划引入 IndexedDB 作为 Web 主存储**。实测每次落盘只省约 **22ms** 同步时间
   （900KB 库：localStorage setItem **30.1ms** → IDB put 同步段 **7.5ms**），
   却要同时推翻三个已有安全契约（关闭前落盘 / 跨标签同步 / 启动期加密态判断）。
   原报告「交互卡顿 −100~200ms/次」的估计与本机同口径实测差一个数量级。
2. **「按域分片写」方案实测证伪**：单域 156KB 的 setItem **42ms**，反而比全量 900KB 的
   30.1ms 更慢（不同键触发额外分配）。不推荐。
3. **推荐改做「空闲期落盘」**（方案 C）：保留 localStorage 单键契约与同步 flush，
   只把 300ms 防抖到期后的 flush 从 `setTimeout` 改到 `requestIdleCallback`（带 maxWait 兜底），
   把 30ms 阻塞从用户交互帧挪到浏览器空闲期。风险低、收益直击「点一下卡一下」体感。
4. 若引入 IndexedDB 的真实目标是**突破 localStorage 5MB 配额**（4MB 库已出现交替写失败），
   那是「容量」问题而非「性能」问题，应单独立项并保留明文可查契约，不在第 5 项范围。

---

## 二、架构与硬约束（已逐条核实源码）

### 2.1 后端适配器形状

```
StorageBackend = { load(): 同步, save(): 同步更新缓存 + 内部防抖落盘,
                   flush?(): Promise, peekRaw?(): 同步, init?(): Promise }
```

- Web：`LocalStorageBackend`（单键 `heartflow:storage`，全量 JSON）
- 桌面：`PlaintextFileStorageBackend`（Tauri 明文 JSON 文件，符合蓝图第一层）
- 加密态：可选 `SQLiteEnvelopeStorageBackend`（仅 Tauri，显式开关）
- 消费面：**2611 处 getKV/setKV 引用、440 个文件 import 存储** ⇒ 全量异步化 API 不可行。

### 2.2 三个硬约束（IndexedDB 异步化必须解决）

| # | 约束 | 现状 | IDB 化后的问题 |
|---|---|---|---|
| 1 | **关闭前一定落盘** | `flush()` 刻意同步；`main.ts:56` 注释明确「beforeunload/pagehide 是 fire-and-forget，异步续体来不及执行」 | 页面卸载时 IDB 事务不保证完成 ⇒ 数据丢失窗口回归（evergreen 教训） |
| 2 | **跨标签页同步** | 靠浏览器 `storage` 事件失效缓存（`core.ts:1024`） | IDB 写入不触发 `storage` 事件 ⇒ 需另起 BroadcastChannel，且两标签并发语义要重定义 |
| 3 | **启动期加密态判断** | `peekRaw()` 同步读原始信封（`core.ts:1143` 等 4 处） | IDB 无法同步读 ⇒ 启动链 `initStorage()` / `unlockWithPassphrase()` 全部要改造，加密解锁竞态风险高 |

### 2.3 已完成的写放大治理（②项，勿重复）

- `LocalStorageBackend` 防抖 300ms + maxWait 2s（`persist-policy.ts` 单一真源）
- `_schemaCache` 保留消除写后读放大；15 个 getter + `getKV` 返回浅拷贝快照保 Vue 身份变化
- 实测「23 次 setKV → 1 次 setItem」；本次基准环境下单次落盘构成见下节

---

## 三、实测数据（CPU 4×，900KB 库）

| 操作 | 中位耗时 | 说明 |
|---|---:|---|
| `JSON.stringify(900KB schema)` | **11.1 ms** | IDB 存字符串同样要付 |
| `localStorage.setItem(900KB)` | **30.1 ms** | 单键全量，同步阻塞 |
| `localStorage.setItem(156KB 单域)` | **42.0 ms** | 分片更慢 ⇒ 方案 B 证伪 |
| `IDB put(900KB)` 同步调用段 | **7.5 ms** | 相对 setItem 省 ~22ms |
| `IDB put(900KB)` 事务完成 | **8.1 ms** | 异步完成，不阻塞交互帧 |

大库参考（有配额噪声，仅示警）：2MB setItem 66ms / IDB 同步 19ms；4MB 交替写出现配额失败，
IDB 同步 30ms 但事务完成 327ms。**localStorage 5MB 配额是真实上限，但不是本次「卡顿」主因。**

> 诚实边界：本机实测绝对值与移动端报告原数据（stringify 28ms / setItem 51ms / setKV 113.6ms）
> 有 2~3 倍差异（机器/JIT/负载不同），但**相对结论**（IDB 只省同步段的一半、分片不省）成立。

---

## 四、可选方案对比

| 方案 | 做法 | 收益 | 风险 | 推荐 |
|---|---|---|---|---|
| **A · IDB 完整替换** | LocalStorageBackend → IndexedDBBackend，解决三个硬约束 | 每次 ~22ms | **高**：关闭丢数据 / 跨标签重写 / 加密启动竞态；440 文件消费面 | ❌ 性价比过低 |
| **A′ · IDB + localStorage 兜底双写** | 平时写 IDB，关闭前同步补写 localStorage，BroadcastChannel 同步 | 每次 ~22ms | 中高：双份一致性、加密态仍需同步小键 | ❌ 复杂度换 22ms |
| **B · 按域分片 localStorage** | 单键拆多键，只写变化域 | 实测**负收益** | 中高：破坏单键/备份/迁移契约 | ❌ 已证伪 |
| **C · 空闲期落盘** | 保留单键 + 同步 flush，仅把防抖到期 flush 改 `requestIdleCallback` + maxWait 兜底 | 把 30ms 阻塞挪出交互帧 | **低**：不改格式/API/关闭兜底 | ✅ **推荐** |
| **D · 大对象溢出到 IDB** | 只把 notes 图片/超长文本放 IDB，主库仍 localStorage | 大库容量 | 中：双存储 + 引用完整性 | ⏸ 容量问题另立项 |

---

## 五、方案 C 的具体边界（✅ 已确认并实施）

**改**：`LocalStorageBackend._schedulePersist()` 的到期回调 —— 由裸 `setTimeout(() => _flushNow())`
改为 `scheduleIdle(() => _flushNow(), { timeout: 剩余 maxWait })`；`flush()` 保持不变（同步强制落盘）。

**不改**（边界红线）：
- 单键 `heartflow:storage` 格式、schema 结构、`StorageBackend` 接口
- `flush()` 同步语义与 `main.ts` 三重卸载钩子 + Tauri `onCloseRequested`
- `storage` 事件跨标签同步、`peekRaw()` 加密态判断
- 桌面端后端、加密后端、任何领域 getter/setter API

**验收**：
- API 探针：长任务里「存储落盘」段从交互帧消失（对比 `_perf_diag_api.mjs` 的 setItem 时间戳）
- 单测：storage 103/103 不回归；持续输入下 maxWait 仍强制落盘（防丢失）
- 89 路由 TBT/FPS 对比（诚实披露：可能持平，收益在交互态而非冷启动）

---

## 六、拍板结果与实施记录（2026-11-26）

**用户拍板**：接受方案 C 替代 IndexedDB；**默认开 + 可关 KV**（宪法第 2 条超级自定义）。
第 5b 项（IDB 溢出解决容量）本次未立，留待库接近 5MB 时单独立项。

### 实施（`core.ts` · `LocalStorageBackend`）
- `_schedulePersist()` 到期回调：关态或 maxWait 耗尽 → 原同步 `_flushNow()`（零行为变化）；
  开态 → `requestIdleCallback(_flushNow, { timeout: 剩余 maxWait })`，忙时浏览器强制兜底。
- 开关 `perf:idle-flush`：默认 `true`，直接读模块级热缓存 `_schemaCache`（零 I/O、无循环依赖），
  `setKV` 写回缓存后下一次 save 立即生效；设 `false` 回归交互帧内同步落盘。
- 与 `_saveTimer` 互斥的 `_idleHandle`：`clear()`/`flush()`/`load()` 统一取消，
  防 clear 后旧快照复活与重复写；maxWait 锚点不因 idle 期间的新 save 后移。

### 真机 A/B（390×844 / DPR3 / CPU 4×，5 次连续 setKV 合并为 1 次落盘）

| 态 | KV 读值 | 落盘在 idle 回调内 | 834KB 库 setItem 中位 | 错误 |
|---|---|---|---:|---:|
| 关 | `false` | **0/1（交互帧内）** | 15.4 ms | 0 |
| 开 | `true` | **1/1** | 18.8 ms | 0 |
| 源码默认 | 未写入 | **1/1** | 62.6 ms（冷缓存噪声） | 0 |

小库（~7KB）同样三态：关 `inIdle=0` / 开与默认 `inIdle=1`。
**读法**：setItem 耗时在开关两态可比，收益不在「更快写」，而在**把这段阻塞挪出交互帧**。

### 验证
- 新增 `src/engine/storage/__tests__/idle-flush.test.ts` **5/5**：默认走 idle、KV=false 回归同步、
  clear/flush 取消 idle、maxWait timeout ≤2s。
- 存储层全量对比：HEAD 基线 **14 失败/165 通过**，本改动 **14 失败/170 通过**（多的 5 条即新测试）⇒ 零回归。
  （14 条既有失败为 room-manager mock / 跨模块持久化等基线问题，非本轮引入。）
- `vue-tsc EXIT=0`。原始数据 `audit/_idle_flush_ab.json`、`audit/_idle_flush_big.json`，探针留盘不入库。
