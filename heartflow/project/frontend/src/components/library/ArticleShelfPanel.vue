<!--
  书架式文章收藏 · 书架层（T05）
  顶层视图：卡片 = 一本文集（bookshelf 意义上的「书」），可新建 / 删除 / 拖拽排序。
  文集内文章列表与阅读器分别由 ArticleCollectionPanel / ArticleReaderPanel 承接，
  三层在同一个阅览殿页签内下钻，避免为子视图新增路由（不触发 room-wiring 闸门）。
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import EmptyState from '../EmptyState.vue'
import ArticleCollectionPanel from './ArticleCollectionPanel.vue'
import ArticleReaderPanel from './ArticleReaderPanel.vue'
import FeedPanel from './FeedPanel.vue'
import { useArticleShelf } from '../../engine/library/useArticleShelf'
import * as api from '../../engine/library/api'
import * as feedApi from '../../engine/feeds/api'
import type { Article, Collection, SearchHit } from '../../engine/library/types'

const { collections, loading, error, refreshCollections, createCollection } = useArticleShelf()

/**
 * 二级视图切换（T13-05 · 订阅源）
 *
 * `'shelf'` = 书架层（文集网格，既有视图，默认）
 * `'feeds'` = 订阅源二级视图（FeedPanel）
 *
 * ⚠️ 为什么做成**二级视图**而不是阅览殿的新增一级页签：
 *   订阅产出的文章最终落在同一套文集/收件箱里，它属于「藏书阁」语义；
 *   且二级视图不需要改 `ReadingHall.vue` 的 tabs 数组与联合类型，改动面最小。
 */
const shelfView = ref<'shelf' | 'feeds'>('shelf')

/** 全部订阅源的未读合计（顶部 chip 徽标用） */
const feedUnread = ref(0)

/** 拉取订阅源未读合计（失败静默 —— 不影响书架层主流程） */
async function loadFeedUnread(): Promise<void> {
  const res = await feedApi.listFeeds()
  if (!res.success || !res.data) return
  feedUnread.value = res.data.reduce((sum, f) => sum + (f.unreadCount ?? 0), 0)
}

/** 下钻状态：null = 书架层；有值 = 文集内层 */
const selectedId = ref<string | null>(null)
/** 阅读层打开的文章 */
const readingArticle = ref<Article | null>(null)
/** 阅读层的上/下篇依据：当前文集内按 sort_order 排好的文章 */
const readingSiblings = ref<Article[]>([])

/** 内置容器（收件箱 / 全部文章）永远置顶，不参与拖拽排序 */
const builtinCollections = computed(() => collections.value.filter((c) => c.kind !== 'collection'))
/** 用户自建文集 */
const userCollections = computed(() => collections.value.filter((c) => c.kind === 'collection'))
const selected = computed(() => collections.value.find((c) => c.id === selectedId.value) ?? null)

onMounted(() => {
  void refreshCollections()
  void loadAllArticles()
  void loadFeedUnread()
})

// ───────────────── 新建文集 ─────────────────

const creating = ref(false)
const draftTitle = ref('')
const draftSubtitle = ref('')
const draftColor = ref('')

/** 备选书脊色（玻璃拟态下用低饱和金属色） */
const SPINE_COLORS = ['#c49a5a', '#7a9bb5', '#a8798f', '#7fa07a', '#b58b6b', '#8b86c4'] as const

function startCreate(): void {
  creating.value = true
  draftTitle.value = ''
  draftSubtitle.value = ''
  draftColor.value = SPINE_COLORS[0]
}

function cancelCreate(): void {
  creating.value = false
}

async function submitCreate(): Promise<void> {
  const title = draftTitle.value.trim()
  if (!title) return
  await createCollection({ title, subtitle: draftSubtitle.value.trim(), spineColor: draftColor.value })
  creating.value = false
}

// ───────────────── 删除文集（两步确认，明确「文章保留」） ─────────────────

const confirmDeleteId = ref<string | null>(null)

function askDelete(id: string): void {
  confirmDeleteId.value = id
}

function cancelDelete(): void {
  confirmDeleteId.value = null
}

