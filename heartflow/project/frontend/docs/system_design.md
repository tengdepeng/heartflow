# 照片日记相册 · 市面拓展补充（8 项）· 增量架构设计与任务分解

> 状态：设计已定稿，待工程师（寇豆码）实施
> 侦察基准：`E:/Heartflow`（git toplevel），源码相对路径带 `heartflow/` 前缀
> 已完成勿重做：回收站 / 批量操作 / 收藏星标（本轮前 3 项，均已过 vue-tsc + eslint + vitest）

---

## 0. 实读侦察结论（先看这个，它改变了 3 个设计决策）

以下每条都来自实读，不是推测。**其中 ⚠️ 标记的是既有缺陷，本轮必须顺手修。**。

### 0.1 ⚠️ `favorite` 是「按天」而非「按图」，且软删会丢失

`photo-diary.ts:95` 的 `favorite?: boolean` 挂在 `PhotoEntry` 上；`toggleFavorite(date, index)`（`:515-523`）虽然收`index`，但只拿它做边界校验，实际改的是整条 entry 的 `e.favorite`。
⇒ 「最爱」视图（`PhotoDiaryPanel.vue:695-704`）把当天**所有**图都展开了，包括用户只⭐了1 张的那天。

更严重：`trashEntry`（`:601-622`）与 `trashImage`（`:557-598`）构造 `PhotoTrashItem` 时**只搬images/thumbs/captions/caption/albumId/audio，从不搬 `favorite`**。
⇒ **删除整天最爱条目 → 从回收站还原后最爱标记静默消失。** 这是已上线的真bug。

**决策**：
- 本轮 `tags` 采用**按图粒度**（`tags: string[][]`，与 images 同序），因为需求明确是「单图打标签」+「按标签聚合筛选」，按天粒度做不到。
- `favorite` **本轮不动**（避免推翻已过闸门的第3 项），但在 `photo-diary.ts` 顶部留TODO 注释登记该缺陷，建议后续独立波次升级为 `favorites: boolean[]`。
- 但 **`trashEntry` 必须补 `favorite`**（1 行），因为 tags 上线后软删路径必然要改这一段，顺手修零成本。

### 0.2 ⚠️ happy-dom 的canvas 不能测图像编辑（决定编辑必须分层）

实测（临时探针跑vitest 后已删除）：

| 能力 | 实测结果 |
|---|---|
| `canvas.getContext('2d')` | 返回 `src/test/setup.ts:115-121` 的全局 stub |
| `ctx.filter` | **不存在**（`'filter' in ctx === false`） |
| `canvas.toDataURL('image/jpeg', q)` | 返回 `"data:image/jpeg;base64,"`（**空载荷**） |
| `new Image(); img.src = dataURL` | **onload 永不触发**，`naturalWidth === 0` |

**决策：编辑必须拆成「纯函数层 + 运行时壳」两层**：
- 纯函数层（`photo-edit.ts`，零 DOM）算绘制方案 +滤镜 CSS 字符串 + 编辑态归一化/旋转/翻转/滤镜切换 → **可100% 单测**。
- 运行时壳（`photo-diary-edit.ts`）只做「loadImage → 设 canvas 尺寸 → 按方案 drawImage → 读toDataURL → 重烘 thumb」，约 60 行，**不做像素断言**，测试只断言「调用序列正确 + 返回值等于 stub 的 toDataURL」。

### 0.3 zip 零新增依赖；PDF 应走打印方案而非引入 jspdf

- `jszip@^3.10.2` **已在 dependencies**（`package.json:36`），且 `modules/reading/book-import.ts` 已有动态 import 现成写法可抄（`const mod: any = await import('jszip'); const JSZip = mod.default ?? mod`）。
- `jspdf` **不在依赖里**。jspdf 约 350KB，且中文排版必须额外内嵌字体（10MB+ 量级），与「本地私有 · 轻量」定位冲突。

**决策**：
- zip → 用已有 jszip，**零新增依赖**。
- PDF → **不走 jspdf，走浏览器打印方案**：生成自包含 HTML（内联CSS + dataURL 图）→ `window.open` → `print()` → 用户「另存为 PDF」。零依赖、零体积、中文排版完美、离线可用。这是本设计对「zip/pdf 用现成库还是手写/打印」的明确答复：**打印**。

### 0.4 三条硬闸门与两条硬 lint 约束（写码前必须知道）

| 闸门/规则 | 约束 | 出处 |
|---|---|---|
| `check-no-bare-utcdates` | 禁止 `.slice(0,10)` / `.split('T')[0]` 切 UTC。日期一律 `getLocalDateKey()` | `scripts/gates/check-no-bare-utcdates.mjs:63-88` |
| `check-circular-deps` | 新模块**不得成环** | `scripts/gates/check-circular-deps.mjs` |
| `check-room-wiring` | 新增路由须配room-graph `domain`。**本轮不新增房间**，故不受影响 | `scripts/gates/check-room-wiring.mjs:80-83` |
| `@typescript-eslint/no-floating-promises` | **error**（仅 `src/**/*.ts` 非测试）。所有 async 调用必须 await 或 `void` | `eslint.config.js:64` |
| `naming-convention` | interface 须 `I` 前缀、type 须 `T` 前缀（**warn 级**）。既有 `PhotoEntry` 等无前缀属存量 | `eslint.config.js:34-40` |

⚠️ **ESLint 完全不扫 `.vue`**（`eslint.config.js:19` `ignores: ['**/*.vue']`）→ `.vue` 里的错误只有 `vue-tsc` 能抓，务必跑 `npm run build` 里的 `vue-tsc --noEmit`。

⚠️ **`check-circular-deps` 决定了导出/编辑模块的形态**：它们**不能**import `photo-diary.ts` 的 ref 层（否则 `photo-diary.ts` 若再 import 回来就成环）。故这些模块一律做成**纯函数 + 入参注入**，由 `PhotoDiaryPanel.vue` 编排。

⚠️ **新增类型用 `I` / `T` 前缀**（减少新增 warn），但 `PhotoEntry` 本身保持不改名。

### 0.5 容量与上限（编辑会改变 dataURL 长度）

- 单日上限 `PHOTO_MAX_PER_ENTRY = 9`（`photo-diary.ts:76`）
- localStorage 软上限 `PHOTO_SOFT_LIMIT_CHARS = 4_200_000`（`:69`），预检 `hasRoomFor`（`:211-220`）
- **决策**：编辑是「同图重编码」，体积基本不变（缩略图重烘后可能±5%），**不新增预检**；但 `setImageTags` 会加字符，走一次 `hasRoomFor` 更稳妥 —— 用一个轻量 `canWrite()` 复用同一预检。

### 0.6 跨房间接线的真实接线点（侦察结论，非推测）

| 需求 | 真实接线点 | 结论 |
|---|---|---|
| ① 专注完成留影 | `stores/timer.ts:186-204` 的 `finish()`；UI 在 `components/TimerControls.vue`、`components/discipline/PomodoroForestPanel.vue` | **不改 pinia store**（波及面大且有专测）。改为新建 `photo-diary-bridge.ts` 暴露「待处理留影请求」队列，UI 侧点「完成并留影」时入队；`PhotoDiaryPanel` 挂载时消费 |
| ② 胶囊/手札照片回看 | `views/Capsule.vue:309-317`、`components/AnchorJournalRetroPanel.vue:131-143` **已实现回看** | ⚠️ 但 `photoRef {date, index}` 是**下标指针**，删图/排序后**必然错位**（`moveImage`/`trashImage` 不通知引用方）。**本轮修**：加 `imageKey` 稳定身份 + 纯函数 `resolvePhotoRef` 优先按 key 解析、index 仅兜底 |
| ③ 悬浮入口 | `composables/useFloatingLayer.ts` + `App.vue:353` 已挂全局浮层宿主 | 复用现成机制，新增 `PhotoDiaryDock.vue` 挂 `App.vue`，**不新增房间/路由**（避开 room-wiring 闸门） |

