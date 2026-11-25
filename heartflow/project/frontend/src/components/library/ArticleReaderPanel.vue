<!--
  书架式文章收藏 · 阅读层（T07 + 阅读增量：TTS 朗读 + 划线/想法）
  - 正文：渲染抓取后落盘的 Markdown（离线可读），图片走 asset 协议本地化
  - 归架：attach / detach 当前文集；上/下篇按当前文集 sort_order
  - TTS：复用既有 modules/reading/tts.ts（Web Speech，本地不外发），进度写回 articles.progress
  - 划线：选中文本 → 选色/写想法 → 存 article_annotations（SQLite）→ 回放高亮
    锚点为「渲染后可见文本字符偏移 + 引文双重校验」，正文变了对不上就跳过不硬套
  说明：既有 ImmersiveReaderPanel 的入参是纯文本段落数组（EPUB 专用引擎），
  直接喂 Markdown 会丢失图片与行内格式，故此处自建轻量阅读面。
-->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { markdownToText, renderMarkdown, resolveHtmlAssets } from '../../engine/library/markdown'
import {
  applyHighlights,
  applyLiveHighlight,
  clearLiveHighlight,
  currentSelectionOffsets,
  locateText,
  type HighlightTarget,
} from '../../engine/library/highlight'
import { useArticleShelf } from '../../engine/library/useArticleShelf'
import { useReadingTts } from '../../modules/reading/tts'
import * as api from '../../engine/library/api'
import type { Article, ArticleAnnotation, RelatedArticle } from '../../engine/library/types'

const props = defineProps<{
  article: Article
  collectionId?: string | null
  siblings?: Article[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'open-article', article: Article): void
}>()

const { collections } = useArticleShelf()

/** 可归架的目标文集（用户自建文集） */
const targetCollections = computed(() => collections.value.filter((c) => c.kind === 'collection'))

const rawMd = ref('')
const html = ref('')
const loadError = ref('')
const retryBusy = ref(false)
const retryError = ref('')
const fontSize = ref(16)
const theme = ref<'warm' | 'ink' | 'indigo' | 'night'>('warm')

const THEMES: Array<{ key: 'warm' | 'ink' | 'indigo' | 'night'; label: string }> = [
  { key: 'warm', label: '暖褐' },
  { key: 'ink', label: '墨绿' },
  { key: 'indigo', label: '靛蓝' },
  { key: 'night', label: '雪夜' },
]

/** 划线配色（与项目既有划线色一致：暖黄/暖橙/薄荷/天蓝/粉） */
const HL_COLORS: Array<{ key: string; label: string }> = [
  { key: 'mark', label: '暖黄' },
  { key: 'orange', label: '暖橙' },
  { key: 'mint', label: '薄荷' },
  { key: 'sky', label: '天蓝' },
  { key: 'rose', label: '粉' },
]

const contentEl = ref<HTMLElement | null>(null)
const annotations = ref<ArticleAnnotation[]>([])
const annoError = ref('')
const annoWarn = ref('')
/** 待保存的选区 */
const pending = ref<{ start: number; end: number; text: string } | null>(null)
/** 选区浮层位置（视口坐标，fixed 定位） */
const pendingPos = ref({ x: 0, y: 0 })
const noteDraft = ref('')
const editingAnnoId = ref<string | null>(null)
const editingNote = ref('')

const tts = useReadingTts()
const plainText = ref('')
const ttsSupported = tts.supported

async function loadContent(a: Article): Promise<void> {
  loadError.value = ''
  rawMd.value = ''
  html.value = ''
  pending.value = null
  annotations.value = []
  annoWarn.value = ''
  annoError.value = ''
  tts.stop()
  if (!a.contentMdPath) {
    // 未抓取正文时退回摘要，保证阅读层不空白
    html.value = renderMarkdown(a.excerpt || '_（这篇文章还没有正文）_')
    await resolveAssets()
    await loadPlainText(a)
    await refreshHighlights()
    return
  }
  const r = await api.readMarkdown(a.contentMdPath)
  if (!r.success || r.data == null) {
    loadError.value = r.error ?? '读取正文失败'
    html.value = renderMarkdown(a.excerpt || '')
  } else {
    rawMd.value = r.data
    html.value = renderMarkdown(r.data)
  }
  await resolveAssets()
  await loadPlainText(a)
  await loadAnnotations()
  await refreshHighlights()
  await loadRelated()
}