async function doDelete(c: Collection): Promise<void> {
  confirmDeleteId.value = null
  await api.deleteCollection(c.id)
  await refreshCollections()
}

// ───────────────── 拖拽排序（自研 HTML5 drag，零第三方依赖） ─────────────────

const dragIndex = ref<number | null>(null)
const overIndex = ref<number | null>(null)

function onDragStart(index: number, e: DragEvent): void {
  dragIndex.value = index
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    // Firefox 需要设置数据才会触发 drag
    e.dataTransfer.setData('text/plain', String(index))
  }
}

function onDragOver(index: number, e: DragEvent): void {
  e.preventDefault()
  overIndex.value = index
}

function onDragLeave(): void {
  overIndex.value = null
}

async function onDrop(index: number, e: DragEvent): Promise<void> {
  e.preventDefault()
  const from = dragIndex.value
  dragIndex.value = null
  overIndex.value = null
  if (from === null || from === index) return
  const next = userCollections.value.slice()
  const [moved] = next.splice(from, 1)
  if (!moved) return
  next.splice(index, 0, moved)
  // 内置容器固定在前，整体 id 顺序一次性提交
  const orderedIds = [...builtinCollections.value.map((c) => c.id), ...next.map((c) => c.id)]
  await api.reorderCollections(orderedIds)
  await refreshCollections()
}

// ───────────────── 采集入口（粘贴链接抓取） ─────────────────

const captureUrl = ref('')
const capturing = ref(false)
const captureMsg = ref('')
const captureErr = ref('')

async function doCapture(): Promise<void> {
  const url = captureUrl.value.trim()
  if (!url || capturing.value) return
  capturing.value = true
  captureMsg.value = ''
  captureErr.value = ''
  const r = await api.fetchUrl(url)
  capturing.value = false
  if (!r.success) {
    captureErr.value = r.error ?? '抓取失败'
    return
  }
  captureUrl.value = ''
  captureMsg.value = r.data?.duplicated ? '已收藏过这篇，正文已更新' : '已存入收件箱'
  await refreshCollections()
}

// ───────────────── 检索（T08） ─────────────────

const searchKeyword = ref('')
const searching = ref(false)
const searchHits = ref<SearchHit[]>([])
const searchMsg = ref('')

/** 按查询词把文本切成片段（命中片段 hit=true），模板用 v-for 渲染；
 *  全程不依赖 v-html，由 Vue 自动转义，杜绝 XSS。 */
interface HighlightPart {
  text: string
  hit: boolean
}
function highlightParts(text: string, query: string): HighlightPart[] {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0)
  if (terms.length === 0) return [{ text, hit: false }]
  // 长词优先，避免短词把长词中间包掉造成重复嵌套
  terms.sort((a, b) => b.length - a.length)
  const lower = text.toLowerCase()
  const intervals: Array<[number, number]> = []
  for (const t of terms) {
    const tl = t.toLowerCase()
    let from = 0
    while (true) {
      const idx = lower.indexOf(tl, from)
      if (idx < 0) break
      intervals.push([idx, idx + t.length])
      from = idx + t.length
    }
  }
  if (intervals.length === 0) return [{ text, hit: false }]
  intervals.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const iv of intervals) {
    if (merged.length === 0) {
      merged.push(iv)
    } else {
      const last = merged[merged.length - 1]
      if (iv[0] <= last[1]) {
        last[1] = Math.max(last[1], iv[1])
      } else {
        merged.push(iv)
      }
    }
  }
  const parts: HighlightPart[] = []
  let cursor = 0
  for (const [s, e] of merged) {
    if (s > cursor) parts.push({ text: text.slice(cursor, s), hit: false })
    parts.push({ text: text.slice(s, e), hit: true })
    cursor = e
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), hit: false })
  return parts
}

/** 检索：走后端倒排索引（title 权重 3 / author 2 / body 1） */
async function doSearch(): Promise<void> {
  const kw = searchKeyword.value.trim()
  if (!kw) {
    searchHits.value = []
    searchMsg.value = ''
    return
  }
  searching.value = true
  searchMsg.value = ''
  const r = await api.searchArticles(kw)
  searching.value = false
  if (!r.success) {
    searchHits.value = []
    searchMsg.value = r.error ?? '检索失败'
    return
  }
  searchHits.value = r.data ?? []
  if (!searchHits.value.length) {
    searchMsg.value = '没有命中任何文章'
  }
}

