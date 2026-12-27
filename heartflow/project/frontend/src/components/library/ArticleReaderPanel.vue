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
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
const scrollEl = ref<HTMLElement | null>(null)
const settingsOpen = ref(false)
const progressPct = ref(0)
const renderedText = ref('')

function onStageScroll(): void {
  const el = scrollEl.value
  if (!el) return
  const max = el.scrollHeight - el.clientHeight
  progressPct.value = max <= 0 ? 100 : Math.max(0, Math.min(100, Math.round((el.scrollTop / max) * 100)))
}

function resetScroll(): void {
  void nextTick(() => {
    if (scrollEl.value) scrollEl.value.scrollTop = 0
    onStageScroll()
  })
}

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
  document.body.classList.add('hf-article-reader-open')
  void loadContent(props.article)
  resetScroll()
})

watch(
  () => props.article.id,
  () => {
    retryError.value = ''
    settingsOpen.value = false
    progressPct.value = 0
    void loadContent(props.article)
    resetScroll()
  },
)

watch(html, () => {
  resetScroll()
})

onBeforeUnmount(() => {
  document.body.classList.remove('hf-article-reader-open')
  tts.stop()
})
</script>

<template>
  <section class="arp" :data-theme="theme" aria-label="文章阅读">
    <header class="arp-bar">
      <button class="arp-back" type="button" title="关闭阅读" data-test="arp-back" @click="emit('close')">
        <span class="arp-back-arrow" aria-hidden="true">‹</span> 藏书阁
      </button>
      <div class="arp-bar-mid">
        <span class="arp-title" :title="article.title">{{ article.title || '（无标题）' }}</span>
        <span class="arp-bar-sub">
          {{ article.sourceAccount || article.author || '本地文章' }}<template v-if="article.wordCount"> · {{ article.wordCount }} 字</template>
        </span>
      </div>
      <div class="arp-tools">
        <span class="arp-progress-num" title="阅读进度">{{ progressPct }}%</span>
        <button
          class="arp-aa"
          :class="{ active: settingsOpen }"
          type="button"
          data-test="arp-settings-toggle"
          title="排版与朗读设置"
          @click="settingsOpen = !settingsOpen"
        >Aa</button>
      </div>
    </header>
    <div class="arp-progress" aria-hidden="true"><span :style="{ width: `${progressPct}%` }"></span></div>

    <!-- 纯净阅读设置：字号 / 纸色 / 朗读 -->
    <div v-show="settingsOpen" class="arp-settings" data-test="arp-settings">
      <div class="arp-set-row">
        <span class="arp-set-label">字号</span>
        <div class="arp-stepper">
          <button class="arp-stepper-btn" type="button" title="缩小字号" @click="smaller">A−</button>
          <span class="arp-stepper-val">{{ fontSize }}px</span>
          <button class="arp-stepper-btn" type="button" title="放大字号" @click="bigger">A＋</button>
        </div>
      </div>
      <div class="arp-set-row">
        <span class="arp-set-label">纸色</span>
        <div class="arp-themes" role="group" aria-label="阅读底色">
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
        <button class="arp-stepper-btn arp-btn--tts" type="button" @click="toggleSpeak">
          {{
            tts.state.value === 'playing'
              ? '⏸ 暂停'
              : tts.state.value === 'paused'
                ? '▶ 继续'
                : '▶ 朗读'
          }}
        </button>
        <button class="arp-stepper-btn" type="button" title="停止" @click="stopSpeak"><UiIcon name="stop" /></button>
        <button class="arp-stepper-btn" type="button" title="切换语速" @click="cycleRate">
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
      <p v-else class="arp-set-hint">当前环境不支持本地语音朗读</p>
    </div>

    <div ref="scrollEl" class="arp-scroll arp-body" data-test="arp-scroll" @scroll.passive="onStageScroll">
      <article class="arp-paper" :style="{ fontSize: `${fontSize}px` }">
        <header class="arp-article-head">
          <p class="arp-kicker">纯净阅读</p>
          <h1 class="arp-h1">{{ article.title || '（无标题）' }}</h1>
          <p class="arp-byline">
            {{ article.author || article.sourceAccount || '佚名' }}
            <template v-if="article.sourceAccount && article.author && article.sourceAccount !== article.author"> · {{ article.sourceAccount }}</template>
            <template v-if="article.wordCount"> · {{ article.wordCount }} 字</template>
          </p>
        </header>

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

        <div class="arp-content-wrap">
          <!-- eslint-disable-next-line vue/no-v-html -- 渲染层已做 HTML 转义与协议白名单（markdown.ts） -->
          <div ref="contentEl" class="arp-content" @mouseup="onContentMouseUp" v-html="html" />
          <p v-if="!html" class="arp-empty">正在载入正文…</p>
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
      </article>
    </div>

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