### 0.7 `PhotoDiaryPanel.vue` 已1766 行 —— 必须拆子组件

8 项全塞进去会到 3000+ 行，无法评审也无法测试。本设计拆出 **5 个专职子组件**，面板只做编排。

### 0.8 其它实读结论

- `PhotoTile.vue` 是统一图片展示组件（含玻璃拟态 +懒加载），**所有新视图必须复用**，不要裸 `<img>`。
- `groupByMonth` 现在是组件内函数（`PhotoDiaryPanel.vue:544-554`），筛选后三视图都要复用它 → **上移到 analytics 层**，变可测纯函数。
- `diary.load()` 时机：面板挂载时调（`:507`）；`flip-book.ts:287` 也主动调（因为它可能在面板未挂载时被消费）。**新增的悬浮 Dock / 联动入口同样必须主动 `load()`**。
- 回收站保留 30 天 + `clearDanglingCovers` 清理悬空封面（`:542-555`）—— 编辑不动图序，不影响；但软删/还原动图序，**必须同步 tags/edits**。
- vitest 配置在 `project/frontend/vite.config.ts`（`environment: "happy-dom"`），**必须 `cd project/frontend` 再跑**。

---

# Part A · 系统设计

## 1. 实施方案

### 1.1 核心技术挑战与对策

| # | 挑战 | 对策 |
|---|---|---|
| C1 | 编辑需要 canvas，但测试环境 canvas 是空壳 | **纯函数 / 运行时壳分层**（§0.2）。几何与滤镜全在纯函数层，可测；壳只做编排 |
| C2 | 「单图标签」与既有「按天 favorite」粒度不一致 | 统一到**按图粒度**：`tags: string[][]`、`edits: (T|null)[]`，与既有 `thumbs[]`/`captions[]` 同序同构。`alignEntry` 是唯一归一化锚点，补一次即全路径生效 |
| C3 | 软删还原要完整恢复新字段，否则数据静默丢失 | `PhotoTrashItem` 同步扩 `tags/edits/dailyPick/favorite`；**`trashImage` 有个陷阱**（§4.3）必须显式切片 |
| C4 | 搜索要按图（说明是按图的），但按月视图按天分组 | 引入 **`IPhotoSlide` 扁平视图模型**：先「按图展开成 slide」再筛，最后按需折叠回天。搜索/幻灯片/标签视图/收藏册全部复用同一模型 |
| C5 | 幻灯片定时器泄漏 | 抄既有 `stopRecTimer`（`:862-874`）的 `onUnmounted` 清理模式；播放控制纯逻辑（进度计算）放纯函数，只有 `setTimeout` 链带毒 |
| C6 | 8 项全塞一个 .vue 会失控 | 拆 5 个子组件（§2.2），面板只编排 |
| C7 | 跨房间联动侵入 pinia store | 只读消费 + 事件队列桥（`photo-diary-bridge.ts`），**不改 `stores/timer.ts`** |
| C8 | PDF 依赖体积与中文字体 | 走浏览器打印，零依赖（§0.3） |

### 1.2 架构模式沿用

沿用项目既有模式，不引入新范式：
- **数据层**：`useXxx()` 组合式 + 模块级 `ref` + `storage.setKV/getKV`（与 `photo-diary.ts` 完全同构）
- **纯函数分析层**：只吃 `PhotoEntry[]`，零存储零网络（`photo-diary-analytics.ts` 既有约定，见其文件头注释 `:6-10`）
- **UI 层**：`PhotoDiaryPanel.vue` 编排 + 专职子组件 + `Teleport` 全屏浮层（既有 `:430-463` 模式）
- **日期口径**：`utils/time.ts` 的 `getLocalDateKey`，禁 UTC 切日

### 1.3 依赖选型结论

**不新增任何运行时依赖。**

| 能力 | 选型 | 依据 |
|---|---|---|
| zip | **jszip ^3.10.2（已有）** | `package.json:36`；抄 `modules/reading/book-import.ts` 动态 import 写法 |
| PDF | **浏览器打印（window.open + print）** | jspdf 不在依赖；引入需~350KB + 中文字体 10MB+，违反轻量定位 |
| 图像处理 | **原生 canvas**（已有 `utils/image.ts`） | 宪法第1条本地私有，不触网 |
| 筛选/标签 | **自写纯函数** | 数据量级（本地照片库）远小于需要索引引擎的规模；引入依赖反增体积 |
| 幻灯片 | **自写轻量overlay** | 既有 `Teleport` 全屏浮层模式足够 |

---

## 2. 文件清单

### 2.1 修改（存量）

| 路径（相对 `heartflow/project/frontend/`） | 改什么 |
|---|---|
| `src/modules/anchor/photo-diary.ts` | `PhotoEntry` 加 3 字段；`PhotoTrashItem` 加 4 字段；`alignEntry` 补归一化；新增 8 个方法；软删/还原/排序全路径同步；`trashEntry` 补 `favorite`；`groupByMonth` 移出 |
| `src/modules/anchor/photo-diary-analytics.ts` | 新增 `IPhotoSlide`/`buildPhotoSlides`/`matchesPhotoFilter`/`filterPhotoSlides`/`collectPhotoTags`/`buildTagGroups`/`buildSlideshowPlaylist`/`buildDailyMoments`/`dailyRitualCue`/`PHOTO_STREAK_MILESTONES`/`groupEntriesByMonth` |
| `src/components/PhotoDiaryPanel.vue` | 筛选栏 + 2 个新视图（每日相册/标签）+ 3 子组件接入 + 编辑工具条接入 + 幻灯片接入 + 仪式感卡片；`viewMode` 联合类型扩 `'daily' \| 'tags'` |
| `src/views/Capsule.vue` | `photoRef` 改用 `resolvePhotoRef`（`src/views/Capsule.vue:309-317`） |
| `src/components/AnchorJournalRetroPanel.vue` | 同上（`:131-143`） |
| `src/App.vue` | 挂 `PhotoDiaryDock`（`:353` 附近，与 `FloatingLayerHost` 同级） |

### 2.2 新增

| 路径 | 职责 | 层 |
|---|---|---|
| `src/modules/anchor/photo-edit.ts` | **纯函数**：编辑态归一化 / 旋转 / 翻转 / 滤镜切换 / 绘制方案 / 滤镜 CSS 字符串。**零 DOM** | 纯函数 |
| `src/modules/anchor/photo-diary-ref.ts` | **纯函数**：`resolvePhotoRef` 按 `imageKey` 稳定解析照片指针，修下标漂移 | 纯函数 |
| `src/modules/anchor/photo-diary-export.ts` | zip（jszip 动态 import）+ 打印 HTML 生成 + `dataUrlToBytes`。**不 import photo-diary** | IO |
| `src/modules/anchor/photo-diary-edit.ts` | canvas 运行时壳：loadImage → draw → toDataURL → 重烘 thumb | IO |
| `src/modules/anchor/photo-diary-bridge.ts` | 跨房间「待处理留影」队列（focus moment 事件总线） | 桥 |
| `src/components/PhotoRitualCard.vue` | 生活仪式感卡片（每日提醒 / 连续里程碑 / 留白呼吸感） | UI |
| `src/components/PhotoDailyStrip.vue` | 每日相册视图（每日一瞬横排 + 今日提醒） | UI |
| `src/components/PhotoEditToolbar.vue` | 编辑工具条（旋转/翻转/滤镜/重置）+ 实时预览 | UI |
| `src/components/PhotoSlideshowOverlay.vue` | 全屏幻灯片放映（play/pause/间隔/进度） | UI |
| `src/components/PhotoDiaryDock.vue` | 跨房间悬浮入口（今日照片 + 记此刻 + 快捷入口） | UI |