/** 打开检索命中的文章：先取完整 Article 对象再进阅读层 */
async function openSearchHit(h: SearchHit): Promise<void> {
  searchMsg.value = ''
  const r = await api.listArticles({ scope: 'all' })
  if (!r.success || !r.data) {
    searchMsg.value = r.error ?? '打开文章失败'
    return
  }
  const found = r.data.find((a) => a.id === h.articleId)
  if (!found) {
    searchMsg.value = '未找到这篇文章的完整信息'
    return
  }
  openArticle(found)
}

// ───────────────── 导入 / 导出（T08） ─────────────────

const bundleBusy = ref(false)
const bundleMsg = ref('')
const bundleErr = ref('')

// ───────────────── Obsidian 兼容 Markdown 导出（T10） ─────────────────

const mdBusy = ref(false)
const mdMsg = ref('')
const mdErr = ref('')

/** 让用户选一个目标文件夹；取消或对话框不可用返回 null */
async function pickTargetDir(): Promise<string | null> {
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const p = await open({ directory: true, multiple: false })
    return typeof p === 'string' && p ? p : null
  } catch (e) {
    console.error('[library] 打开文件夹对话框失败:', e)
    return null
  }
}

/**
 * 导出为 Obsidian 兼容 Markdown。
 * 后端直接写到用户选定的目录（不经 fs 插件，规避 scope 授权）；
 * 导出内容为每篇文章一篇 .md（含 YAML frontmatter + 离线图 + 划线）+ 一个 MOC 索引。
 */
async function doExportMarkdown(): Promise<void> {
  if (mdBusy.value) return
  mdBusy.value = true
  mdMsg.value = ''
  mdErr.value = ''
  try {
    const dir = await pickTargetDir()
    if (!dir) {
      mdMsg.value = '已取消导出'
      return
    }
    const r = await api.exportMarkdown(dir, 'all')
    if (!r.success || !r.data) {
      mdErr.value = r.error ?? '导出失败'
      return
    }
    const d = r.data
    mdMsg.value =
      `已导出 ${d.notesWritten} 篇笔记（共 ${d.articlesExported} 篇）、${d.assetsCopied} 张离线图到 ${d.targetDir}；` +
      `用 Obsidian 打开该目录即可，索引见「藏书阁导出索引.md」`
  } catch (e) {
    mdErr.value = e instanceof Error ? e.message : String(e)
  } finally {
    mdBusy.value = false
  }
}

/** 让用户选保存位置；返回路径，取消或对话框不可用返回 null */
async function pickSavePath(defaultName: string): Promise<string | null> {
  try {
    // 函数内 dynamic import —— 顶层 import 会让 vitest happy-dom 加载崩
    const { save } = await import('@tauri-apps/plugin-dialog')
    const p = await save({
      defaultPath: defaultName,
      filters: [{ name: 'Zip 打包', extensions: ['zip'] }],
    })
    return typeof p === 'string' && p ? p : null
  } catch (e) {
    console.error('[library] 打开保存对话框失败:', e)
    return null
  }
}

/** 让用户选要导入的 zip；取消或对话框不可用返回 null */
async function pickOpenPath(): Promise<string | null> {
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const p = await open({
      multiple: false,
      filters: [{ name: 'Zip 打包', extensions: ['zip'] }],
    })
    return typeof p === 'string' && p ? p : null
  } catch (e) {
    console.error('[library] 打开文件对话框失败:', e)
    return null
  }
}

/**
 * 导出书库。
 * 优先让用户选保存位置——后端直接写到该路径（不经 fs 插件，规避 scope 授权）；
 * 对话框不可用时退回后端默认路径，并把路径明说出来，不静默失败。
 */