/* ============================================================
   全屏纯净阅读（Cubox / Readwise Reader 式文章阅读面）
   - 固定全屏，顶部只留返回 / 标题 / 进度 / Aa
   - 正文居中 760px 阅读列，纸色四套真实生效，字号与进度跟手
   ============================================================ */
:global(body.hf-article-reader-open) { overflow: hidden; }
:global(body.hf-article-reader-open .main-content) { z-index: auto !important; }
:global(body.hf-article-reader-open .room-layout) {
  z-index: auto !important;
  transform: none !important;
  opacity: 1 !important;
  transition: none !important;
}
:global(body.hf-article-reader-open .rh-library-panel) { z-index: auto !important; }
:global(body.hf-article-reader-open .toast-container) { --toast-offset-top: 68px; }

.arp {
  --arp-bg: #f4ecdc;
  --arp-panel: #fbf6ea;
  --arp-ink: #3b3126;
  --arp-muted: #857560;
  --arp-accent: #8d6c3f;
  --arp-line: rgba(59, 49, 38, 0.13);
  --arp-soft: rgba(59, 49, 38, 0.055);
  --arp-input-bg: rgba(255, 255, 255, 0.55);
  position: fixed;
  inset: 0;
  z-index: 9600;
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
  border: none;
  border-radius: 0;
  overflow: hidden;
  background:
    radial-gradient(1100px 520px at 50% -10%, rgba(255, 255, 255, 0.5), transparent 70%),
    var(--arp-bg);
  color: var(--arp-ink);
  font-family: var(--hf-font-serif, Georgia, 'Songti SC', 'Noto Serif SC', serif);
}
.arp[data-theme='ink'] {
  --arp-bg: #14231d;
  --arp-panel: #1b2d26;
  --arp-ink: #e0e9df;
  --arp-muted: #96a89a;
  --arp-accent: #c9b17c;
  --arp-line: rgba(224, 233, 223, 0.14);
  --arp-soft: rgba(224, 233, 223, 0.07);
  --arp-input-bg: rgba(0, 0, 0, 0.22);
  background: radial-gradient(1100px 520px at 50% -10%, rgba(201, 177, 124, 0.12), transparent 70%), var(--arp-bg);
}
.arp[data-theme='indigo'] {
  --arp-bg: #151d2d;
  --arp-panel: #1c263a;
  --arp-ink: #dfe6f3;
  --arp-muted: #95a2b8;
  --arp-accent: #a9c0e0;
  --arp-line: rgba(223, 230, 243, 0.14);
  --arp-soft: rgba(223, 230, 243, 0.07);
  --arp-input-bg: rgba(0, 0, 0, 0.22);
  background: radial-gradient(1100px 520px at 50% -10%, rgba(169, 192, 224, 0.13), transparent 70%), var(--arp-bg);
}
.arp[data-theme='night'] {
  --arp-bg: #101113;
  --arp-panel: #1a1c1f;
  --arp-ink: #d2d5da;
  --arp-muted: #858a92;
  --arp-accent: #b8a98a;
  --arp-line: rgba(210, 213, 218, 0.13);
  --arp-soft: rgba(210, 213, 218, 0.065);
  --arp-input-bg: rgba(0, 0, 0, 0.25);
  background: radial-gradient(1100px 520px at 50% -10%, rgba(184, 169, 138, 0.1), transparent 70%), var(--arp-bg);
}