### 2.3 测试

| 路径 | 覆盖 |
|---|---|
| `src/modules/anchor/__tests__/photo-diary.test.ts`（扩） | tags/edits/dailyPick 数据层 + 软删还原全路径 + alignEntry 兼容老数据 |
| `src/modules/anchor/__tests__/photo-diary-analytics.test.ts`（扩） | slide 展开 / 筛选 / 标签聚合 / 播放列表 / 每日一瞬 / 仪式感 / 月分组 |
| `src/modules/anchor/__tests__/photo-edit.test.ts`（新） | 编辑纯函数 100%覆盖（**不依赖 canvas**） |
| `src/modules/anchor/__tests__/photo-diary-ref.test.ts`（新） | `resolvePhotoRef` 漂移修复 |
| `src/modules/anchor/__tests__/photo-diary-export.test.ts`（新） | `dataUrlToBytes` / manifest / 打印 HTML / zip 产物 |
| `src/components/__tests__/PhotoDiaryPanel.test.ts`（扩） | 新视图 + 筛选 + 编辑工具条 + 幻灯片控制条 + 仪式感卡片 |

---

## 3. 数据结构与接口

### 3.1 存量类型变更（增量）

```ts
// photo-diary.ts

/** 编辑操作标识 */
export type TPhotoEditOp = 'rotate' | 'flip' | 'filter' | 'reset'

/** 单图编辑态（按图同序挂在 PhotoEntry.edits）。**只存参数，不存历史 → 永远可逆 */
export interface IPhotoImageEdit {
  /** 顺时针累计旋转次数 mod 4：1=90° 2=180° 3=270° */
  rotateTurns: number
  /** 是否已水平翻转 */
  flipped: boolean
  /** 滤镜 id；'none' = 无滤镜。取值见 photo-edit.ts FILTER_PRESETS */
  filter: string
}

export interface PhotoEntry {
  // …既有字段不动…
  /** 按图标签（与 images 同序，缺失位为空数组）。单图粒度 */
  tags: string[][]
  /** 按图编辑态（与 images 同序，缺失位为 null）。null = 未编辑 */
  edits: (IPhotoImageEdit | null)[]
  /** 「每日一瞬」选中的图序；null/undefined = 未选，派生取 index 0 */
  dailyPick?: number | null
}

export interface PhotoTrashItem {
  // …既有字段不动…
  /** 按图标签（与 images 同序，缺失位为空数组）。软删还原后必须回来 */
  tags?: string[][]
  /** 按图编辑态（与 images 同序，缺失位为 null） */
  edits?: (IPhotoImageEdit | null)[]
  /** 整条删除时的「每日一瞬」指针 */
  dailyPick?: number | null
  /** 整条删除时的最爱标记（修既有缺陷：trashEntry 曾不携带favorite） */
  favorite?: boolean
}
```

### 3.2 新增纯函数类型（analytics 层）

```ts
/** 按图展开的扁平照片视图 —— 搜索 / 幻灯片 / 标签 / 收藏册 的统一模型 */
export interface IPhotoSlide {
  /** 稳定身份键 `date::index`，与面板批量选择键同思路 */
  key: string
  date: string
  index: number
  image: string
  thumb: string
  caption: string
  albumId?: string
  tags: string[]
  favorite: boolean
  /** 该日整天说明 */
  entryCaption: string
}

export interface IPhotoFilter {
  /** 说明 / 整条说明 / 标签 的模糊关键词，空格分隔取 AND */
  keyword?: string
  /** YYYY-MM-DD 本地键（来自 input[type=date]，本身就是本地键，零 UTC 风险） */
  dateFrom?: string
  dateTo?: string
  /** 相册 id；null = 仅未分类；undefined = 不限 */
  albumId?: string | null
  /** 标签 AND */
  tags?: string[]
  favoriteOnly?: boolean
}

/** 每日一瞬 */
export interface IPhotoDailyMoment {
  date: string
  /** 命中的图序；无图为 -1 */
  index: number
  image: string
  thumb: string
  caption: string
  /** true = 用户显式选定；false = 派生首图 */
  picked: boolean
}

export type TPhotoRitualKind = 'record-now' | 'keep-streak' | 'milestone' | 'silence'

export interface IPhotoRitualCue {
  kind: TPhotoRitualKind
  icon: string
  title: string
  body: string
}

/** 幻灯片来源：长廊 / 最爱 / 指定相册 / 每日一瞬 / 当前筛选结果 */
export type TPhotoSlideSource = 'corridor' | 'favorites' | 'daily' | 'filter' | `album:${string}`

export const PHOTO_STREAK_MILESTONES: readonlynumber[] = [3, 7, 14, 30, 50, 100, 365]
```

### 3.3 新增纯函数类型（edit / export / ref / bridge）

```ts
// photo-edit.ts（零 DOM）
export const FILTER_PRESETS: Record<string, string> = {
  none: 'none',
  mono: 'grayscale(1)',
  warm: 'sepia(0.35) saturate(1.15)',
  cool: 'saturate(0.9) hue-rotate(-12deg)',
  bright: 'brightness(1.12) contrast(1.03)',
}
export const FILTER_LABELS: Record<string, string> = {
  none: '原色', mono: '黑白', warm: '暖调', cool: '冷调', bright: '提亮',
}

/** 绘制方案：纯几何，运行时壳据此摆 canvas */
export interface IPhotoDrawPlan {
  srcW: number; srcH: number
  dstW: number; dstH: number
  /** 90/270 度时宽高互换 */
  swapped: boolean
  /** 源矩形（在旋转/翻转后的坐标系里） */
  sx: number; sy: number; sw: number; sh: number
}

// photo-diary-ref.ts
export interface IResolvedPhotoRef {
  image: string; thumb: string; caption: string; date: string; index: number
}

// photo-diary-export.ts
export interface IAlbumExportManifest {
  album: { id: string; name: string; createdAt: string }
  exportedAt: string
  count: number
  items: Array<{
    file: string; date: string; index: number; caption: string
    entryCaption: string; tags: string[]; favorite: boolean
    edit: IPhotoImageEdit | null
  }>
}

// photo-diary-bridge.ts
export interface IFocusMomentRequest {
  id: string
  date: string
  label: string
  requestedAt: string
}
```

### 3.4 类图

见 `docs/class-diagram.mermaid`（同目录）。核心关系：