async function doExport(): Promise<void> {
  if (bundleBusy.value) return
  bundleBusy.value = true
  bundleMsg.value = ''
  bundleErr.value = ''
  try {
    const chosen = await pickSavePath(`library-export-${Date.now()}.zip`)
    const r = await api.exportBundle(chosen ?? undefined)
    if (!r.success || !r.data) {
      bundleErr.value = r.error ?? '导出失败'
      return
    }
    bundleMsg.value = chosen
      ? `已导出到 ${r.data}`
      : `已导出到 ${r.data}（未能打开保存对话框，请自行拷贝该文件）`
  } finally {
    bundleBusy.value = false
  }
}

/** 导入书库（merge：已存在的文章跳过，不产生副本） */
async function doImport(): Promise<void> {
  if (bundleBusy.value) return
  bundleBusy.value = true
  bundleMsg.value = ''
  bundleErr.value = ''
  try {
    const chosen = await pickOpenPath()
    if (!chosen) {
      bundleMsg.value = '已取消导入'
      return
    }
    const r = await api.importBundle(chosen, 'merge')
    if (!r.success || !r.data) {
      bundleErr.value = r.error ?? '导入失败'
      return
    }
    const d = r.data
    bundleMsg.value = `导入完成：新增 ${d.articlesAdded} 篇，跳过 ${d.articlesSkipped} 篇，正文 ${d.bodyFiles} 个，离线图 ${d.assetFiles} 张`
    await refreshCollections()
  } finally {
    bundleBusy.value = false
  }
}

// ───────────────── 本地笔记（个人笔记统一进书架） ─────────────────

const noteOpen = ref(false)
const noteTitle = ref('')
const noteBody = ref('')
const noteErr = ref('')

function openNote(): void {
  noteOpen.value = true
  noteTitle.value = ''
  noteBody.value = ''
  noteErr.value = ''
}

async function saveNote(): Promise<void> {
  const body = noteBody.value.trim()
  if (!body) {
    noteErr.value = '笔记内容为空'
    return
  }
  noteErr.value = ''
  const r = await api.addNote(noteTitle.value.trim() || '未命名笔记', body)
  if (!r.success) {
    noteErr.value = r.error ?? '保存笔记失败'
    return
  }
  noteOpen.value = false
  noteTitle.value = ''
  noteBody.value = ''
  await loadAllArticles()
  await refreshCollections()
}

// ───────────────── 剪贴板一键采集（对标浏览器扩展的本地替代） ─────────────────

const clipMsg = ref('')

async function pasteFromClipboard(): Promise<void> {
  clipMsg.value = ''
  try {
    const text = await navigator.clipboard.readText()
    const m = text.match(/https?:\/\/\S+/)
    if (!m) {
      clipMsg.value = '剪贴板里没有找到链接'
      return
    }
    captureUrl.value = m[0]
    clipMsg.value = '已从剪贴板取到链接，回车即可收藏'
  } catch {
    clipMsg.value = '读取剪贴板失败（可能未授权），请手动粘贴链接'
  }
}

// ───────────────── 标签（对标 Cubox / 印象笔记） ─────────────────

const allArticles = ref<Article[]>([])
const activeTag = ref('')

/** 全部文章的标签聚合（按篇数倒序） */
const allTags = computed(() => {
  const map = new Map<string, number>()
  for (const a of allArticles.value) {
    for (const t of a.tags ?? []) map.set(t, (map.get(t) ?? 0) + 1)
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
})

async function loadAllArticles(): Promise<void> {
  const r = await api.listArticles({ scope: 'all' })
  allArticles.value = r.success && r.data ? r.data : []
}

/** 点标签 → 在「全部文章」视图里按该标签筛选（再点一次取消） */
function filterByTag(t: string): void {
  activeTag.value = activeTag.value === t ? '' : t
  const all = collections.value.find((c) => c.kind === 'all')
  if (all) {
    readingArticle.value = null
    selectedId.value = all.id
  }
}

// ───────────────── 下钻 ─────────────────
function openCollection(c: Collection): void {
  readingArticle.value = null
  selectedId.value = c.id
}

function backToShelf(): void {
  readingArticle.value = null
  selectedId.value = null
}

function openArticle(a: Article): void {
  readingArticle.value = a
  // 上/下篇依据：当前文集内按 sort_order 排好的文章列表
  const cid = selectedId.value
  if (!cid) {
    readingSiblings.value = []
    return
  }
  void api
    .listArticles({ scope: 'collection', collectionId: cid, sort: 'custom' })
    .then((r) => {
      readingSiblings.value = r.success && r.data ? r.data : []
    })
}

// ───────────────── 视觉辅助 ─────────────────

/** 无封面时按标题派生确定性渐变 + 首字（与既有 ShelfGridPanel 同思路） */
function coverStyle(title: string, spineColor: string): Record<string, string> {
  if (spineColor) {
    return { background: `linear-gradient(135deg, ${spineColor}, rgba(0,0,0,0.55))` }
  }
  let h = 0
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) >>> 0
  const hue = h % 360
  return { background: `linear-gradient(135deg, hsl(${hue} 30% 36%), hsl(${(hue + 42) % 360} 28% 22%))` }
}

