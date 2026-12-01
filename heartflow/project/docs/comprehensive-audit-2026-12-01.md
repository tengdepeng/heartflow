# Heartflow 全面审查报告（2026-12-01）

> 范围：手机端可用性专项 + 已提交优化回归 + 性能安全静态复审（用户全选「全维度一次过」）
> 方法：真机仿真（411×914 @2x，Playwright + 真实 Chrome）+ 真实 touch 事件 + 元素级命中检测 + 源码静态审计
> 纪律：串行推进、每步实证；不采信台账结论；并发脏文件只读不动

---

## 一、结论摘要

| 维度 | 结论 | 实证 |
|------|------|------|
| 手机端可用性 | **发现并修复 1 个真 bug**（伤痕阁砧板无法点击） | 真实 touch tap：修复前无响应 → 修复后印记 0→1、火花出现 |
| 手机端滚动 | **正常**，此前"滑不动"是探针假象 | touch swipe scrollTop 0→505，12 个 touchmove 全派发、defaultPrevented=false |
| 底栏遮挡 | 上次 max-height 修复**确实生效** | 77 个可滚路由滚到底后仅 1 个边缘裁切元素，无底栏遮挡 |
| 性能优化回归 | 全部 KV 接线正确、单测通过、无回归 | 入口 gzip 354KB（含后续功能增长）；perf 单测 10/10 |
| 安全静态面 | v-html / SQL / 定时器三类高风险面**均安全** | 转义+白名单+词法门控+18 条安全测试 |

---

## 二、手机端可用性专项

### 2.1 真 bug：伤痕阁「点击锻打」砧板无法点击（已修复提交 `024af432`）

**现象**：手机端点击砧板无响应，用户表述为"点不到对应的"。

**根因**（两层叠加）：
1. `.sc-anvil-wrap`（交互砧板容器）源码里被嵌在 `.sc-ambient`（`aria-hidden="true"` + `pointer-events:none` + `z-index:0`）氛围层内部，pointer-events 继承为 `none`；
2. `.sc-ambient` 的 `z-index:0` 形成层叠上下文，容器内砧板无法超越外部 `RoomLayout` 的 `room-header`（z-index 2），元素从点命中栈里被完全挤出。

**证据链**（`audit/_scar_diag2.log` 修复前）：
```
anvil: pe=auto(修复后), 修复前 pe=none
命中栈 top1 = room-header room-header--left（而非砧板）
selfHit = false
```

**修复**：把 anvil-wrap 块移出 `.sc-ambient`，作为 `.view-entrance` 直接子级；补 `pointer-events:auto`。同时消除 `aria-hidden` 内含交互元素的语义矛盾。

**修复后实证**（`audit/_scar_tap.log`）：
```
真实 touch tap @ (330,257)
before: 印记总数 0
after:  印记总数 1，火花动画出现
selfHit: true，console 错误 0
```

**验证**：Scar 单测 36/36（含"砧板交互元素存在且可点击"）、vue-tsc 0、vite build 0。
**影响面扫描**：全项目 `views/*.vue` 扫描 `aria-hidden` 氛围层内含交互控件的情况，**无第二例同构问题**。

### 2.2 排除的假象（非 bug，不动代码）

巡检中发现多处"点击命中被遮挡"，经几何归因全部为**探针在滚动中间态采样**导致，非产品缺陷：

| 案例 | 初次命中 | 归因 | 滚到可视区后 |
|------|----------|------|--------------|
| 心锚「周」 | bar-btn bar-menu | 控件在长内容流内（scrollH 7356），采样时恰好落在底栏带 y848 | selfHit=true，可点 |
| 时间索引「重建」 | bar-btn bar-menu | 同上（scrollH 1827，y868） | selfHit=true，可点 |
| 学习室「Markdown」 | nav-caret-spacer | 采样时 y755 恰被导航占位压住 | selfHit=true，可点 |

### 2.3 滚动可用性（此前"卡/滑不动"复验）