```mermaid
classDiagram
class PhotoEntry {
  +string id
  +string date
  +string[] images
  +string[] thumbs
  +string[] captions
  +string caption
  +string albumId
  +string audio
  +boolean favorite
  +string[][] tags
  +IPhotoImageEdit[] edits
  +number dailyPick
  +string createdAt
}
class IPhotoImageEdit {
  +number rotateTurns
  +boolean flipped
  +string filter
}
class PhotoTrashItem {
  +string id
  +string date
  +number originalIndex
  +string[] images
  +string[] thumbs
  +string[] captions
  +string[][] tags
  +IPhotoImageEdit[] edits
  +number dailyPick
  +boolean favorite
  +string deletedAt
}
class IPhotoSlide {
  +string key
  +string date
  +number index
  +string image
  +string thumb
  +string caption
  +string[] tags
  +boolean favorite
}
class PhotoAlbum {
  +string id
  +string name
  +string coverDate
  +number coverIndex
}

PhotoEntry "1" o-- "n" IPhotoImageEdit : edits（同序）
PhotoEntry "1" o-- "n" IPhotoSlide : 展开（按图）
PhotoEntry ..> PhotoTrashItem : 软删除 →（携带 tags/edits/dailyPick/favorite）
PhotoAlbum "1" o-- "n" PhotoEntry : albumId
PhotoRef ..> IPhotoSlide : imageKey 优先 / index 兜底
```

### 3.5 新增 API 签名（全部挂在 `usePhotoDiary()` 返回上）

```ts
// ---- 标签（按图）----
/** 写某图标签（去空白 / 去重 / 单标签 ≤12 字 / 单图 ≤8 个）；返回是否写入成功 */
function setImageTags(date: string, index: number, tags: string[]): boolean
/** 增删某图某标签；返回切换后的标签数组；索引/条目不存在返回 null */
function toggleImageTag(date: string, index: number, tag: string): string[] | null
/** 全库已用标签 → [{tag,count}]，按 count 降序、同数按字典序 */
function allTags(): Array<{ tag: string; count: number }>

// ---- 编辑（参数式，可逆）----
/** 施加一次编辑操作；成功后写回 edits 并异步重烘 thumbs[i]；条目/索引不存在返回 false */
function applyImageEdit(date: string, index: number, op: TPhotoEditOp, arg?: string): boolean
/** 清除某图编辑态（恢复原图朝向与滤镜）；thumbs 同日重烘 */
function resetImageEdit(date: string, index: number): boolean

// ---- 每日一瞬 ----
/** 选定/取消该日「每日一瞬」；index 越界返回 false */
function setDailyPick(date: string, index: number | null): boolean

// ---- 筛选（纯函数在 analytics，这里只做便捷转发）----
/** 当前 entry 里满足筛选的天（该日任一图命中即算命中） */
function filteredEntries(filter: IPhotoFilter): PhotoEntry[]
```

### 3.6 新增纯函数签名（analytics）

```ts
/** entry → 按图展开的 slide（sortedEntries 语义：日期倒序，日内按 index 升序） */
export function buildPhotoSlides(entries: PhotoEntry[]): IPhotoSlide[]
/** 单条slide 是否命中筛选（keyword 空格分隔取 AND，匹配 caption/entryCaption/tags，大小写不敏感） */
export function matchesPhotoFilter(slide: IPhotoSlide, filter: IPhotoFilter): boolean
/** 筛选 slide 列表；filter 全空 → 原样返回（同一引用，便于 computed 缓存） */
export function filterPhotoSlides(slides: IPhotoSlide[], filter: IPhotoFilter): IPhotoSlide[]
/** entry 级筛选：任一图命中即保留该天 */
export function filterPhotoEntries(entries: PhotoEntry[], filter: IPhotoFilter): PhotoEntry[]
/** 全库标签计数，降序 */
export function collectPhotoTags(entries: PhotoEntry[]): Array<{ tag: string; count: number }>
/** 按标签聚合为组，组内日期倒序 */
export function buildTagGroups(entries: PhotoEntry[]): Array<{ tag: string; slides: IPhotoSlide[] }>
/** 幻灯片播放列表；source 决定取哪一路，filter 仅在 source==='filter' 时生效 */
export function buildSlideshowPlaylist(
  entries: PhotoEntry[], source: TPhotoSlideSource, filter?: IPhotoFilter,
): IPhotoSlide[]
/** 每日一瞬：正序（回望视角），今日排最后；dailyPick 越界自动降级 index 0 */
export function buildDailyMoments(entries: PhotoEntry[], today?: string): IPhotoDailyMoment[]
/** 仪式感文案：今日无记录 / 今日已记+连续 / 命中里程碑 / 长期未记 */
export function dailyRitualCue(entries: PhotoEntry[], today?: string): IPhotoRitualCue
/** 按月分组（从 PhotoDiaryPanel.vue:544 上移，三视图共用） */
export function groupEntriesByMonth(
  list: PhotoEntry[],
): Array<{ key: string; label: string; entries: PhotoEntry[] }>
```

### 3.7 新增纯函数签名（edit / export / ref）

```ts
// photo-edit.ts
/** 归一化任意输入为合法编辑态；null/undefined → 默认态 */
export function normalizeEdit(edit?: Partial<IPhotoImageEdit> | null): IPhotoImageEdit
/** 是否为「无操作」的默认态 */
export function isEditEmpty(edit: IPhotoImageEdit): boolean
/** 顺时针再转 90°（rotateTurns+1 mod 4） */
export function rotateEdit(edit: IPhotoImageEdit): IPhotoImageEdit
/** 水平翻转取反 */
export function flipEdit(edit: IPhotoImageEdit): IPhotoImageEdit
/** 设置滤镜（未知 id 归一到 'none'） */
export function setFilter(edit: IPhotoImageEdit, filter: string): IPhotoImageEdit
/** 按编辑态计算绘制方案（纯几何，不碰 DOM） */
export function planDraw(edit: IPhotoImageEdit, srcW: number, srcH: number): IPhotoDrawPlan
/** 滤镜 id → canvas ctx.filter 字符串；未知 → 'none' */
export function filterToCssFilter(filter: string): string

// photo-diary-ref.ts
/**
 * 解析 photoRef：优先按 imageKey（dataURL 稳定身份）在该日 images 中查找，
 * 找不到再退回 index 并做越界钳制。全都不命中返回 null。
 * —— 修既有缺陷：删图 / 排序后下标漂移导致胶囊、手札照片错位或空白
 */
export function resolvePhotoRef(
  entries: PhotoEntry[],
  ref: { date: string; index: number; imageKey?: string },
): IResolvedPhotoRef | null

// photo-diary-export.ts
/** dataURL →字节数组；非dataURL 或 base64 非法返回 null。纯函数，可测 */
export function dataUrlToBytes(dataUrl: string): Uint8Array | null
/** 构造导出清单（纯函数，不触zip） */
export function buildAlbumManifest(
  album: PhotoAlbum, slides: IPhotoSlide[],
): IAlbumExportManifest
/** 打包 zip：README.txt + photos/*.jpg + metadata.json。内部动态 import('jszip') */
export function buildAlbumZip(album: PhotoAlbum, slides: IPhotoSlide[]): Promise<Blob>
/** 生成自包含打印 HTML（内联 CSS + dataURL 图，中文排版交给浏览器引擎） */
export function buildPrintHtml(album: PhotoAlbum, slides: IPhotoSlide[]): string
/** 打开打印窗口并调print()；弹窗被拦截时降级返回 false */
export function openPrintWindow(html: string): boolean
/** 触发浏览器下载（复用面板既有 download 写法） */
export function downloadBlob(blob: Blob, filename: string): void
```

### 3.8 桥层 API

```ts
// photo-diary-bridge.ts —— 跨房间「留影」事件队列（不触pinia store）
/** 订阅待处理留影请求；返回取消订阅函数 */
export function onFocusMomentRequest(cb: (r: IFocusMomentRequest) => void): () => void
/** 请求「专注完成后留影」（UI 在 finish() 成功之后调用） */
export function requestFocusMoment(label: string, date?: string): IFocusMomentRequest
/** 队列快照（只读） */
export function pendingFocusMoments(): IFocusMomentRequest[]
/** 消费（移除）某条请求 */
export function consumeFocusMoment(id: string): boolean
```