function initials(title: string): string {
  const t = title.trim()
  if (!t) return '集'
  return t.slice(0, 2)
}
</script>

<template>
  <section class="asp" aria-label="文章书架">
    <!-- ========== 二级视图切换条（T13-05 · 书架 ↔ 订阅源） ========== -->
    <div class="asp-views" role="tablist" aria-label="藏书阁视图">
      <button
        class="asp-view-tab"
        :class="{ on: shelfView === 'shelf' }"
        type="button"
        role="tab"
        :aria-selected="shelfView === 'shelf'"
        @click="shelfView = 'shelf'"
      >📚 书架</button>
      <button
        class="asp-view-tab"
        :class="{ on: shelfView === 'feeds' }"
        type="button"
        role="tab"
        :aria-selected="shelfView === 'feeds'"
        @click="shelfView = 'feeds'"
      >
        📡 订阅源<em v-if="feedUnread > 0" class="asp-view-badge">{{ feedUnread }}</em>
      </button>
    </div>

    <!-- ========== 订阅源二级视图 ========== -->
    <FeedPanel v-if="shelfView === 'feeds'" />

    <!-- ========== 书架层 ========== -->
    <template v-else-if="!selected">
      <!-- 采集入口：粘贴公众号文章 / 网页链接 -->
      <div class="asp-capture">
        <input
          v-model="captureUrl"
          class="asp-input"
          type="url"
          placeholder="粘贴公众号文章或网页链接，回车收藏"
          aria-label="采集链接"
          @keyup.enter="doCapture"
        />
        <button class="asp-capture-btn" type="button" :disabled="capturing" @click="doCapture">
          {{ capturing ? '抓取中…' : '收藏这篇' }}
        </button>
        <button
          class="asp-capture-btn"
          type="button"
          title="从剪贴板取链接（对标浏览器扩展的一键收藏）"
          @click="pasteFromClipboard"
        >
          📋 剪贴板
        </button>
      </div>
      <p v-if="captureMsg" class="asp-msg">{{ captureMsg }}</p>
      <p v-if="clipMsg" class="asp-msg">{{ clipMsg }}</p>
      <p v-if="captureErr" class="asp-error">{{ captureErr }}</p>

      <div class="asp-tools">
        <div class="asp-stats">
          <span class="asp-stat">共 {{ userCollections.length }} 本文集</span>
        </div>
        <div class="asp-tools-right">
          <input
            v-model="searchKeyword"
            class="asp-input asp-input--search"
            type="search"
            placeholder="检索标题 / 作者 / 摘要"
            aria-label="检索文章"
            @keyup.enter="doSearch"
          />
          <button class="asp-act" type="button" :disabled="searching" @click="doSearch">
            {{ searching ? '检索中…' : '检索' }}
          </button>
          <button class="asp-note-btn" type="button" title="写一条本地笔记" @click="openNote">
            ✎ 写笔记
          </button>
          <button class="asp-new" type="button" @click="startCreate">＋ 新建文集</button>
        </div>
      </div>

      <!-- 标签栏：点标签在「全部文章」里筛选（对标 Cubox / 印象笔记的标签体系） -->
      <div v-if="allTags.length" class="asp-tagbar">
        <span class="asp-tagbar-label">标签</span>
        <button
          v-for="[t, n] in allTags"
          :key="t"
          class="asp-tagbar-chip"
          :class="{ on: activeTag === t }"
          type="button"
          @click="filterByTag(t)"
        >{{ t }}<em>{{ n }}</em></button>
      </div>

      <!-- 本地笔记录入（个人笔记也进书架） -->
      <div v-if="noteOpen" class="asp-note">
        <input
          v-model="noteTitle"
          class="asp-input asp-input--title"
          type="text"
          placeholder="笔记标题（可空）"
          aria-label="笔记标题"
        />
        <textarea
          v-model="noteBody"
          class="asp-textarea"
          rows="6"
          placeholder="写点什么…（支持 Markdown）"
          aria-label="笔记正文"
        />
        <p v-if="noteErr" class="asp-error">{{ noteErr }}</p>
        <div class="asp-create-actions">
          <button class="asp-act asp-act--primary" type="button" @click="saveNote">存下</button>
          <button class="asp-act" type="button" @click="noteOpen = false">取消</button>
        </div>
      </div>

      <!-- 导入导出 -->
      <div class="asp-bundle">
        <button class="asp-act" type="button" :disabled="bundleBusy" @click="doExport">
          导出书库
        </button>
        <button class="asp-act" type="button" :disabled="bundleBusy" @click="doImport">
          导入书库
        </button>
        <button class="asp-act" type="button" :disabled="mdBusy" @click="doExportMarkdown">
          导出 Markdown
        </button>
        <span v-if="bundleMsg" class="asp-msg">{{ bundleMsg }}</span>
        <span v-if="bundleErr" class="asp-error">{{ bundleErr }}</span>
        <span v-if="mdMsg" class="asp-msg">{{ mdMsg }}</span>
        <span v-if="mdErr" class="asp-error">{{ mdErr }}</span>
      </div>

      <!-- 检索结果 -->
      <div v-if="searchHits.length" class="asp-hits">
        <p class="asp-hits-head">命中 {{ searchHits.length }} 篇</p>
        <button
          v-for="h in searchHits"
          :key="h.articleId"
          class="asp-hit"
          type="button"
          @click="openSearchHit(h)"
        >
          <span class="asp-hit-title"><template
            v-for="(p, i) in highlightParts(h.title, searchKeyword)"
            :key="i"
          ><mark v-if="p.hit" class="asp-hit-mark">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
          <span class="asp-hit-snippet"><template
            v-for="(p, i) in highlightParts(h.snippet, searchKeyword)"
            :key="i"
          ><mark v-if="p.hit" class="asp-hit-mark">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        </button>
      </div>
      <p v-if="searchMsg" class="asp-msg">{{ searchMsg }}</p>

      <p v-if="error" class="asp-error">{{ error }}</p>

      <!-- 内置容器 + 订阅源入口（PRD §E-1：第三枚 chip 同样可切视图） -->
      <div v-if="builtinCollections.length || feedUnread > 0" class="asp-builtin">
        <button
          v-for="c in builtinCollections"
          :key="c.id"
          class="asp-chip"
          type="button"
          @click="openCollection(c)"
        >
          {{ c.kind === 'inbox' ? '📥 收件箱' : '📚 全部文章' }}
        </button>
        <button
          class="asp-chip asp-chip--feeds"
          type="button"
          title="查看订阅源"
          @click="shelfView = 'feeds'"
        >
          📡 订阅源<em v-if="feedUnread > 0">{{ feedUnread }}</em>
        </button>
      </div>

      <!-- 新建表单 -->
      <div v-if="creating" class="asp-create">
        <input
          v-model="draftTitle"
          class="asp-input asp-input--title"
          type="text"
          placeholder="文集名，如「设计随笔」"
          aria-label="文集名"
        />
        <input
          v-model="draftSubtitle"
          class="asp-input asp-input--sub"
          type="text"
          placeholder="副标题（可空）"
          aria-label="副标题"
        />
        <div class="asp-colors">
          <button
            v-for="c in SPINE_COLORS"
            :key="c"
            class="asp-color"
            :class="{ on: draftColor === c }"
            type="button"
            :style="{ background: c }"
            :aria-label="`书脊色 ${c}`"
            @click="draftColor = c"
          />
        </div>
        <div class="asp-create-actions">
          <button class="asp-act asp-act--primary" type="button" @click="submitCreate">建好</button>
          <button class="asp-act" type="button" @click="cancelCreate">取消</button>
        </div>
      </div>

      <!-- 空态：复用共享 EmptyState -->
      <EmptyState
        v-if="!loading && !userCollections.length && !creating"
        icon="📚"
        title="书架还空着。"
        hint="新建一本文集，把收藏的文章归架成册"
        cta-label="新建文集"
        :glow="false"
        @cta="startCreate"
      />

      <div v-else class="asp-grid">
        <article
          v-for="(c, i) in userCollections"
          :key="c.id"
          class="asp-card"
          :class="{ 'is-over': overIndex === i, 'is-dragging': dragIndex === i }"
          draggable="true"
          @dragstart="onDragStart(i, $event)"
          @dragover="onDragOver(i, $event)"
          @dragleave="onDragLeave"
          @drop="onDrop(i, $event)"
          @dragend="dragIndex = null; overIndex = null"
        >
          <button
            class="asp-cover"
            type="button"
            :title="`打开《${c.title}》`"
            @click="openCollection(c)"
          >
            <span class="asp-cover-ph" :style="coverStyle(c.title, c.spineColor)">
              {{ initials(c.title) }}
            </span>
            <span class="asp-count">{{ c.articleCount ?? 0 }} 篇</span>
          </button>
          <div class="asp-meta">
            <div class="asp-name" :title="c.title">{{ c.title }}</div>
            <div v-if="c.subtitle" class="asp-sub" :title="c.subtitle">{{ c.subtitle }}</div>
          </div>
          <div class="asp-actions">
            <template v-if="confirmDeleteId === c.id">
              <span class="asp-confirm-tip">原文保留，回到收件箱</span>
              <button class="asp-act asp-act--danger" type="button" @click="doDelete(c)">确认删除</button>
              <button class="asp-act" type="button" @click="cancelDelete">取消</button>
            </template>
            <template v-else>
              <span class="asp-handle" title="拖拽排序">⠿</span>
              <button class="asp-act asp-act--danger" type="button" @click="askDelete(c.id)">删除</button>
            </template>
          </div>
        </article>
      </div>
    </template>

    <!-- ========== 文集内层 ========== -->
    <ArticleCollectionPanel
      v-else
      :collection-id="selected.id"
      :collection-title="selected.title"
      :scope="selected.kind === 'inbox' ? 'inbox' : selected.kind === 'all' ? 'all' : 'collection'"
      :tag-filter="activeTag"
      @back="backToShelf"
      @open-article="openArticle"
    />

    <!-- ========== 阅读层 ========== -->
    <ArticleReaderPanel
      v-if="readingArticle"
      :article="readingArticle"
      :collection-id="selected && selected.kind === 'collection' ? selected.id : null"
      :siblings="readingSiblings"
      @close="readingArticle = null"
      @open-article="openArticle"
    />
  </section>