/** 「仅摘要」条目：回源重抓全文，成功后同步本地来源标记并刷新正文 */
async function retryFetchFullText(): Promise<void> {
  if (retryBusy.value) return
  retryBusy.value = true
  retryError.value = ''
  try {
    const res = await api.retryFetch(props.article.id)
    if (!res.success || !res.data) {
      retryError.value = res.error ?? '重新抓取失败'
      return
    }
    // 后端 fetch_and_store 已把 feed_items.content_source 同步为 fetched；
    // 这里改同一个 article 对象，返回列表后角标也会立即消失。
    props.article.contentSource = 'fetched'
    await loadContent(props.article)
  } catch (e) {
    retryError.value = e instanceof Error ? e.message : String(e)
  } finally {
    retryBusy.value = false
  }
}

/** 把渲染结果里的相对图片地址改写为可加载的本地 asset URL */
async function resolveAssets(): Promise<void> {
  html.value = await resolveHtmlAssets(html.value)
}

/** 朗读用的纯文本（优先取落盘的 txt，退回 Markdown 抽纯文本） */
async function loadPlainText(a: Article): Promise<void> {
  plainText.value = ''
  if (a.contentTextPath) {
    const r = await api.readTextFile(a.contentTextPath)
    if (r.success && r.data) {
      plainText.value = r.data
      return
    }
  }
  plainText.value = markdownToText(rawMd.value)
}

// ───────────────── 相似文章推荐 ─────────────────

const related = ref<RelatedArticle[]>([])
const relatedBusy = ref(false)
const relatedError = ref('')

async function loadRelated(): Promise<void> {
  related.value = []
  relatedError.value = ''
  relatedBusy.value = true
  try {
    const r = await api.relatedArticles(props.article.id, 6)
    if (r.success && r.data) {
      related.value = r.data
    } else if (!r.success) {
      relatedError.value = r.error ?? '相关阅读加载失败'
    }
  } finally {
    relatedBusy.value = false
  }
}

// ───────────────── 划线 / 想法 ─────────────────

async function loadAnnotations(): Promise<void> {
  const r = await api.listAnnotations(props.article.id)
  if (r.success && r.data) {
    annotations.value = r.data
  } else {
    annotations.value = []
  }
}

/** 把已存的划线回放到正文上 */
async function refreshHighlights(): Promise<void> {
  await nextTick()
  const el = contentEl.value
  if (!el) return
  // 朗读文本 = 渲染后的可见文本（与画面一致，句块因此是渲染文本的子串）
  renderedText.value = el.textContent ?? ''
  const targets: HighlightTarget[] = annotations.value.map((a) => ({
    id: a.id,
    startOffset: a.startOffset,
    endOffset: a.endOffset,
    quotedText: a.quotedText,
    color: a.color,
  }))
  const res = applyHighlights(el, targets)
  annoWarn.value = res.skipped > 0 ? `${res.skipped} 条划线与当前正文对不上，未显示` : ''
}

/** 鼠标抬起时捕获选区（等浏览器更新完选区再取） */
function onContentMouseUp(): void {
  window.setTimeout(() => {
    const el = contentEl.value
    if (!el) return
    const sel = typeof window !== 'undefined' ? window.getSelection() : null
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      pending.value = null
      return
    }
    const off = currentSelectionOffsets(el)
    if (!off) {
      pending.value = null
      return
    }
    pending.value = off
    noteDraft.value = ''
    try {
      const rect = sel.getRangeAt(0).getBoundingClientRect()
      pendingPos.value = { x: rect.left + rect.width / 2, y: rect.top }
    } catch {
      pendingPos.value = { x: 0, y: 0 }
    }
  }, 0)
}

async function saveHighlight(color: string): Promise<void> {
  const p = pending.value
  if (!p) return
  annoError.value = ''
  const r = await api.addAnnotation({
    articleId: props.article.id,
    startOffset: p.start,
    endOffset: p.end,
    quotedText: p.text,
    color,
    note: noteDraft.value.trim(),
  })
  if (!r.success) {
    annoError.value = r.error ?? '保存划线失败'
    return
  }
  pending.value = null
  noteDraft.value = ''
  await loadAnnotations()
  await refreshHighlights()
}

async function removeHighlight(id: string): Promise<void> {
  annoError.value = ''
  const r = await api.deleteAnnotation(id)
  if (!r.success) {
    annoError.value = r.error ?? '删除划线失败'
    return
  }
  await loadAnnotations()
  await refreshHighlights()
}

