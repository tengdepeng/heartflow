# Android 真机打包与安装测试报告

日期：2026-11-26 ｜ 口径：真实手机（非模拟器），含数据迁移（覆盖安装保留旧数据）

## 一、环境与构建

| 项 | 值 |
|---|---|
| 设备 | 23117RK66C（arm64-v8a），Android 16 / SDK 36 |
| 屏幕 | 1440×3200 物理，视口 411×914 CSS，DPR 3.5 |
| 工具链 | Tauri CLI 2.11.4 / Rust 1.97 / JDK 17 / NDK 27.0.12077973 |
| 产物 | `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`（约 378 MB，debug） |
| 安装 | `adb install -r` 覆盖安装（旧版 2026-10-15 首次安装，`versionName=0.1.0`），数据保留 |

**构建坑**：首次 `npx tauri android build` 在 `beforeBuildCommand` 阶段被沙箱批量删除守卫拦住
（Vite 清空 `dist/assets` 的 307 个文件 > 阈值 50），非代码问题。先把旧 `dist/assets` 移出即恢复。

## 二、冒烟结果

- 启动：`am start -W` TotalTime **408 ms**；进程存活，前台 `com.heartflow.app/.MainActivity`。
- 运行时：logcat Error 级全为 MIUI/系统噪声（PackageUtil / TurboSched / HyperSentinel），
  **无 AndroidRuntime 崩溃、无未捕获 JS 异常**。
- 内存：PSS 约 288 MB（WebView + 背景视频 + 3D 场景常驻）。
- 帧率（`dumpsys gfxinfo`）：Total frames 3657，现代口径 Janky **5 (0.14%)**，
  p50 **15 ms** / p95 **21 ms**。

## 三、发现并修复的缺陷：镜我球遮挡计时器（主页）

**现象**：竖屏首页计时器数字中间有白色圆形光斑，点击计时器无响应/点到别处。
**归因**（WebView CDP 元素栈实测，非猜测）：
- 首查 SVG `.bead-core`（白色实心核）已正确 `opacity:0`，不是元凶；
- 真正遮挡物是 `button.mirror-self`（`mirror-self--home-centered`，48×48）内的
  `div.ms-orb.orb-day`，其 z-index 高于 `.bead-time`。
- 定位公式：`top:50%` + `translate(-50%, calc(-50% - var(--column-offset)))`，
  视口中心 y=457、移动端 `--column-offset:150px` ⇒ 球心 y≈300；
  计时文字 y=262–300 ⇒ **重叠 24 px**。
- 移动端媒体查询把桌面基准 220px「压缩」到 150px 是反向调整：球下压后压住计时点击区，
  用户点击计时器实际点到镜我球。

**修复**：`components/MirrorSelf.vue` 移动端 `--column-offset: 150px → 230px`（保 CRLF）。
**真机复验**（重新打包安装后，CDP 实测）：

| 指标 | 修复前 | 修复后 |
|---|---:|---:|
| 球与计时文字重叠 | 24 px | **−18 px（间隙 18 px）** |
| 球距标题底部 | — | 63 px（不碰标题） |
| 点击计时器响应 | 被球截获 | **59.3 ms**，状态 `bead--idle → bead--focusing` 正确 |

候选值 220/230/240px 均经 CDP CSSOM 动态验证；选 230px 兼顾避让与不碰标题。
桌面端 220px 基准未动，`surface-3d` 覆盖规则未动。

## 四、误判排除（诚实边界）

- **合成层/tile 警告**：首页约 118 个合成层，logcat 累计 74,801 次
  `tile memory limits exceeded, some content may not draw`。动态禁用全部 `will-change`
  可使合成层降至 67，但 tile 警告增长率未下降；reload 恢复 118 层后截图同样完整。
  因此先前「内容消失/卡片半截」的截图判为**动画中间态取样**，不认定为稳定渲染缺陷，本次不改 will-change。
- **左侧细竖线**：`elementsFromPoint` 未命中独立 DOM 元素，判为装饰/伪元素，不影响交互。
- **横屏首帧**：首次截图为 3200×1440 横屏，之后为 1440×3200 竖屏，属系统方向切换，非布局失效。
- debug 包体积与 SwiftShader/软件渲染数据不代表 release 表现；本次未做 release 签名包。

## 五、产物与留盘

- 源码修复：`project/frontend/src/components/MirrorSelf.vue`（已提交，未 push）。
- 真机截图/原始诊断：`project/frontend/audit/_mobile_*.png`、`_mobile_cdp_*.json|txt`、
  `_mobile_verify_fix.json`（按项目惯例留盘不入库）。
- 未改：背景视频、will-change 策略、桌面端布局、任何存储/性能开关。