---

## 4. 程序调用流程

见 `docs/sequence-diagram.mermaid`（同目录）。以下 4 条是必须实现正确的关键序列。

### 4.1 初始化 + 筛选贯通三视图

```mermaid
sequenceDiagram
  participant U as 用户
  participant P as PhotoDiaryPanel
  participant D as usePhotoDiary
  participant A as photo-diary-analytics
  participant S as storage

  U->>P: 打开逐日心锚
  P->>D: load()
  D->>S: getKV(PHOTO_DIARY_KEY / ALBUMS / TRASH)
  S-->>D: 原始 JSON
  D->>D: alignEntry(e) 补 tags/edits 归一化
  D-->>P: entries / albums / trash
  P->>A: buildPhotoSlides(entries)
  A-->>P: IPhotoSlide[]
  U->>P: 输入关键词 / 选日期范围 / 选相册
  P->>A: filterPhotoSlides(slides, filter)
  A-->>P: 命中 slides
  P->>A: filterPhotoEntries(entries, filter)
  A-->>P: 命中天数（供按月/按天视图）
  P->>A: groupEntriesByMonth(hitEntries)
  A-->>P: 分组（长廊/收藏册/按月共用）
```

### 4.2 编辑（参数式 + 缩略图重烘）

```mermaid
sequenceDiagram
  participant U as 用户
  participant T as PhotoEditToolbar
  participant P as PhotoDiaryPanel
  participant E as photo-edit（纯）
  participant R as photo-diary-edit（壳）
  participant D as usePhotoDiary

  U->>T: 点「旋转 90°」
  T->>P: emit('edit', {date,index,op:'rotate'})
  P->>E: normalizeEdit(entry.edits[index])
  P->>E: rotateEdit(cur)
  E-->>P: next（rotateTurns+1 mod 4）
  P->>D: applyImageEdit(date,index,'rotate')
  D->>D: edits[index] = next；save()
  D-->>P: true
  P->>R: rebakeThumb(entry.images[index], next)
  R->>R: loadImage → canvas → drawImage(按 planDraw) → toDataURL(THUMB_DIM)
  R-->>P: newThumbDataUrl
  P->>D: refreshThumb(date,index,newThumbDataUrl)
  D->>D: thumbs[index] = newThumb；save()
  Note over P,R: 编辑参数永久保留 → 可逆；\nresetImageEdit 清空即恢复原图
```

### 4.3 ⚠️ 软删 → 还原（tags/edits 完整回来，含陷阱）

```mermaid
sequenceDiagram
  participant P as Panel/批量
  participant D as usePhotoDiary
  participant A as alignEntry

  P->>D: trashImage(date, 3)
  D->>D: ⚠️ 陷阱：alignEntry({...e, images:[e.images[3]]}) 会把tags[0] 当第 0 张\n⇒ 必须显式切片 tags:[e.tags[3]||[]]、edits:[e.edits[3]??null]
  D->>A: removed = alignEntry(显式切片后)
  A-->>D: tags/edits 与 images 严格同序
  D->>D: 若 dailyPick===3 → 置 null（降级 index 0）
  D->>D: clearDanglingCovers(date, {3})
  D->>D: entries 更新 + trash 前插 + save + saveTrash
  Note over D: 还原侧对称：\nspliceIn(images/thumbs/captions/tags/edits, at, ...) 五数组同步
```

### 4.4 幻灯片放映 + 定时器清理

```mermaid
sequenceDiagram
  participant U as 用户
  participant P as PhotoDiaryPanel
  participant A as analytics（纯）
  participant S as PhotoSlideshowOverlay

  U->>P: 点「▶ 放映」
  P->>A: buildSlideshowPlaylist(entries, source, filter)
  A-->>P: IPhotoSlide[]（已按当前视图顺序）
  P->>S: props.open=true, slides
  S->>S: playing=true；arm() 调度 setTimeout(intervalMs)
  loop 每 intervalMs
    S->>S: tick() → idx=(idx+1)%len；重置进度起点；arm()
  end
  U->>S: 空格 / 点按钮
  S->>S: playing=false；clearTimeout()（幂等）
  S->>S: slideProgress(elapsed, interval) 纯函数算进度条宽度
  Note over S: onUnmounted(() => clearTimeout(timer)) \n+ watch(open) 关时清理 ⇒零泄漏
```

---

## 5. 待明确项与假设

| # | 事项 | 我的默认假设 | 若不同请回告 |
|---|---|---|---|
| A1 | `favorite` 是否升级为按图 | **不升级**（保留第 3 项成果），仅修软删丢失 | 若要按图，需推翻「最爱」视图与既有测试 |
| A2 | PDF 走打印而非 jspdf | **打印方案**（零依赖）。若必须出 `.pdf` 文件而非打印对话框，需引入 jspdf + 中文字体，体积代价请先确认 | 打印方案在 Tauri WebView 内是否已绑定「另存为 PDF」需真机验证（QA 项） |
| A3 | 「每日一瞬」默认取首图 | **默认 index 0**，用户可改选| 若期望「随机一张」请说明（会影响可复现性） |
| A4 | 标签是否需要层级/颜色 | **不需要**，纯字符串 + 计数 | 若需分组请说明 |
| A5 | 幻灯片默认间隔 / 是否跨日连续 | **默认 5s**，播放列表**严格按当前视图顺序，不跨视图拼接** | 若要「全部照片混播」请说明 |
| A6 | 悬浮 Dock 的入口房间 | 默认显示今日照片缩略图 + 「记此刻」+ 「相册」跳转 | 若要显示连续天数等更多数据请说明 |
| A7 | 筛选是否影响地图 / 日历视图 | **只作用于长廊 / 按月 / 收藏册**（需求原文如此）。地图、日历保持全量 | — |
| A8 | 导出 zip 的中文文件名 | zip 内文件名用 `YYYY-MM-DD_01.jpg`（ASCII，避免各平台 zip 编码坑），相册名只写进 `README.txt` 与 `metadata.json` | 若要求中文文件名需换 `storeAsUTF8` 方案 |
| A9 | 编辑后是否自动重烘全日 thumbs | **只重烘被编辑的那一张**，不重烘全日（性能） | — |
| A10 | `applyImageEdit` 是同步 API 但内部触发异步重烘 | 采用**同步改参数 + fire-and-forget 重烘**（用 `void` 满足 no-floating-promises） | 若要求编辑后立即等thumb 就绪，需改 async 签名 |

---

# Part B · 任务分解

## 6. 所需第三方包

```
（无新增运行时依赖）

已有并复用：
- jszip@^3.10.2   : zip 导出（package.json:36，抄 modules/reading/book-import.ts 动态 import 写法）
- vue@^3.5.13     : 组件与响应式
- vitest@^4.1.10 / happy-dom@^20.11.0 / @vue/test-utils@^2.4.11 : 测试
```

---

## 7. 任务列表（5 个，按依赖排序）

> 硬限制：≤5 个任务；首个任务是数据地基；每个任务 ≥3 个文件；尽量避免长线性链。
> **T03 / T04 / T05 互不依赖**（改的是不同文件），可并行推进。

### T01 · 数据层地基：新字段 + 全路径同步 ★ P0