</template>

<style scoped>
.asp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

/* 标签栏 */
.asp-tagbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  padding-top: var(--hf-s-xs);
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
}

.asp-tagbar-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.75);
}

.asp-tagbar-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.9);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: 0 5px;
  border-radius: var(--hf-r-xs);
  cursor: pointer;
}

.asp-tagbar-chip em {
  font-style: normal;
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}

.asp-tagbar-chip.on {
  background: rgba(var(--accent-rgb), 0.25);
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text);
}

/* 笔记面板 */
.asp-note {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

.asp-textarea {
  width: 100%;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  line-height: 1.6;
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
  resize: vertical;
}

.asp-textarea:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.85);
}

.asp-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
}

.asp-capture {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.asp-capture .asp-input {
  flex: 1;
}

.asp-msg {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.9);
}

.asp-stats {
  display: flex;
  gap: var(--hf-s-sm);
}

.asp-tools-right {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  justify-content: flex-end;
}

.asp-input--search {
  width: 180px;
}

.asp-bundle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.asp-hits {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

.asp-hits-head {
  margin: 0 0 var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.asp-hit {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  text-align: left;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: 1px solid transparent;
  border-radius: var(--hf-r-xs);
  background: transparent;
  cursor: pointer;
  font-family: inherit;
}

.asp-hit:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.35);
}

