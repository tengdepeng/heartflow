<!--
  书架式文章收藏 · 阅读层（T07）
  渲染抓取后落盘的 Markdown（离线可读），图片走 asset 协议本地化，
  右上角提供「归架 / 移出本书」，底部按当前文集 sort_order 提供上/下篇。
  说明：既有 ImmersiveReaderPanel 的入参是纯文本段落数组（EPUB 专用引擎），
  直接喂 Markdown 会丢失图片与行内格式，故此处自建轻量阅读面，
  主题/字号阶梯沿用其取值区间，划线与 TTS 复用列为 P1。
-->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { renderMarkdown, resolveHtmlAssets } from '../../engine/library/markdown'
import { useArticleShelf } from '../../engine/library/useArticleShelf'
import * as api from '../../engine/library/api'
import type { Article } from '../../engine/library/types'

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
const fontSize = ref(16)
const theme = ref<'warm' | 'ink' | 'indigo' | 'night'>('warm')

const THEMES: Array<{ key: 'warm' | 'ink' | 'indigo' | 'night'; label: string }> = [
  { key: 'warm', label: '暖褐' },
  { key: 'ink', label: '墨绿' },
  { key: 'indigo', label: '靛蓝' },
  { key: 'night', label: '雪夜' },
]

async function loadContent(a: Article): Promise<void> {
  loadError.value = ''
  rawMd.value = ''
  html.value = ''
  if (!a.contentMdPath) {
    // 未抓取正文时退回摘要，保证阅读层不空白
    html.value = renderMarkdown(a.excerpt || '_（这篇文章还没有正文）_')
    await resolveAssets()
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
}

/** 把渲染结果里的相对图片路径改写为可加载的本地 asset URL */
async function resolveAssets(): Promise<void> {
  html.value = await resolveHtmlAssets(html.value)
}

onMounted(() => {
  void loadContent(props.article)
})

watch(
  () => props.article.id,
  () => {
    void loadContent(props.article)
  },
)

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

    <p v-if="loadError" class="arp-error">{{ loadError }}</p>

    <article class="arp-body" :style="{ fontSize: `${fontSize}px` }">
      <!-- eslint-disable-next-line vue/no-v-html -- 渲染层已做 HTML 转义与协议白名单（markdown.ts） -->
      <div class="arp-content" v-html="html" />
      <p v-if="!html" class="arp-empty">正在载入正文…</p>
    </article>

    <div class="arp-foot">
      <div class="arp-nav">
        <button class="arp-btn" type="button" :disabled="!prevArticle" @click="prevArticle && emit('open-article', prevArticle)">
          ← 上一篇
        </button>
        <span class="arp-pos" v-if="siblingIndex >= 0">{{ siblingIndex + 1 }} / {{ (siblings ?? []).length }}</span>
        <button class="arp-btn" type="button" :disabled="!nextArticle" @click="nextArticle && emit('open-article', nextArticle)">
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

.arp-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #c46a5a;
}

.arp-body {
  max-height: 58vh;
  overflow-y: auto;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  line-height: 1.8;
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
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

.arp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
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
</style>