- **源文件**
  - 改`src/modules/anchor/photo-diary.ts`
  - 改 `src/modules/anchor/__tests__/photo-diary.test.ts`
  - 改 `src/utils/image.ts`（新增 `dataUrlToDownscaledDataUrl(dataUrl, maxDim, quality)`，供编辑壳与导出复用）
- **依赖**：无
- **内容**
  1. `PhotoEntry` 加 `tags: string[][]` / `edits: (IPhotoImageEdit|null)[]` / `dailyPick?: number|null`；`PhotoTrashItem` 加 `tags?` / `edits?` / `dailyPick?` / `favorite?`
  2. **改 `alignEntry`（`:169-184`）补三字段归一化**：`tags` 缺失位补 `[]`（注意不是 `''`），`edits` 缺失位补 `null`，`dailyPick` 非 number → `undefined`。这是所有入口（`load`/`addImages`/`importJson`/软删/还原）的唯一归一化锚点，**改这一处即全路径生效**
  3. ⚠️ **修 `trashImage`（`:557-598`）陷阱**：`alignEntry({...e, images:[e.images[index]]})` 会因截断到长度 1 而把 `tags[0]`/`edits[0]` 当作被删那张的元数据。**必须显式切片** `tags: [e.tags[index] || []]`、`edits: [e.edits[index] ?? null]`；`remaining` 侧同步 filter
  4. `trashEntry`（`:601-622`）补 `favorite: e.favorite === true`（修既有缺陷）
  5. `restoreTrashItem`（`:625-674`）五数组同步 splice：`images/thumbs/captions/tags/edits`；整条重建时补 `dailyPick` / `favorite`
  6. `moveImage`（`:332-349`）的 `reorder` 扩展到 `tags` / `edits`；`removeImage`（`:311-329`，孤儿 API 仍在导出）同步 filter
  7. `trashImage` / `trashEntry` / `restoreTrashItem`：若 `dailyPick` 指向被删图 → 置 `null`（降级 index 0）
  8. 新增方法：`setImageTags` / `toggleImageTag` / `allTags` / `applyImageEdit` / `resetImageEdit` / `setDailyPick` / `filteredEntries`
  9. `addImages` / `addAudio` / `importJson` 的容量预检改为抽出的 `canWrite(next)` 复用（编辑/标签写入也走）
  10. `photo-diary.ts` 顶部留`favorite` 按天粒度的 TODO 缺陷注释（§0.1）
- **验收**
  - `npm run build`（含 `vue-tsc --noEmit`）0 error
  - `npm test -- photo-diary` 全绿
  - 老数据（无 tags/edits 字段）载入后不炸，`tags` 全为 `[]`、`edits` 全为 `null`
  - 单图软删 → 还原：tags / edits / 编辑朝向全部回来
  - 整天软删（含最爱）→ 还原：`favorite` 回来

### T02 · 纯函数层：slide 模型 / 筛选 / 标签 / 每日一瞬 / 仪式感 ★ P0

- **源文件**
  - 改 `src/modules/anchor/photo-diary-analytics.ts`
  - 改 `src/modules/anchor/__tests__/photo-diary-analytics.test.ts`
  - 新增 `src/modules/anchor/photo-edit.ts`
  - 新增 `src/modules/anchor/__tests__/photo-edit.test.ts`
  - 新增 `src/modules/anchor/photo-diary-ref.ts`
  - 新增 `src/modules/anchor/__tests__/photo-diary-ref.test.ts`
- **依赖**：T01（需要 `PhotoEntry` 新字段的类型定义）
- **内容**
  1. analytics：`IPhotoSlide` / `buildPhotoSlides` / `matchesPhotoFilter` / `filterPhotoSlides` / `filterPhotoEntries` / `collectPhotoTags` / `buildTagGroups` / `buildSlideshowPlaylist` / `buildDailyMoments` / `dailyRitualCue` / `PHOTO_STREAK_MILESTONES` / `groupEntriesByMonth`（从面板上移）
  2. **日期口径全部走 `getLocalDateKey` / `addDays`（复用文件内已有的 `parseKey`/`addDays` 私有函数 `:86-96`），禁止任何 `.slice(0,10)`**
  3. `filterPhotoSlides` 在filter 全空时**返回同一引用**（避免 computed 抖动）
  4. `photo-edit.ts`：`FILTER_PRESETS` / `FILTER_LABELS` / `normalizeEdit` / `isEditEmpty` / `rotateEdit` / `flipEdit` / `setFilter` / `planDraw` / `filterToCssFilter` —— **零 DOM，零 canvas**
  5. `photo-diary-ref.ts`：`resolvePhotoRef`（imageKey 优先 / index 兜底越界钳制 / 全不命中返回 null）
- **验收**
  - `npm test -- photo-diary-analytics photo-edit photo-diary-ref` 全绿
  - `node scripts/gates/check-no-bare-utcdates.mjs` 通过（新增 0 违规）
  - `node scripts/gates/check-circular-deps.mjs` 无新增环（`photo-edit.ts` / `photo-diary-ref.ts` 只 `import type` photo-diary）
  - `planDraw` 在 90° 时正确交换宽高；`rotateEdit` 三次回到 `rotateTurns=0`

### T03 · 图像编辑（运行时壳 + 工具条）★ P0

- **源文件**
  - 新增 `src/modules/anchor/photo-diary-edit.ts`（canvas 壳）
  - 新增 `src/components/PhotoEditToolbar.vue`
  - 改 `src/components/PhotoDiaryPanel.vue`（接入工具条）
  - 改 `src/components/__tests__/PhotoDiaryPanel.test.ts`
- **依赖**：T01 + T02
- **内容**
  1. `photo-diary-edit.ts`：`loadImage(dataUrl)` → `canvas` 按 `planDraw` 摆位`drawImage` → 设 `ctx.filter = filterToCssFilter(...)` → `toDataURL`；导出 `applyEditToDataUrl(src, edit, maxDim)` 与 `rebakeThumb(src, edit)`
     - ⚠️ `ctx.filter` 在 happy-dom stub 里**不存在** → 必须写成`if ('filter' in ctx) ctx.filter = css`，否则赋值在测试环境抛错
     - 失败（图片解不出）**静默返回原串**，不抛
  2. 面板新增编辑入口：查看器工具条「✎ 编辑」→ 打开 `PhotoEditToolbar`
  3. `PhotoEditToolbar.vue`：旋转 90° / 水平翻转 / 滤镜（黑白·暖·冷·提亮）/ 重置 + 实时预览 +「不离开设备」提示
  4. 编辑后`void rebakeThumb(...)` 异步重烘 → 回写 `thumbs[index]`（满足 no-floating-promises）
  5. 样式全用 `var(--hf-*)` 令牌，**零裸 px**
- **验收**
  - `npm test -- PhotoDiaryPanel` 全绿（新增「点旋转 → edits[index].rotateTurns 变1 且持久化」）
  - 测试中 `ctx.filter` 不存在时**不抛**
  - 真机：旋转后网格缩略图朝向也跟着变（QA 真机项）

### T04 · 导出 zip + 打印 PDF ★ P1

- **源文件**
  - 新增 `src/modules/anchor/photo-diary-export.ts`
  - 新增 `src/modules/anchor/__tests__/photo-diary-export.test.ts`
  - 改 `src/components/PhotoDiaryPanel.vue`（相册头/ 备份区加导出按钮）
  - 改 `src/components/__tests__/PhotoDiaryPanel.test.ts`