function startEditNote(a: ArticleAnnotation): void {
  editingAnnoId.value = a.id
  editingNote.value = a.note
}

async function saveNote(a: ArticleAnnotation): Promise<void> {
  const r = await api.updateAnnotation(a.id, { note: editingNote.value })
  if (!r.success) {
    annoError.value = r.error ?? '保存想法失败'
    return
  }
  editingAnnoId.value = null
  editingNote.value = ''
  await loadAnnotations()
}

/** 点击划线条目 → 滚动到正文对应位置 */
function scrollToHighlight(a: ArticleAnnotation): void {
  const el = contentEl.value
  if (!el) return
  const mark = el.querySelector(`mark[data-anno-id="${a.id}"]`)
  if (mark && typeof (mark as HTMLElement).scrollIntoView === 'function') {
    ;(mark as HTMLElement).scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
}

// ───────────────── TTS 朗读 + 跟读高亮 ─────────────────

/** 上次写回进度的句块下标（避免每块都写库） */
let lastSavedChunk = -1

/** 渲染后的可见文本（喂给 TTS，保证朗读内容与所见完全一致） */
const renderedText = ref('')
/** 跟读游标：记录已朗读到的文本位置，避免重复定位同一句 */
const liveCursor = ref(0)

/** 朗读文本：优先渲染文本（与画面一致），无正文时退回纯文本 */
function readAloudText(): string {
  return renderedText.value.trim() || plainText.value.trim()
}

/** 跟读高亮：把当前朗读句块在正文里标出来并滚动到视野中央 */
function syncLiveHighlight(): void {
  const el = contentEl.value
  if (!el) return
  if (tts.state.value === 'idle') {
    clearLiveHighlight(el)
    liveCursor.value = 0
    return
  }
  if (tts.state.value !== 'playing') return
  const idx = tts.progress.value.index
  const chunk = tts.sentences.value[idx]
  if (!chunk) return
  const found = locateText(el, chunk, liveCursor.value)
  if (!found) return
  if (!applyLiveHighlight(el, found.start, found.end)) return
  liveCursor.value = found.end
  const mark = el.querySelector('mark[data-live="1"]') as HTMLElement | null
  if (mark && typeof mark.scrollIntoView === 'function') {
    mark.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
}

watch(
  () => tts.progress.value.index,
  (idx) => {
    const total = tts.progress.value.total
    if (!total) return
    if (idx - lastSavedChunk >= 10 || idx >= total) {
      lastSavedChunk = idx
      void api.updateArticle(props.article.id, {
        progress: Math.min(1, idx / total),
        readStatus: 'reading',
      })
    }
    syncLiveHighlight()
  },
)

watch(
  () => tts.state.value,
  () => {
    if (tts.state.value === 'idle') liveCursor.value = 0
    syncLiveHighlight()
  },
)

function toggleSpeak(): void {
  if (tts.state.value === 'playing') {
    tts.pause()
    return
  }
  if (tts.state.value === 'paused') {
    tts.resume()
    return
  }
  const text = readAloudText()
  if (!text) return
  liveCursor.value = 0
  tts.speak(text)
}

function stopSpeak(): void {
  tts.stop()
  lastSavedChunk = -1
  void api.updateArticle(props.article.id, { readStatus: 'read', progress: 1 })
}

const RATES = [0.8, 1, 1.2, 1.5] as const

function cycleRate(): void {
  const cur = tts.rate.value
  const i = RATES.indexOf(cur as (typeof RATES)[number])
  tts.setRate(RATES[(i + 1) % RATES.length])
}

// ───────────────── 上/下篇 ─────────────────

const siblingIndex = computed(() =>
  (props.siblings ?? []).findIndex((s) => s.id === props.article.id),
)
const prevArticle = computed(() => {
  const list = props.siblings ?? []
  const i = siblingIndex.value
  return i > 0 ? list[i - 1] : null
})
const nextArticle = computed(() => {
  const list = props.siblings ?? []
  const i = siblingIndex.value
  return i >= 0 && i < list.length - 1 ? list[i + 1] : null
})

// ───────────────── 归架 / 移出 ─────────────────

const copyTarget = ref('')

async function copyTo(): Promise<void> {
  const target = copyTarget.value
  if (!target) return
  await api.copyArticleTo(props.article.id, target)
  copyTarget.value = ''
}

async function detachFromCurrent(): Promise<void> {
  if (!props.collectionId) return
  await api.detachArticle(props.article.id, props.collectionId)
  emit('close')
}

async function markRead(): Promise<void> {
  await api.updateArticle(props.article.id, { readStatus: 'read', progress: 1 })
}

function bigger(): void {
  fontSize.value = Math.min(26, fontSize.value + 1)
}

function smaller(): void {
  fontSize.value = Math.max(14, fontSize.value - 1)
}

onMounted(() => {
  void loadContent(props.article)
})

watch(
  () => props.article.id,
  () => {
    retryError.value = ''
    void loadContent(props.article)
  },
)

onBeforeUnmount(() => {
  tts.stop()
})
</script>

<template>
  <section class="arp" :data-theme="theme" aria-label="文章阅读">
    <div class="arp-bar">
      <button class="arp-btn" type="button" title="关闭阅读" @click="emit('close')">✕ 返回</button>
      <div class="arp-title" :title="article.title">{{ article.title || '（无标题）' }}</div>
      <div class="arp-tools">
        <button class="arp-btn" type="button" title="缩小字号" @click="smaller">A−</button>
        <button class="arp-btn" type="button" title="放大字号" @click="bigger">A＋</button>
        <button
          v-for="t in THEMES"
          :key="t.key"
          class="arp-theme"
          :class="{ on: theme === t.key }"
          type="button"
          @click="theme = t.key"
        >{{ t.label }}</button>
      </div>
    </div>

    <!-- 朗读条 -->
    <div v-if="ttsSupported" class="arp-tts">
      <button class="arp-btn arp-btn--tts" type="button" @click="toggleSpeak">
        {{
          tts.state.value === 'playing'
            ? '⏸ 暂停'
            : tts.state.value === 'paused'
              ? '▶ 继续'
              : '▶ 朗读'
        }}
      </button>
      <button class="arp-btn" type="button" title="停止" @click="stopSpeak">⏹</button>
      <button class="arp-btn" type="button" title="切换语速" @click="cycleRate">
        {{ tts.rate.value }}×
      </button>
      <span class="arp-tts-pos">
        {{
          tts.progress.value.total
            ? `${tts.progress.value.index}/${tts.progress.value.total}`
            : '未开始'
        }}
      </span>
    </div>

    <p v-if="loadError" class="arp-error">{{ loadError }}</p>
    <p v-if="annoError" class="arp-error">{{ annoError }}</p>
    <p v-if="annoWarn" class="arp-warn">{{ annoWarn }}</p>

    <!-- C5 ③：仅摘要条目提示 + 回源重抓入口 -->
    <div v-if="article.contentSource === 'feed_summary'" class="arp-summary-notice">
      <span class="arp-summary-text">源站抓取全文失败，当前为订阅源提供的摘要。</span>
      <button class="arp-btn" type="button" :disabled="retryBusy" @click="retryFetchFullText">
        {{ retryBusy ? '重新抓取中…' : '尝试重新抓取全文' }}
      </button>
      <span v-if="retryError" class="arp-summary-error">{{ retryError }}</span>
    </div>

    <article class="arp-body" :style="{ fontSize: `${fontSize}px` }">
      <!-- eslint-disable-next-line vue/no-v-html -- 渲染层已做 HTML 转义与协议白名单（markdown.ts） -->
      <div ref="contentEl" class="arp-content" @mouseup="onContentMouseUp" v-html="html" />
      <p v-if="!html" class="arp-empty">正在载入正文…</p>
    </article>

    <!-- 选区浮层：选色 + 写想法 -->
    <div
      v-if="pending"
      class="arp-pop"
      :style="{ left: `${pendingPos.x}px`, top: `${pendingPos.y}px` }"
    >
      <button
        v-for="c in HL_COLORS"
        :key="c.key"
        class="arp-pop-color"
        :class="`arp-pop-color--${c.key}`"
        type="button"
        :title="c.label"
        @mousedown.prevent
        @click="saveHighlight(c.key)"
      />
      <input
        v-model="noteDraft"
        class="arp-pop-input"
        type="text"
        placeholder="写想法（可空）"
        aria-label="划线想法"
        @keyup.enter="saveHighlight('mark')"
      />
      <button class="arp-btn" type="button" @click="pending = null">取消</button>
    </div>

    <!-- 划线清单 -->
    <div v-if="annotations.length" class="arp-annos">
      <div class="arp-annos-head">我的划线 · {{ annotations.length }}</div>
      <div
        v-for="a in annotations"
        :key="a.id"
        class="arp-anno"
        :class="`arp-anno--${a.color}`"
      >
        <button class="arp-anno-quote" type="button" title="定位到正文" @click="scrollToHighlight(a)">
          「{{ a.quotedText }}」
        </button>
        <div class="arp-anno-side">
          <input
            v-if="editingAnnoId === a.id"
            v-model="editingNote"
            class="arp-anno-input"
            type="text"
            placeholder="写想法…"
            aria-label="编辑想法"
            @keyup.enter="saveNote(a)"
          />
          <button
            v-else
            class="arp-anno-note"
            type="button"
            title="写想法"
            @click="startEditNote(a)"
          >{{ a.note || '＋写想法' }}</button>
          <button
            v-if="editingAnnoId === a.id"
            class="arp-anno-save"
            type="button"
            @click="saveNote(a)"
          >存</button>
          <button class="arp-anno-del" type="button" title="删除划线" @click="removeHighlight(a.id)">
            ✕
          </button>
        </div>
      </div>
    </div>

    <div class="arp-foot">
      <div class="arp-nav">
        <button
          class="arp-btn"
          type="button"
          :disabled="!prevArticle"
          @click="prevArticle && emit('open-article', prevArticle)"
        >
          ← 上一篇
        </button>
        <span class="arp-pos" v-if="siblingIndex >= 0">
          {{ siblingIndex + 1 }} / {{ (siblings ?? []).length }}
        </span>
        <button
          class="arp-btn"
          type="button"
          :disabled="!nextArticle"
          @click="nextArticle && emit('open-article', nextArticle)"
        >
          下一篇 →
        </button>
      </div>
      <div class="arp-ops">
        <button class="arp-btn" type="button" @click="markRead">标记已读</button>
        <select v-model="copyTarget" class="arp-select" aria-label="归架到其它文集">
          <option value="">归架到…</option>
          <option v-for="c in targetCollections" :key="c.id" :value="c.id">{{ c.title }}</option>
        </select>
        <button class="arp-btn" type="button" :disabled="!copyTarget" @click="copyTo">归架</button>
        <button
          v-if="collectionId"
          class="arp-btn arp-btn--danger"
          type="button"
          title="只移出本书，原文保留"
          @click="detachFromCurrent"
        >移出本书</button>
      </div>
    </div>
    <!-- 相似文章推荐 -->
    <div v-if="related.length || relatedBusy" class="arp-related">
      <div class="arp-related-head">相关阅读 · {{ related.length }}</div>
      <div v-if="relatedBusy" class="arp-related-loading">正在计算相似文章…</div>
      <ul v-else class="arp-related-list">
        <li v-for="r in related" :key="r.id" class="arp-related-item">
          <button
            class="arp-related-btn"
            type="button"
            :title="r.title"
            @click="emit('open-article', r)"
          >
            <span class="arp-related-title">{{ r.title || '（无标题）' }}</span>
            <span class="arp-related-score">{{ Math.round(r.score * 100) }}%</span>
          </button>
          <p v-if="r.excerpt" class="arp-related-excerpt">{{ r.excerpt }}</p>
        </li>
      </ul>
      <p v-if="relatedError" class="arp-error">{{ relatedError }}</p>
    </div>
  </section>
</template>

<style scoped>
.arp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--bg-card-rgb), 0.35);
  padding: var(--hf-s-md);
}