.arp-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 0 20px;
  border-bottom: 1px solid var(--arp-line);
  background: color-mix(in srgb, var(--arp-bg) 88%, transparent);
  backdrop-filter: blur(10px);
  flex-wrap: nowrap;
}
.arp-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  min-height: 40px;
  padding: 0 10px 0 4px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--arp-ink);
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
}
.arp-back:hover { background: var(--arp-soft); }
.arp-back-arrow { font-size: 24px; line-height: 1; margin-top: -2px; }
.arp-bar-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.arp-title {
  flex: none;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--arp-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  letter-spacing: 0.02em;
}
.arp-bar-sub {
  font-size: 11px;
  color: var(--arp-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.arp-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
.arp-progress-num {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--arp-muted);
  min-width: 34px;
  text-align: right;
}
.arp-aa {
  min-width: 40px;
  min-height: 36px;
  padding: 0 10px;
  border: 1px solid var(--arp-line);
  border-radius: 9px;
  background: transparent;
  color: var(--arp-ink);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.arp-aa:hover, .arp-aa.active { background: var(--arp-soft); border-color: var(--arp-accent); }

.arp-progress {
  flex-shrink: 0;
  height: 2px;
  background: var(--arp-line);
}
.arp-progress > span {
  display: block;
  height: 100%;
  background: var(--arp-accent);
  transition: width 0.12s linear;
}

.arp-settings {
  position: absolute;
  top: 60px;
  right: 18px;
  z-index: 6;
  width: min(360px, calc(100vw - 24px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--arp-line);
  border-radius: 14px;
  background: var(--arp-panel);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.22);
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
  color: var(--arp-ink);
}
.arp-set-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.arp-set-label {
  font-size: 12px;
  color: var(--arp-muted);
  flex-shrink: 0;
}
.arp-stepper {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.arp-stepper-val {
  min-width: 42px;
  text-align: center;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--arp-muted);
}
.arp-stepper-btn,
.arp-theme,
.arp .hf-btn {
  border: 1px solid var(--arp-line);
  background: transparent;
  color: var(--arp-ink);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.4;
  padding: 6px 10px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
}
.arp-stepper-btn:hover,
.arp-theme:hover,
.arp .hf-btn:hover:not(:disabled) { background: var(--arp-soft); }
.arp .hf-btn:disabled { opacity: 0.38; cursor: not-allowed; }
.arp-themes { display: inline-flex; gap: 6px; flex-wrap: wrap; }
.arp-theme { min-width: 44px; }
.arp-theme.on {
  background: var(--arp-accent);
  border-color: var(--arp-accent);
  color: var(--arp-bg);
  font-weight: 600;
}
.arp-tts {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-top: 10px;
  border-top: 1px solid var(--arp-line);
}
.arp-btn--tts { border-color: var(--arp-accent); color: var(--arp-accent); }
.arp-tts-pos {
  font-size: 11px;
  color: var(--arp-muted);
  font-variant-numeric: tabular-nums;
}
.arp-set-hint {
  margin: 0;
  padding-top: 10px;
  border-top: 1px solid var(--arp-line);
  font-size: 11px;
  color: var(--arp-muted);
}

.arp-scroll.arp-body {
  flex: 1;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 34px 24px 80px;
  border-radius: 0;
  background: transparent;
  position: relative;
  scroll-behavior: smooth;
  -webkit-overflow-scrolling: touch;
}
.arp-paper {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  line-height: 1.95;
  letter-spacing: 0.015em;
  font-family: var(--hf-font-serif, Georgia, 'Songti SC', 'Noto Serif SC', serif);
  color: var(--arp-ink);
}
.arp-article-head { margin-bottom: 28px; }
.arp-kicker {
  margin: 0 0 10px;
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
  font-size: 11px;
  letter-spacing: 0.22em;
  color: var(--arp-accent);
}
.arp-h1 {
  margin: 0 0 14px;
  font-size: 1.85em;
  line-height: 1.32;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--arp-ink);
}
.arp-byline {
  margin: 0;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--arp-line);
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
  font-size: 12px;
  color: var(--arp-muted);
}

.arp .arp-error { color: #c06a55; }
.arp[data-theme='ink'] .arp-error,
.arp[data-theme='indigo'] .arp-error,
.arp[data-theme='night'] .arp-error { color: #e09a83; }
.arp .arp-warn { color: var(--arp-muted); }
.arp-summary-notice {
  margin-bottom: 16px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--arp-soft);
  border: 1px solid var(--arp-line);
}
.arp-summary-text { color: var(--arp-muted); }
.arp-summary-error { color: #c06a55; }

.arp-body .arp-content { max-width: none; }
.arp-content :deep(h1),
.arp-content :deep(h2),
.arp-content :deep(h3) {
  margin: 1.3em 0 0.55em;
  font-size: 1.28em;
  line-height: 1.4;
  color: var(--arp-ink);
}
.arp-content :deep(p) { margin: 0 0 1.05em; }
.arp-content :deep(a) { color: var(--arp-accent); text-underline-offset: 3px; }
.arp-content :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 18px auto;
  border-radius: 8px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.12);
}
.arp-content :deep(blockquote) {
  margin: 1.2em 0;
  padding: 10px 16px;
  border-left: 3px solid var(--arp-accent);
  border-radius: 0 8px 8px 0;
  background: var(--arp-soft);
  color: var(--arp-muted);
}
.arp-content :deep(pre) {
  overflow-x: auto;
  padding: 12px 14px;
  border: 1px solid var(--arp-line);
  border-radius: 8px;
  background: var(--arp-soft);
  font-size: 0.86em;
  line-height: 1.7;
}
.arp-content :deep(code) {
  font-family: var(--hf-font-mono, ui-monospace, monospace);
  font-size: 0.88em;
}
.arp-content :deep(hr) { border: none; border-top: 1px solid var(--arp-line); margin: 26px 0; }
.arp-content :deep(ul),
.arp-content :deep(ol) { padding-left: 1.4em; margin: 0 0 1em; }
.arp-content :deep(li) { margin: 0.35em 0; }
.arp-content :deep(table) { width: 100%; border-collapse: collapse; font-size: 0.9em; }
.arp-content :deep(th),
.arp-content :deep(td) { padding: 6px 8px; border: 1px solid var(--arp-line); text-align: left; }