.asp-hit-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.92);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asp-hit-snippet {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asp-stat {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
}

.asp-new,
.asp-note-btn,
.asp-capture-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  white-space: nowrap;
}

.asp-new:hover,
.asp-note-btn:hover,
.asp-capture-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.asp-capture-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.asp-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #c46a5a;
}

.asp-builtin {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.asp-chip {
  border: 1px dashed rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
}

.asp-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text);
}

/* ---------- 二级视图切换条（T13-05） ---------- */

.asp-views {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}

.asp-view-tab {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  border: 1px solid transparent;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.7);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
}

.asp-view-tab:hover {
  color: var(--accent-text);
}

/* 选中态：实线描边 + 主色文字（与既有 asp-chip 的虚线描边区分） */
.asp-view-tab.on {
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
}

/* 未读徽标 */
.asp-view-badge {
  font-style: normal;
  font-size: var(--hf-f-xs);
  min-width: 1.4em;
  padding: 0 0.35em;
  border-radius: 999px;
  background: rgba(var(--accent-rgb), 0.22);
  color: var(--accent-text);
  text-align: center;
}

/* 订阅源 chip 的徽标 */
.asp-chip--feeds em {
  font-style: normal;
  margin-left: 0.35em;
  font-size: var(--hf-f-xs);
  opacity: 0.8;
}