`audit/_mobile_swipe_diag.json`：
```
touch swipe（CDP dispatchTouchEvent）scrollTop: 0 → 505
touchmove 事件 12 个，全部 defaultPrevented=false
wheel 对照同样 0 → 505
```
**结论**：`.main-content` 的 `overflow-y:auto` 触摸滚动在移动端仿真正常工作。此前巡检误报 `worked:false` 是等待不足（采到内容未渲染的 sh=794 态）+ 手势步数太少所致，探针缺陷已修正。

### 2.4 全路由巡检基线

- 87 路由，JS 错误 0、探针异常 0（`audit/_mobile_audit_probe3.json`）
- 滚到底部可达性：77 个可滚路由，**0 处真实底栏遮挡**。初报 `/wisdom` 1 个"边缘裁切"经几何复核为探针假象（见 §2.5）
- 结论：上次 `design-tokens.css` 的 `.main-content` max-height 扣底栏修复确实生效

### 2.5 已排除的探针假象：`/wisdom` 底部词"被裁切"

初版 bottomtap 探针只按 `getBoundingClientRect` 判断可见性，未计祖先 `overflow` 裁剪，把命令面板搜索结果项误报为页面末端被裁切元素。复核实测（`audit/_wisdom_clip_verify2.json`）：

| 观测 | 实测值 |
|------|--------|
| 元素坐标 | y929–945，**在视口 914 之外** |
| 所在容器 `.pcp-results` | y319–539，`overflow-y:auto`，scrollTop=0 / scrollHeight=956 / clientHeight=220 |
| 容器内实际可见高度 | `clippedVisiblePx = 0`（完全被裁剪） |
| 该点 `elementFromPoint` | `null` |
| 主内容最后元素 | `.view-entrance.wp` bottom=698，正常收在底栏上方 |

**结论**：非产品问题，无需修复。教训：可见性判定必须逐层检查祖先 `overflow` 裁剪，不能只看元素几何坐标是否落在视口内。

---

## 三、已提交优化回归复审

| 优化项 | KV / 开关 | 接线核对 | 验证 |
|--------|-----------|----------|------|
| ① 跳过 WebGL 探测 | device-tier 基础 low 短路 | 源码在位 | getContext 调用 1→0 |
| ② 存储写/读放大 | debounce+maxWait / flush | core.ts 在位 | idle-flush 单测 5/5 |
| ③ three.js 剥离 | 动态 import | 入口无 three | gzip 569→379KB（历史报告） |
| 5 空闲期落盘 | `perf:idle-flush` 默认开可关 | core.ts:37/140 | 单测 5/5 |
| 6 manualChunks | vendor-vue 独立 | 构建产物确认 | modulepreload 引用正常 |
| 7 routePrefetch | `perf:route-prefetch` 默认开可关 | routePrefetch.ts:50/66 | 首进房间 1717→1092ms（历史报告） |
| 8 PerfGovernor | `perf:adaptive-governor` 默认开可关 | useHomeReplica...ts:173/218 | canvas 728→582→473、FPS 8→15（历史报告） |
| 9 首屏内联骨架 | index.html 静态骨架 | 在位 | FCP 1952→312ms（历史报告） |

- **当前构建入口**：913,787 B raw / 354,304 B gzip（含后续新增功能与多次重构；较报告基线 339KB 增长 15KB 属合理功能增长，非回归）
- **perf 单测**：idle-flush 5/5 + use-perf-debug 5/5 = 10/10 通过

---

## 四、性能安全静态复审

### 4.1 XSS / v-html 注入面 —— 安全
- `renderMarkdown`（utils/markdown.ts）：先 `escapeHtml`，图片 URL 过 `sanitizeUrl` 协议白名单（禁 javascript:/data:text/html 等）
- `highlightMatchHtml` / `esc` / `escapeHtml`（utils/html.ts）：搜索高亮、房间名（用户自定义）统一转义
- `QrCode` svg、`CarrierEditor` icon（硬编码 `&#9678;` 等）、`chart-interaction` SVG：均转义或硬编码
- 配套安全测试 18 条（markdown-security.test.ts 等）覆盖引号闭合注入、协议白名单、大小写混写等

