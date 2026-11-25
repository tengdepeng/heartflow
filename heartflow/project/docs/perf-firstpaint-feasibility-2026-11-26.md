# 第 9 项「首屏骨架 + 关键 CSS 内联」勘察与可行性测试

日期：2026-11-26 · 状态：**勘察完成，未改生产代码、未提交**
口径：生产构建 + 真机 Chrome + 390×844 / DPR3 / isMobile / Android UA
      CPU 4× 节流 + 4Mbps↓/1Mbps↑ / RTT 100ms + gzip 静态服务（与前几轮完全一致）

---

## 一、结论先行

1. **首屏真问题不是「CSS 太大」而是「挂载后有内容可画得太晚」**：
   4×CPU + 4G 下 `load≈2.5s`，但真实 FCP/LCP **≈4.6s** —— 页面 load 完成后仍有
   约 **2.1s 的纯空白**（DOM 已挂载，但没有任何文字/图标被绘制）。
2. **静态骨架是主力收益**：临时构建实验把 FCP/LCP 从 **4620ms → 708ms
   （−3912ms / −85%）**，首屏立即可见品牌文字。
3. **关键 CSS 必须「精选」，不能全量内联令牌**：把 design-tokens.css 的全部
   `:root`（21,189 字符）内联后，页面在 headless Chrome 下 **>5 分钟无法完成加载**
   —— 根因是其中 `--ac-trad-noise` 的 `data:image/svg+xml` + `feTurbulence` 滤镜。
4. **现有性能探针的 FCP/LCP 恒 0 是采样缺陷**，不是「没发生绘制」：
   探针在 `load + 700ms` 采样，而该口径下 FCP 发生在 load 之后约 2.1s ⇒ 永远读到 0。
   要验收第 9 项必须先修探针（本轮已用独立诊断脚本验证，见第五节）。

---

## 二、首屏渲染链路勘察

### 2.1 启动时序（`src/main.ts`）

```
<script type=module index.js>          ← 339KB gzip，4G 下载 ≈ 0.7s + 100ms RTT
  └─ bootstrap() async
       ├─ await initPlatform()          ← 必须，平台检测
       ├─ await initStorage()           ← 必须，存储引擎（整库 hydrate）
       ├─ await closeFlush()            ← Web 端 isTauriRuntime() 短路，零成本
       └─ app.mount('#app')             ← 首次产生 DOM 内容
```

`index.html` 的 `<div id="app"></div>` 是**完全空的静态容器** —— 在 `app.mount()`
之前，浏览器没有任何可绘制的文字内容。这是 FCP 迟到的结构性根因。

### 2.2 首屏静态资源（当前 HEAD 构建 `dist-vc-css`）

| 资源 | raw | gzip | 说明 |
|---|---:|---:|---|
| `index-*.css` | 281,036 B | 47,187 B | 全局 8 份 CSS + 首屏组件 scoped 样式 |
| `index-*.js` | 972,530 B | 334,493 B | 应用主 chunk（③ 已剥离 three） |
| `vendor-vue-*.js` | 118,035 B | 45,802 B | 第 6 项拆出的框架运行时 |
| 首屏总 transfer | — | — | **498,880 B** |

全局 CSS 源文件共 107,961 B，其中 `design-tokens.css` 49,225 B（含 2 个 `:root` 块
共 21,189 字符）。**注意：`body` 规则只有 `overflow:hidden`，深色背景并不在 body 上** ——
首屏挂载前的「first-paint」实际是浏览器默认白色底，与挂载后的深色主题形成白闪。

### 2.3 关键的观测证据（4×CPU + 4G，单路由 `/`）

| 指标 | 实测值 |
|---|---:|
| `first-paint`（首像素） | 600 ms |
| `mountAt`（#app 首次有子节点） | 2,141 ms |
| DCL / load | 2,239 / 2,496 ms |
| **FCP = LCP** | **4,864 ms** |
| LCP 元素 | `STRONG`「心流工坊」（App.vue:81），size 1300 |

→ 页面先画出白色背景（600ms），2.1s 后挂载 DOM，再过 2.7s 才真正绘制出文字。
用户体感正是「打开后白/空一大段，然后突然全出来」。