.arp-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.arp-title {
  flex: 1;
  min-width: 120px;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arp-tools {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
}

.arp-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.9);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  white-space: nowrap;
}

.arp-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.14);
}

.arp-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.arp-btn--danger {
  border-color: rgba(196, 106, 90, 0.45);
  color: #c46a5a;
}

.arp-btn--tts {
  border-color: rgba(var(--accent-rgb), 0.5);
  color: var(--accent-text);
}

.arp-theme {
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.7);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
}

.arp-theme.on {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.6);
}

.arp-tts {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
}

.arp-tts-pos {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.arp-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #c46a5a;
}

.arp-warn {
  margin: 0;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.arp-summary-notice {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--text-primary-rgb), 0.06);
}

.arp-summary-text {
  flex: 1;
  min-width: 160px;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.arp-summary-error {
  flex-basis: 100%;
  font-size: var(--hf-f-micro);
  color: #c46a5a;
}

.arp-body {
  max-height: 58vh;
  overflow-y: auto;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  line-height: 1.8;
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  position: relative;
}

.arp-content :deep(h1),
.arp-content :deep(h2),
.arp-content :deep(h3) {
  margin: 0.9em 0 0.5em;
  font-size: 1.25em;
  color: var(--accent-text);
}

.arp-content :deep(p) {
  margin: 0 0 0.9em;
}

.arp-content :deep(img) {
  max-width: 100%;
  border-radius: var(--hf-r-xs);
}

.arp-content :deep(blockquote) {
  margin: 0 0 0.9em;
  padding-left: var(--hf-s-sm);
  border-left: 2px solid rgba(var(--accent-rgb), 0.4);
  color: var(--text-secondary);
}

.arp-content :deep(pre) {
  overflow-x: auto;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-black-10);
}