- **依赖**：T01（需要 tags/edits 元数据）+ T02（需要 `IPhotoSlide`）
- **内容**
  1. `dataUrlToBytes`（`atob` 解 base64；非法返回 null）
  2. `buildAlbumManifest` → `metadata.json`（含每张的 date/caption/entryCaption/tags/favorite/edit）
  3. `buildAlbumZip`：动态 `import('jszip')`（抄 `book-import.ts` 的 `mod.default ?? mod` 写法）→ `README.txt` + `photos/YYYY-MM-DD_01.jpg` + `metadata.json` → `generateAsync({type:'blob'})`
  4. `buildPrintHtml`：自包含 HTML，内联 CSS + dataURL，**每页一图 + 日期 + 说明**
  5. `openPrintWindow`：`window.open` 返回 null（弹窗拦截）→ 返回 false，UI 降级提示
  6. UI：相册头「⬇ 导出 zip」+「🖨 导出 PDF」；查看器「导出此张」
- **验收**
  - `npm test -- photo-diary-export` 全绿（`dataUrlToBytes` 往返、manifest 字段、zip 内文件名清单、打印 HTML 含全部图）
  - 测试环境**不发真实网络**（setup.ts:164 已 stub fetch 拒绝）
  - 真机：zip 能被系统解压器打开，图片可见（QA 真机项）

### T05 · 幻灯片 / 每日相册 / 仪式感 / 跨房间联动 ★ P1

> 8 项里剩余 4 项的 UI 全部集中在这里，但**改的是彼此独立的文件**，可拆成 4 个并行子批次。

- **源文件**
  - 新增 `src/components/PhotoSlideshowOverlay.vue`
  - 新增 `src/components/PhotoDailyStrip.vue`
  - 新增 `src/components/PhotoRitualCard.vue`
  - 新增 `src/components/PhotoDiaryDock.vue`
  - 新增 `src/modules/anchor/photo-diary-bridge.ts`
  - 新增 `src/modules/anchor/photo-diary-edit.ts` 之外的运行时壳已在 T03（本任务不再动）
  - 改 `src/components/PhotoDiaryPanel.vue`（2 新视图 + 筛选栏 + 3 组件接入 + 标签 UI）
  - 改 `src/components/TimerControls.vue`（完成并留影按钮）
  - 改 `src/views/Capsule.vue`、`src/components/AnchorJournalRetroPanel.vue`（改用 `resolvePhotoRef`）
  - 改 `src/App.vue`（挂 `PhotoDiaryDock`）
  - 改 `src/components/__tests__/PhotoDiaryPanel.test.ts`
- **依赖**：T01 + T02（**不依赖 T03 / T04**）
- **子批次**
  - **5a筛选 + 标签**：`viewMode` 加 `'tags'`；筛选栏（关键词 / 起止日期 / 相册 / 只看最爱）贯通长廊·按月·收藏册三视图（**按需求只作用这三视图**，地图/日历保持全量）；标签视图；查看器与网格的标签编辑 UI（复用 `setImageTags` / `toggleImageTag`）
  - **5b 每日相册**：`viewMode` 加 `'daily'` + `PhotoDailyStrip.vue`（每日一瞬正序横排 + 今日提醒 + 「设为今日一瞬」）
  - **5c 幻灯片**：`PhotoSlideshowOverlay.vue`（`Teleport to="body"`，play/pause、间隔 2/5/10/20s可调、进度条、键盘 ←/→/空格/Esc）
    - ⚠️ **定时器必须 `onUnmounted` + `watch(open)` 双清理**，抄 `PhotoDiaryPanel.vue:862-874` 的 `stopRecTimer` 模式
  - **5d 仪式感 + 跨房间**：`PhotoRitualCard.vue`（`dailyRitualCue` 四态：今日未记 / 今日已记 / 命中里程碑 3·7·14·30·50·100·365 天 / 长期未记）+ 留白呼吸感排版；`photo-diary-bridge.ts` + `TimerControls.vue` 加「完成并留影」；`Capsule.vue` / `AnchorJournalRetroPanel.vue` 改用 `resolvePhotoRef`修下标漂移；`PhotoDiaryDock.vue` + `App.vue` 挂载（**必须主动 `diary.load()`**，抄 `flip-book.ts:287`）
- **验收**
  - `npm test -- PhotoDiaryPanel` 全绿
  - `npm run guard` 全绿（含 vue-tsc / eslint / 三闸门 / vitest / build）
  - **无新增房间/路由** → `check-room-wiring` 不受影响
  - 真机：幻灯片连续放映 5 分钟无卡顿、关闭后无残留定时器（QA 项）

---

## 8. 共享知识（工程师必读）

### 8.1 数据不变量（铁律）

1. **所有按图数组与 `images` 严格同序等长**：`thumbs` / `captions` / `tags` / `edits`。
   - `tags` 缺失位补 **`[]`**（不是 `''`）；`edits` 缺失位补 **`null`**（不是 `{}`）。
   - 任何新增入口必须走 `alignEntry`；任何改动图序的操作必须同步搬移全部五个数组。
2. **日期口径**：一律 `getLocalDateKey()`（`src/utils/time.ts:9`）。禁止 `toISOString().slice(0,10)` —— `check-no-bare-utcdates` 闸门会红。
3. **容量**：单日 ≤9张（`PHOTO_MAX_PER_ENTRY`）；localStorage 软上限 `PHOTO_SOFT_LIMIT_CHARS=4_200_000`，写入前走 `canWrite()`。Tauri 桌面走文件后端无 5MB 限制，`lsBackendActive()` 已处理。
4. **软删必带全字段**：进回收站必须携带 `images/thumbs/captions/tags/edits/caption/albumId/audio/dailyPick/favorite`，还原必须对称搬移。
5. **本地私有**：一切处理在canvas /内存完成，**禁止任何 fetch / XHR / 云存储 / CDN**。

### 8.2 稳定身份键

- 面板批量选择键：`${date}::${image}`（dataURL 身份，非 index）—— 见 `PhotoDiaryPanel.vue:590-592`
- `IPhotoSlide.key` 沿用同一格式
- `photoRef.imageKey` 存 dataURL 本体，`resolvePhotoRef` 优先按它解析

### 8.3 组件与样式

- 图片展示**一律用 `PhotoTile.vue`**（含玻璃拟态 + 懒加载），不要裸 `<img>`。
- 尺寸/颜色/圆角**一律 `var(--hf-*)`**（定义在 `src/assets/design-tokens.css:99+`：`--hf-r-lg:16px` / `--hf-s-md:12px` / `--hf-f-xs:12px` / `--hf-ctrl-btn:40px`），**零裸px**。
- 全屏浮层走 `Teleport to="body"`，测试里`global.stubs: { Teleport: true }`（既有测试写法 `PhotoDiaryPanel.test.ts:29`）。

### 8.4 测试约定

- **必须 `cd heartflow/project/frontend` 再跑**（配置在该目录 `vite.config.ts`，`environment: "happy-dom"`）。
- 单文件：`npx vitest run <path>`；全量：`npm test`；闸门：`npm run guard`。
- 数据层测试复用 `createMockStorage()` + `invalidateCache()`（`src/engine/storage/__tests__/test-utils`）。
- `data-test` 属性命名沿用 `pd-` 前缀（既有 `pd-mode-corridor` / `pd-fav-toggle` 等）。
- happy-dom canvas 是**空壳**（§0.2）：**不断言像素**，只断言调用序列 + 返回值透传。
- ESLint **不扫 `.vue`**，`.vue` 的错只有 `vue-tsc` 能抓 → 务必 `npm run build`。

### 8.5 闸门红线