.asp-create {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

.asp-input {
  width: 100%;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
  font-family: inherit;
}

.asp-input:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.85);
}

.asp-colors {
  display: flex;
  gap: var(--hf-s-xxs);
}

.asp-color {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  cursor: pointer;
  padding: 0;
}

.asp-color.on {
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.85);
}

.asp-create-actions {
  display: flex;
  gap: var(--hf-s-xs);
}

.asp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: var(--hf-s-md);
}

.asp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: border-color var(--hf-motion-md), transform var(--hf-motion-sm);
}

.asp-card:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  transform: translateY(-2px);
}

.asp-card.is-over {
  border-color: rgba(var(--accent-rgb), 0.85);
  border-style: dashed;
}

.asp-card.is-dragging {
  opacity: 0.45;
}

.asp-cover {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  padding: 0;
  border: none;
  border-radius: var(--hf-r-sm);
  overflow: hidden;
  cursor: pointer;
  background: var(--hf-overlay-black-8);
}

.asp-cover-ph {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-white-rgb), 0.82);
  letter-spacing: 2px;
}

.asp-count {
  position: absolute;
  right: var(--hf-s-xs);
  bottom: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  font-variant-numeric: tabular-nums;
  color: rgba(var(--hf-ink-white-rgb), 0.9);
  background: rgba(0, 0, 0, 0.35);
  padding: 1px 4px;
  border-radius: var(--hf-r-xs);
}

.asp-meta {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.asp-name {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.9);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asp-sub {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.4);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asp-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
}

.asp-handle {
  cursor: grab;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.35);
  line-height: 1;
}

.asp-confirm-tip {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  white-space: nowrap;
}

.asp-act {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  white-space: nowrap;
}

.asp-act:hover {
  background: rgba(var(--accent-rgb), 0.12);
}

.asp-act--primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.asp-act--danger {
  border-color: rgba(196, 106, 90, 0.4);
  color: #c46a5a;
}

.asp-act--danger:hover {
  background: rgba(196, 106, 90, 0.14);
}

@media (max-width: 480px) {
  .asp-grid {
    grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
    gap: var(--hf-s-sm);
  }
}

/* 检索命中词高亮（片段渲染的 <mark>，由 Vue 自动转义，scoped 直接生效） */
.asp-hit-mark {
  background: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text);
  border-radius: var(--hf-r-xs);
  padding: 0 0.12em;
  font-weight: var(--hf-fw-medium);
}
</style>