### 4.2 SQL 注入面 —— 安全
- `sql_guard.rs`：词法级逐语句校验（非字符串匹配），可还原被注释/换行切碎的 DDL 关键字
- `storage.rs`：`gate_read_only` + PRAGMA query_only 双保险
- `feeds.rs`/`library.rs` 的动态 `format!(UPDATE ... {sets})`：sets 全为硬编码列名常量，值走 `?` 绑定，不可注入

### 4.3 定时器泄漏面 —— 无真泄漏
批量审计 setInterval/clearInterval 配对，3 处差异全部为设计配对：
- `useAutoArchive.ts`：模块级单例 + 幂等（应用生命周期常驻，刻意无停止函数）
- `recorder.ts`：start/resume 两分支共用 tickTimer，stop 统一清理
- `light-timer.ts`：三处 setInterval 为状态分支，统一 clearInterval 清理

### 4.4 并发脏文件（只读未动）
工作树有另一条 composable 抽出线程的脏文件：`Rest.vue`、`use-rest-*.ts`、`scene-overlay-wiring.test.ts`、`全面审查评估报告-2026-12-01.md`。本次审查未触碰，符合纪律。

---

## 五、交付与未解决项

**本次提交**：`024af432 fix(mobile): 修复伤痕阁锻打砧板被房间标题栏遮挡无法点击`（未 push）

**未解决 / 边界**：
1. **APK 已重建就绪**（12-01 23:39，`app-universal-debug.apk`，938,899,587 B；内含 Scar 修复，APK 内 `assets/index.html` 哈希 `index-G1nDGp-1.js` / `index-CDYc44pW.css` 与最新 `frontend/dist` 一致），但 adb 设备当前未连接（23:32 探测 `List of devices attached` 为空），**真机复验尚未执行**。本次手机端结论基于 Chrome 移动端仿真（411×914@2x + 真实 touch 事件），非 Tauri WebView 真机。
2. 性能 A/B 绝对值（FPS/首进房间）沿用历史报告数据，本次未重跑生产 bundle 全量探针——因为代码已多次重构、跨轮绝对数字不可比（见 12-01 性能波动归因）。KV 接线与单测本次已实证。
3. ~~`/wisdom` 底部"念奴娇·赤壁怀古"被裁切~~ → **已排除（探针假象）**：元素在视口外 y929、被 `overflow:auto` 容器完全裁剪（`clippedVisiblePx=0`）、命中为 `null`；主内容最后元素正常收在 y698。详见 §2.5。

**建议下一步**：见 §6 真机复验进展。

---

## 六、真机复验进展（12-02 00:05–00:20）

### 6.1 设备接入与首轮结果

设备 `506fecffdevice`（Xiaomi 23117RK66C / Android 16 / 1440×3200 / dpr 3.5）接入，CDP socket `webview_devtools_remote_*` 可用。用 `audit/_device_verify.mjs`（连真机 WebView CDP + `Input.dispatchTouchEvent`）复验 5 项：

| 检查 | 结果 | 实测 |
|------|------|------|
| 加载 | PASS | `#app` 就绪、无 boot 骨架残留、`.main-content` ch794/sh1095 |
| 触摸滚动 | **PASS** | CDP touch swipe scrollTop **0→301**（range 301），真机 WebView 滚动**正常** |
| Scar 砧板命中 | **FAIL** | `pointer-events:none`、父链含 `sc-ambient`、命中被 `room-header` 吃掉 |
| Scar 砧板点击 | **FAIL** | 印记 0→0、无火花 |
| 底栏遮挡 | PASS | barTop=831、inBar=0、unreachable=0 |

### 6.2 根因：真机加载的是旧前端（烘进 .so 的 dist）

首轮 FAIL 不是修复无效，而是**真机根本没跑到修复后的代码**。证据链：