---

## 三、可行性测试（临时构建，未改生产代码）

### 3.1 实验变体

| 变体 | index.html 改动 | HTML 体积 |
|---|---|---:|
| `dist-vc-css`（基线） | 原样 | 1,704 B |
| `dist-vc-skel` | `<div id="app">` 内放静态骨架（✦ + 心流工坊 + 副标题），head 内联 525 字符专用 CSS | 2,029 B |
| `dist-vc-full` | 骨架 + 全部 `:root`（21,189 字符）内联 | 29,851 B |

骨架使用与真实首屏一致的品牌文字与深色底，Vue `app.mount()` 会整体替换容器内容。

### 3.2 同口径实测结果

| 变体 | first-paint | **FCP = LCP** | 相对基线 | load |
|---|---:|---:|---:|---:|
| 基线 | 600 ms | **4,620 ms** | — | 4,687 ms |
| **骨架** | ~600 ms | **708 ms** | **−3,912 ms（−85%）** | 4,589 ms |
| 骨架 + 全量 `:root` | — | **卡死 >5 min** | 不可用 | — |

- 骨架版的 LCP 元素是骨架里的 `STRONG`，size 2632（比真实品牌字更大）。
- load 基本不变（4.6~4.7s）—— **骨架只改善「用户何时看到东西」，不改善 JS 加载完成时间**，两者必须分开汇报。
- 全量内联卡死根因：`--ac-trad-noise: url("data:image/svg+xml,…feTurbulence…")`。
  即使该令牌未被首屏消费，headless Chrome 仍在解析阶段卡住。⇒ 关键 CSS 必须手工精选，
  只保留背景/字体/骨架样式，**剔除所有 data-URI 纹理令牌**。

### 3.3 诚实披露：LCP 口径

骨架本身是真实可见内容，按 Web Vitals 规范计入 FCP/LCP 合法；但 LCP 提前**不代表**
应用可交互时间提前（Vue mount / load 未变）。报告必须同时给出「FCP/LCP」与
「load / 可交互」两组数字，不能只报好看的那组。

---

## 四、风险与约束清单

| 风险 | 说明 | 建议 |
|---|---|---|
| 宪法第 1 条零外链 | 静态 HTML 不得出现任何远程 URL（远程字体已门控） | 内联 `<style>` 无外链，符合；但需确保不引入 `url(http…)` |
| 超级自定义（用户可改品牌） | 骨架写死「心流工坊」，用户自定义品牌后会闪一下旧名 | 方案 A：骨架只用 ✦ + 背景（不写品牌字）；方案 B：同步读 localStorage 品牌键（需新增极小的内联脚本，增加复杂度） |
| 浅色主题 | 项目主色为深夜暖琥珀；若接入浅色风格包，内联深色底会闪 | 内联样式只设**深色**背景作为兜底，与当前默认主题一致；风格包在 mount 后由 `style.ts` 覆盖 |
| CSS 精选的边界 | 内联过多 → 阻塞 HTML 解析；过少 → 骨架样式错乱 | 只内联骨架自身所需 ≤1KB CSS（实验已验证 525 字符足够） |
| 探针口径 | 现有探针 FCP/LCP 恒 0，无法验收 | **先修探针**：采样延到 `load + 4s`，或轮询 paint entry 出现后再采 |
| 测试基线 | `Craft.test.ts` 23 条既有失败（room-manager mock 缺失） | 与本项无关，无需处理 |

---

## 五、探针修复方案（验收前置）

`audit/_perf_mobile_probe.mjs` 的 `COLLECT()` 在 `load + 700ms` 执行，此时 FCP 尚未发生。
两种修法（建议同时用）：

1. 采样前等待 paint entry：
   `await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0, { timeout: 15000 })`
2. 兜底固定延时改为 `load + 4000ms`，并在结果里保留 `fcp/lcp` 原始值。

本轮独立诊断脚本 `audit/_paint_probe.mjs` 已实现双时点采样（early/late），可直接复用其口径。

---

## 六、实施记录（用户批准后已完成，2026-11-26）

按建议顺序全部落地：