| 闸门 | 触发条件 | 规避 |
|---|---|---|
| `check-no-bare-utcdates` | 出现 `.slice(0,10)` / `.split('T')[0]` 切 UTC | 用 `getLocalDateKey()` |
| `check-circular-deps` | 新模块与 `photo-diary.ts` 成环 | 纯函数层只 `import type`；IO 层由面板编排 |
| `check-room-wiring` | 新增路由但无 room-graph `domain` | 本轮**不新增房间/路由** |
| `eslint no-floating-promises` | `src/**/*.ts`（非测试）里 async 调用未 await | `void fn()` 或显式 await |
| `eslint naming-convention` | 新 interface 无 `I` 前缀 / type 无 `T` 前缀 | 新类型一律加前缀 |

---

## 9. 任务依赖图

```mermaid
graph TD
  T01["T01 数据层地基<br/>tags/edits/dailyPick + 全路径同步<br/>【P0 · 必须最先】"]
  T02["T02 纯函数层<br/>slide模型/筛选/标签/每日一瞬/仪式感<br/>photo-edit / photo-diary-ref<br/>【P0】"]
  T03["T03 图像编辑<br/>canvas壳 + 工具条<br/>【P0】"]
  T04["T04 导出 zip + 打印PDF<br/>【P1】"]
  T05["T05幻灯片/每日相册/仪式感/联动<br/>5a筛选标签 · 5b每日相册<br/>5c幻灯片 · 5d仪式感+跨房间<br/>【P1】"]

  T01 --> T02
  T01 --> T03
  T01 --> T04
  T01 --> T05
  T02 --> T03
  T02 --> T04
  T02 --> T05

  subgraph 编排层["（编排层，非任务）"]
    ORCH["PhotoDiaryPanel.vue<br/>被T03/T04/T05 三方改动<br/>⚠️ 建议 T03/T04/T05 串行合入主干避免冲突"]
  end
  T03 -.-> ORCH
  T04 -.-> ORCH
  T05 -.-> ORCH

  style T01 fill:#ffd7d7,stroke:#c00
  style T02 fill:#fff2cc,stroke:#c90
  style T03 fill:#d7e8ff,stroke:#06c
  style T04 fill:#d7ffe8,stroke:#0a0
  style T05 fill:#e8d7ff,stroke:#70c
```

**推荐波次（每波可独立过闸门）**

| 波次 | 任务 | 闸门 | 说明 |
|---|---|---|---|
| **W1** | T01 | `build` + `vitest photo-diary` | 数据地基，单独一次提交，把trashImage 陷阱与 favorite 丢失一并修掉 |
| **W2** | T02 | `vitest analytics/photo-edit/ref` + 两闸门 | 纯函数，可与 W3 并行（不同文件） |
| **W3** | T03| `build` + `vitest PhotoDiaryPanel` | 编辑链路打通（最大不确定性，尽早暴露） |
| **W4** | T04 | `vitest photo-diary-export` | 导出独立，零跨依赖 |
| **W5** | T05 | `npm run guard` 全绿 | 收口，含跨房间接线与真机项|

⚠️ **合入顺序提醒**：T03 / T04 / T05 都改 `PhotoDiaryPanel.vue`。虽然逻辑上并行，但**主干合入请按 T03 → T04 → T05 串行**，避免同一文件冲突。T05 内部 5a/5b/5c/5d 之间除面板外互不重叠，可各自独立提交。

---

## 10. 测试策略汇总

| 任务 | 数据层 / 纯函数用例 | UI 用例（`PhotoDiaryPanel.test.ts`） |
|---|---|---|
| T01 | · 老数据（无 tags/edits）载入归一化<br/>· `setImageTags` 去重/截断/上限 8<br/>· `toggleImageTag` 切换语义<br/>· `applyImageEdit` 四类 op<br/>· `resetImageEdit` 归零<br/>· `setDailyPick` 越界拒绝<br/>· ⚠️ 单图软删→还原：tags/edits 完整回来<br/>· ⚠️ 整天软删→还原：`favorite` 回来（修既有缺陷）<br/>· `moveImage` 五数组同步<br/>· `removeImage`（孤儿 API）同步<br/>· 容量超限报错不静默 | · 「✎ 编辑」按钮出现<br/>· 编辑后 `thumbs` 被回写 |
| T02 | · `buildPhotoSlides` 顺序（日倒序、日内序升）<br/>· `matchesPhotoFilter`：keyword AND / 大小写 / 命中 caption·entryCaption·tags<br/>· `filterPhotoSlides` 空filter 返回同引用<br/>· `filterPhotoEntries` 任一图命中即留天<br/>· `collectPhotoTags` 计数降序<br/>· `buildTagGroups` 组内日倒序<br/>· `buildSlideshowPlaylist` 五种 source<br/>· `buildDailyMoments`：正序、今日最后、dailyPick 越界降级<br/>· `dailyRitualCue` 四态<br/>· `groupEntriesByMonth` 标签与顺序<br/>· `normalizeEdit` / `isEditEmpty`<br/>· `rotateEdit` ×3 回到 0<br/>· `flipEdit` 取反<br/>· `setFilter` 未知 id → none<br/>· `planDraw` 90° 交换宽高<br/>· `filterToCssFilter` 五个预设<br/>· `resolvePhotoRef`：imageKey 命中 / index 兜底 / 全不中 → null | · 筛选栏输入后长廊只剩命中项<br/>· 按月视图随筛选收缩<br/>· 标签视图分组正确 |
| T03 | （壳层）· `ctx.filter` 不存在时不抛<br/>· `applyEditToDataUrl` 返回 stub toDataURL 结果<br/>· 解码失败静默返回原串 | · 点「旋转」→ `edits[index].rotateTurns===1` 且已持久化<br/>· 点「重置」→ 归零<br/>· 滤镜切换持久化 |
| T04 | · `dataUrlToBytes` 往返 / 非法输入 → null<br/>· `buildAlbumManifest` 字段完整<br/>· `buildAlbumZip` 产物含 `README.txt` / `metadata.json` / N 张 jpg<br/>· zip 内文件名 ASCII<br/>· `buildPrintHtml` 含全部 dataURL 与说明<br/>· `openPrintWindow` 被拦截 → false | · 导出按钮存在<br/>· 单张导出走通 |
| T05 | （bridge）· 入队/ 订阅 / 消费幂等 | · 「每日相册」视图渲染且今日在尾<br/>· 「设为今日一瞬」持久化<br/>· 幻灯片 ▶ 播放、⏸ 暂停、间隔切换、进度条推进<br/>· 关闭放映后定时器被清（`vi.getTimerCount()===0`）<br/>· 标签编辑 UI 往返<br/>· 仪式感卡片四态文案<br/>· Dock 渲染且主动 `load()` |

**真机验收（QA 严过关，vitest 覆盖不到）**

1. 编辑：旋转/翻转后**网格缩略图朝向同步变化**（thumb 重烘生效）。
2. 幻灯片：连续放映 ≥5 分钟无卡顿；切后台再回来不错乱；关闭后无残留定时器。
3. 打印 PDF：Tauri WebView 内 `window.print()` 能弹出「另存为 PDF」并正确排版中文。
4. zip：系统解压器能打开，图片与 `metadata.json` 齐全。
5. 跨房间：计时完成 →「留影」→ 切回逐日心锚能接到请求并入库。
6. 拖图错位回归：删中间一张图后，`Capsule.vue` / `AnchorJournalRetroPanel.vue` 的照片手札**不再错位**（§0.6② 修复验证）。