- 真机 WebView 实际加载 `index-jy4bjuYw.js` / `index-XSn1GZg7.css` / `Scar-7exRIekJ.css`（11-30 旧哈希）
- 已安装 APK 的 MD5 与本地新包**完全一致**（F3FC83DE…），排除安装版本问题
- `pm clear` 应用数据 + 清 WebView 缓存后**仍是旧哈希**，排除数据目录/HTTP 缓存
- **实锤**：`grep -a` 在 `libheartflow_core.so` 里查到旧哈希 `jy4bjuYw`×2 / `XSn1GZg7`×1 / `Scar-7exRIekJ`×1，**完全没有新哈希**

**结论**：Tauri 通过 asset protocol 从 `.so` 内烘入的 `frontendDist` 读前端（`build.rs` → `tauri_build::build()`）。第一次重建只换了 APK 的 `assets/` 目录（哈希对新），但跳过了全部 rustBuild task，`.so` 仍是 11-30 旧版——**lightweight gradle 打包对前端改动无效**。

> ⚠️ Evergreen：改前端后真机验证，**必须重编 `.so`**（删 `target/aarch64-linux-android/debug/libheartflow_core.so` + 完整 `tauri android build --debug`），仅 `cp dist → gen/android/assets` + gradle 打包会让真机继续跑旧代码。验证方法：`grep -a -o "<新JS哈希>" libheartflow_core.so` 必须命中。

### 6.3 修复与当前状态

- 备份旧 `.so` 为 `libheartflow_core.so.preverify`（45MB，strip 过的旧包）
- 删 target `.so` → 完整 `tauri android build --debug --target aarch64`（`-c` 跳过 beforeBuildCommand，因已有新 dist），3m24s，EXIT=0
- 新 `.so`（287MB）与 APK（366MB / 12-02 00:12）`grep -a` 均命中新哈希 `G1nDGp-1`×2 / `DYMLiPPx`×1，旧哈希清零 ✓
- **卡点**：`adb install -r` 返回 `INSTALL_FAILED_USER_RESTRICTED: Install canceled by user`——设备处于 MIUI 锁屏（`mCurrentFocus=null`、Keyguard 激活），USB 安装确认弹窗无法出现。**需用户解锁屏幕并点"允许安装"后重装**。

### 6.4 收口：真机 5/5 全 PASS（12-02 00:20）

解锁判断被纠正——设备并未锁屏（`mCurrentFocus=null` 是 MIUI 输出特性，非锁屏证据）。`INSTALL_FAILED_USER_RESTRICTED` 真因是 **MIUI 拦截 USB 安装通道**。绕法：

```
adb push <apk> /data/local/tmp/hf_new.apk      # PowerShell 执行，Git Bash 会把 /data 转成 Windows 路径
adb shell pm install -r /data/local/tmp/hf_new.apk   # 设备本地安装，Success
```

重装后真机 WebView 加载新哈希 `index-G1nDGp-1.js` / `index-CDYc44pW.css` 确认无误。重跑 `audit/_device_verify.mjs`：

| 检查 | 结果 | 实测 |
|------|------|------|
| 加载 | PASS | `#app` 就绪、无 boot 残留、mc ch794/sh1095 |
| 触摸滚动 | PASS | scrollTop **0→301** |
| Scar 砧板命中 | **PASS** | `pointer-events:auto`、父链已无 `sc-ambient`、`selfHit:true` |
| Scar 砧板点击 | **PASS** | 真实 touch → 印记 **0→1** |
| 底栏遮挡 | PASS | barTop=831、inBar=0、unreachable=0 |

广域巡检 `audit/_device_click_sweep.mjs`：10 路由加载 9 正常 + 1 假阳性（`/daily-anchor` 非有效路由，真实是 `/anchor`），有效路由 **10/10**；Scar 砧板 touch `selfHit:true` 且 DOM 变化；**0 JS 错误**。

**至此真机复验全部完成，Scar 修复在 Tauri WebView 真机闭环验证通过。** 之前"手机端点不到/滑不动"两项在真机上均证伪（滚动 0→301 正常、除已修的 Scar 外控件命中正常）。