.arp-content :deep(code) {
  font-family: var(--hf-font-mono, monospace);
  font-size: 0.9em;
}

/* 跟读高亮：当前正在朗读的句块 */
.arp-content :deep(mark.arp-hl-live) {
  background: rgba(var(--accent-rgb), 0.28);
  color: inherit;
  border-radius: 2px;
  box-shadow: 0 0 0 1px rgba(var(--accent-rgb), 0.45);
  padding: 0 1px;
}

/* 划线高亮（回放时由 highlight.ts 注入 <mark>） */
.arp-content :deep(mark.arp-hl) {
  background: rgba(196, 154, 90, 0.32);
  color: inherit;
  border-radius: 2px;
  padding: 0 1px;
}

.arp-content :deep(mark.arp-hl--orange) {
  background: rgba(196, 122, 74, 0.32);
}

.arp-content :deep(mark.arp-hl--mint) {
  background: rgba(110, 170, 140, 0.3);
}

.arp-content :deep(mark.arp-hl--sky) {
  background: rgba(110, 150, 200, 0.3);
}

.arp-content :deep(mark.arp-hl--rose) {
  background: rgba(200, 120, 140, 0.3);
}

.arp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* 选区浮层 */
.arp-pop {
  position: fixed;
  z-index: 40;
  transform: translate(-50%, -100%);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.96);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
}

