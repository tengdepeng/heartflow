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
import UiIcon from '../ui/UiIcon.vue'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useArticleShelf } from '../../engine/library/useArticleShelf'
import { useReadingTts } from '../../modules/reading/tts'
import * as api from '../../engine/library/api'
import type { Article } from '../../engine/library/types'
import { useArticleReaderDocument } from './composables/use-article-reader-document'
import { useArticleReaderTts } from './composables/use-article-reader-tts'
import { useArticleReaderNav } from './composables/use-article-reader-nav'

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
const tts = useReadingTts()
const contentEl = ref<HTMLElement | null>(null)
const renderedText = ref('')

// ── 正文 / 划线 / 相关推荐（三簇合一避免循环注入） ──
const doc = useArticleReaderDocument({
  article: () => props.article,
  contentEl,
  renderedText,
  stopTts: () => tts.stop(),
  api,
})
const {
  html,
  loadError,
  retryBusy,
  retryError,
  annotations,
  annoError,
  annoWarn,
  pending,
  pendingPos,
  noteDraft,
  editingAnnoId,
  editingNote,
  related,
  relatedBusy,
  relatedError,
  loadContent,
  retryFetchFullText,
  onContentMouseUp,
  saveHighlight,
  removeHighlight,
  startEditNote,
  saveNote,
  scrollToHighlight,
} = doc

// ── TTS 朗读 + 跟读高亮 ──
const readerTts = useArticleReaderTts({
  article: () => props.article,
  tts,
  api,
  contentEl,
  plainText: doc.plainText,
  renderedText,
})
const { ttsSupported, toggleSpeak, stopSpeak, cycleRate } = readerTts

// ── 上下篇 / 归架 / 字号主题 ──
const nav = useArticleReaderNav({
  article: () => props.article,
  collectionId: () => props.collectionId,
  siblings: () => props.siblings ?? [],
  emit,
  collections,
  api,
})
const {
  THEMES,
  HL_COLORS,
  targetCollections,
  fontSize,
  theme,
  siblingIndex,
  prevArticle,
  nextArticle,
  copyTarget,
  copyTo,
  detachFromCurrent,
  markRead,
  bigger,
  smaller,
} = nav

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
      <button class="hf-btn" type="button" title="关闭阅读" @click="emit('close')">✕ 返回</button>
      <div class="hf-panel-title arp-title" :title="article.title">{{ article.title || '（无标题）' }}</div>
      <div class="arp-tools">
        <button class="hf-btn" type="button" title="缩小字号" @click="smaller">A−</button>
        <button class="hf-btn" type="button" title="放大字号" @click="bigger">A＋</button>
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
      <button class="hf-btn arp-btn--tts" type="button" @click="toggleSpeak">
        {{
          tts.state.value === 'playing'
            ? '⏸ 暂停'
            : tts.state.value === 'paused'
              ? '▶ 继续'
              : '▶ 朗读'
        }}
      </button>
      <button class="hf-btn" type="button" title="停止" @click="stopSpeak"><UiIcon name="stop" /></button>
      <button class="hf-btn" type="button" title="切换语速" @click="cycleRate">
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
      <button class="hf-btn" type="button" :disabled="retryBusy" @click="retryFetchFullText">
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
      <button class="hf-btn" type="button" @click="pending = null">取消</button>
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
            <UiIcon name="close" />
          </button>
        </div>
      </div>
    </div>

    <div class="arp-foot">
      <div class="arp-nav">
        <button
          class="hf-btn"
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
          class="hf-btn"
          type="button"
          :disabled="!nextArticle"
          @click="nextArticle && emit('open-article', nextArticle)"
        >
          下一篇 →
        </button>
      </div>
      <div class="arp-ops">
        <button class="hf-btn" type="button" @click="markRead">标记已读</button>
        <select v-model="copyTarget" class="arp-select" aria-label="归架到其它文集">
          <option value="">归架到…</option>
          <option v-for="c in targetCollections" :key="c.id" :value="c.id">{{ c.title }}</option>
        </select>
        <button class="hf-btn" type="button" :disabled="!copyTarget" @click="copyTo">归架</button>
        <button
          v-if="collectionId"
          class="hf-btn hf-btn--danger"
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
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.45);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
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
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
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
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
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
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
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