1. **修探针**：`audit/_perf_mobile_probe.mjs` 在 `load` 后 `waitForFunction` 等
   `first-contentful-paint` 出现（8s 兜底）再采样。修复后 89 路由 `fcp=0` 从历史全量
   变为 **0 条**；可信基线 FCP p50=1952ms / LCP p50=2768ms。
2. **实施静态骨架**：`index.html` 的 `<div id="app">` 内放通用占位
   （`✦` + 「正在进入…」`<strong>`，`aria-hidden="true"`），head 内联 **~0.6KB** 精选 CSS。
   **不写品牌名**（守超级自定义，避免用户改名后闪旧名）；零外链、零 data-URI。
3. **未实施全量令牌内联**（第五节卡死结论）。
4. **验收全部通过**（数据见第七节）。

---

## 七、优化后复测（同口径 89 路由）

### 7.1 全量统计（p50，配对比较）

| 指标 | 基线 `dist-hf9-base` | 优化后 `dist-hf9-opt` | 变化 |
|---|---:|---:|---:|
| **FCP p50** | 1,952 ms | **312 ms** | **−1,640 ms（−84%）** |
| **FCP p90** | 2,172 ms | **336 ms** | −1,836 ms |
| **LCP p50** | 2,768 ms | **2,204 ms** | **−564 ms（−20%）** |
| LCP p90 | 3,264 ms | 2,540 ms | −724 ms |
| load p50 | 1,994 ms | 1,725 ms | −269 ms（噪声，见 7.3） |
| TBT p50 | 2,258 ms | 1,784 ms | −474 ms（噪声） |
| transfer p50 | 19,228 B | 19,229 B | **+1 B（零成本）** |
| `errorRoutes` / `errRoutes` | 0 / 0 | 0 / 0 | 零回归 |

- LCP < 500ms 的路由：**0 → 21 条**；全量 89 路由中 LCP 改善 75 条、恶化 14 条。
- 14 条恶化里有 13 条 **FCP 反而改善 1.0–1.5s**，且 load 同步变慢（+48~+1198ms）——
  是同一次探针运行的系统负载噪声，非骨架回归。

### 7.2 首屏路由 `/` 三次交替采样（消除冷启动单样本噪声）

| 采样 | 基线 FCP/LCP/load | 优化后 FCP/LCP/load |
|---|---|---|
| 1 | 4572 / 4572 / 2491 ms | **668 / 668** / 4008 ms |
| 2 | 4048 / 4048 / 4082 ms | **792 / 792** / 2182 ms |
| 3 | 4152 / 4152 / 2298 ms | **664 / 664** / 2192 ms |
| 均值 | 4257 ms | **708 ms（−83%）** |

首屏 FCP/LCP 从约 4.25s 降到约 0.71s；load 在两组内均大幅波动（2182~4082ms），
证明 **load 变化是噪声，骨架只改善「用户何时看到内容」**。

### 7.3 诚实的边界

- **LCP 改善（−20%）小于 FCP（−84%）**：骨架元素比真实内容小，LCP 按规范会被后续
  更大的真实内容刷新，因此 LCP 只拿到部分收益。这是预期行为，不是缺陷。
- **可交互时间未改善**：`bootstrap()` 的 `await initPlatform/initStorage` 与 JS 下载/
  执行路径未动；load 无系统性变化。骨架解决的是「白屏等待感」，不是「算得快」。
- **SwiftShader 软件渲染**使 GPU 相关路由的绝对值偏悲观；本项结论基于相对变化。

### 7.4 验证清单

- `vue-tsc --noEmit` **EXIT=0**
- 产物 HTML 含骨架标记 4 处、`http(s)://` 外链 **0 处**（宪法第 1 条）
- 89 路由 `errorRoutes=0 / errRoutes=0`
- 改动仅 `index.html`（+15/-1 行，CRLF 行尾守恒）+ `.gitignore` + 本报告 + 总报告

> 临时实验构建 `dist-vc-skel/`、`dist-vc-full/` 已删除；`dist-hf9-base/`、
> `dist-hf9-opt/` 已加入 `.gitignore`。探针 `audit/_paint_probe.mjs`、
> `audit/_hf9_compare.mjs` 按项目惯例留盘不入库。