.arp-pop-color {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.25);
  cursor: pointer;
  padding: 0;
  background: rgba(196, 154, 90, 0.85);
}

.arp-pop-color--orange {
  background: rgba(196, 122, 74, 0.85);
}

.arp-pop-color--mint {
  background: rgba(110, 170, 140, 0.85);
}

.arp-pop-color--sky {
  background: rgba(110, 150, 200, 0.85);
}

.arp-pop-color--rose {
  background: rgba(200, 120, 140, 0.85);
}

.arp-pop-input {
  width: 140px;
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
}

/* 划线清单 */
.arp-annos {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding-top: var(--hf-s-xs);
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
}

.arp-annos-head {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.arp-anno {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  border-left: 3px solid rgba(196, 154, 90, 0.6);
}

.arp-anno--orange {
  border-left-color: rgba(196, 122, 74, 0.6);
}

.arp-anno--mint {
  border-left-color: rgba(110, 170, 140, 0.6);
}

.arp-anno--sky {
  border-left-color: rgba(110, 150, 200, 0.6);
}

.arp-anno--rose {
  border-left-color: rgba(200, 120, 140, 0.6);
}

.arp-anno-quote {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  text-align: left;
  font-family: inherit;
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.78);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arp-anno-quote:hover {
  color: var(--accent-text);
}

.arp-anno-side {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
}

.arp-anno-note {
  border: none;
  background: transparent;
  font-family: inherit;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.8);
  cursor: pointer;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arp-anno-input {
  width: 160px;
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
}

.arp-anno-save,
.arp-anno-del {
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.8);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: 0 4px;
  border-radius: var(--hf-r-xs);
  cursor: pointer;
}

.arp-anno-del {
  border-color: rgba(196, 106, 90, 0.35);
  color: #c46a5a;
}

.arp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.arp-nav,
.arp-ops {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
}

.arp-pos {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.arp-select {
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
}

.arp-related {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
}

.arp-related-head {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.arp-related-loading {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.arp-related-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.arp-related-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.05);
}

.arp-related-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-xs);
  border: none;
  background: transparent;
  font-family: inherit;
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  cursor: pointer;
  text-align: left;
  padding: 0;
}

.arp-related-btn:hover {
  text-decoration: underline;
}

.arp-related-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arp-related-score {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.arp-related-excerpt {
  margin: 0;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