.arp-content :deep(mark.arp-hl-live) {
  background: color-mix(in srgb, var(--arp-accent) 32%, transparent);
  color: inherit;
  border-radius: 2px;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--arp-accent) 52%, transparent);
  padding: 0 1px;
}
.arp-content :deep(mark.arp-hl) {
  background: rgba(196, 154, 90, 0.34);
  color: inherit;
  border-radius: 2px;
  padding: 0 1px;
}
.arp-content :deep(mark.arp-hl--orange) { background: rgba(196, 122, 74, 0.34); }
.arp-content :deep(mark.arp-hl--mint) { background: rgba(110, 170, 140, 0.32); }
.arp-content :deep(mark.arp-hl--sky) { background: rgba(110, 150, 200, 0.32); }
.arp-content :deep(mark.arp-hl--rose) { background: rgba(200, 120, 140, 0.32); }
.arp-empty { color: var(--arp-muted); }

.arp-pop {
  z-index: 30;
  background: var(--arp-panel);
  border-color: var(--arp-line);
  color: var(--arp-ink);
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
}
.arp-pop-input {
  background: var(--arp-input-bg);
  border-color: var(--arp-line);
  color: var(--arp-ink);
}

.arp-annos {
  margin-top: 30px;
  padding-top: 18px;
  gap: 8px;
  border-top-color: var(--arp-line);
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
}
.arp-annos-head { color: var(--arp-accent); font-size: 12px; letter-spacing: 0.04em; }
.arp-anno {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--arp-soft);
}
.arp-anno-quote { color: var(--arp-ink); }
.arp-anno-quote:hover { color: var(--arp-accent); }
.arp-anno-note { color: var(--arp-accent); }
.arp-anno-input {
  background: var(--arp-input-bg);
  border-color: var(--arp-line);
  color: var(--arp-ink);
}
.arp-anno-save,
.arp-anno-del {
  border-color: var(--arp-line);
  color: var(--arp-muted);
}
.arp-anno-del { color: #c06a55; }
.arp[data-theme='ink'] .arp-anno-del,
.arp[data-theme='indigo'] .arp-anno-del,
.arp[data-theme='night'] .arp-anno-del { color: #e09a83; }

.arp-foot {
  margin-top: 30px;
  padding-top: 18px;
  border-top: 1px solid var(--arp-line);
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
}
.arp-pos { color: var(--arp-muted); }
.arp .arp-select {
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--arp-line);
  background: var(--arp-input-bg);
  color: var(--arp-ink);
  font-family: inherit;
  font-size: 12px;
}
.arp .hf-btn--danger { border-color: rgba(192, 106, 85, 0.5); color: #c06a55; }
.arp[data-theme='ink'] .hf-btn--danger,
.arp[data-theme='indigo'] .hf-btn--danger,
.arp[data-theme='night'] .hf-btn--danger { color: #e09a83; }

.arp-related {
  margin-top: 22px;
  padding-top: 16px;
  border-top-color: var(--arp-line);
  font-family: system-ui, -apple-system, 'PingFang SC', sans-serif;
}
.arp-related-head { color: var(--arp-accent); font-size: 12px; }
.arp-related-loading,
.arp-related-score,
.arp-related-excerpt { color: var(--arp-muted); }
.arp-related-item { background: var(--arp-soft); border-radius: 8px; padding: 8px 10px; }
.arp-related-btn { color: var(--arp-ink); }
.arp-related-btn:hover { color: var(--arp-accent); }

@media (max-width: 640px) {
  .arp-bar { min-height: 52px; padding: 0 10px; gap: 6px; }
  .arp-back { font-size: 13px; padding: 0 6px 0 2px; }
  .arp-back-arrow { font-size: 22px; }
  .arp-bar-sub { display: none; }
  .arp-title { font-size: 13px; }
  .arp-progress-num { display: none; }
  .arp-aa { min-width: 38px; min-height: 36px; }
  .arp-settings { top: 52px; right: 8px; left: 8px; width: auto; }
  .arp-scroll.arp-body { padding: 24px 20px 64px; }
  .arp-h1 { font-size: 1.55em; }
  .arp-content :deep(img) { border-radius: 6px; }
  .arp-anno { flex-wrap: wrap; }
  .arp-anno-side { flex-basis: 100%; justify-content: flex-end; }
  .arp-foot { align-items: flex-start; }
}
</style>
