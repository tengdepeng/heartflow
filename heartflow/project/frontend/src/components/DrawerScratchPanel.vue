<template>
  <!-- 抽屉临时存储空间：精简的「常用片段」入口。
       数据层完全复用 useClipboard（不新建存储、不重复造功能），
       与 ClipboardPanel 共享同一份 hf:output:snippets / hf:output:clipboard 数据。 -->
  <section class="dsp" data-test="ds-panel" aria-label="临时存储">
    <p class="dsp-hint">临时存储 · 常用片段，数据只在本机</p>

    <!-- T5-6 今日回顾卡：仅开关开且有真实内容时渲染，零数据不造假 -->
    <section v-if="reviewEnabled && hasReview" class="dsp-review" data-test="ds-review">
      <span class="dsp-label">今日回顾 · {{ review?.dateKey }}</span>
      <div v-if="review?.photo" class="dsp-review-item" data-test="ds-review-photo">
        <img v-if="review.photo.thumb" class="dsp-review-img" :src="review.photo.thumb" alt="那年今日" />
        <span class="dsp-review-text">{{ review.photo.date }} · {{ review.photo.caption || '那年今日' }}</span>
      </div>
      <p v-if="review?.snippet" class="dsp-review-text" data-test="ds-review-snippet">{{ summary(review.snippet) }}</p>
      <p v-if="review?.journal" class="dsp-review-text" data-test="ds-review-journal">{{ summary(review.journal) }}</p>
    </section>

    <!-- 最近暂存：已固定的剪贴板条目（只读展示 + 一键复制回系统剪贴板） -->
    <div v-if="pinnedItems.length" class="dsp-block" data-test="ds-pinned">
      <span class="dsp-label">最近暂存</span>
      <ul class="dsp-pinned-list">
        <li v-for="item in pinnedItems" :key="item.id" class="dsp-pinned" data-test="ds-pinned-item">
          <span class="dsp-pinned-text">{{ item.text }}</span>
          <button type="button" class="dsp-mini" data-test="ds-pinned-use" @click="copyPinned(item.id)">复制</button>
        </li>
      </ul>
    </div>

    <!-- 快速新增：标题留空时由数据层取内容首 20 字 -->
    <div class="dsp-block">
      <label class="dsp-label" for="dsp-input">快速存为常用</label>
      <textarea
        id="dsp-input"
        v-model="draft"
        class="dsp-input"
        data-test="ds-input"
        rows="3"
        placeholder="输入或粘贴要留存的常用文本…"
      ></textarea>
      <div class="dsp-row">
        <span class="dsp-count">{{ draft.length }} 字</span>
        <button
          type="button"
          class="hf-btn hf-btn--primary"
          data-test="ds-add"
          :disabled="!draft.trim()"
          @click="save"
        >
          存为常用
        </button>
      </div>
    </div>

    <!-- 常用片段：按 usageCount 降序（由 useClipboard.snippets 保证） -->
    <div class="dsp-block">
      <span class="dsp-label">常用片段（{{ snippets.length }}）</span>
      <ul v-if="snippets.length" class="dsp-list">
        <li v-for="s in snippets" :key="s.id" class="dsp-item" data-test="ds-snippet">
          <div class="dsp-item-main">
            <span class="hf-panel-title dsp-title" data-test="ds-snippet-title">{{ s.title }}</span>
            <span class="dsp-content" data-test="ds-snippet-content">{{ summary(s.content) }}</span>
            <span class="dsp-meta">复用 {{ s.usageCount }} 次</span>
          </div>
          <div class="dsp-actions">
            <button type="button" class="dsp-mini" data-test="ds-use" @click="useIt(s.id)">用一下</button>
            <button type="button" class="dsp-mini dsp-mini-danger" data-test="ds-remove" @click="removeIt(s.id)">删除</button>
          </div>
        </li>
      </ul>
      <p v-else class="dsp-empty" data-test="ds-empty">还没有常用片段。输入文本点「存为常用」，随时一键取用。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useClipboard } from '../modules/output/clipboard'
import { useDailyReviewCard } from '../modules/anchor/anchor-feature-flags'
import { usePhotoDiaryBridge } from '../modules/anchor/photo-diary-bridge'
import { useAnchorJournal } from '../modules/anchor/anchor-journal'
import { findPhotosOnThisDay } from '../modules/anchor/photo-diary-analytics'
import { buildDailyReview } from '../modules/anchor/daily-review'
import { getLocalDateKey } from '../utils/time'

/** 复用既有剪贴板引擎：snippets 已按 usageCount 降序、items 已置顶优先排序 */
const clip = useClipboard()

/** T5-6 今日回顾：只读聚合，零新存储；开关默认关时整块不渲染 */
const reviewEnabled = useDailyReviewCard().enabled
const diaryBridge = usePhotoDiaryBridge()
const journalApi = useAnchorJournal()
onMounted(() => {
  diaryBridge.diary.load()
  journalApi.load()
})
const today = computed(() => getLocalDateKey())
const review = computed(() => (reviewEnabled.value
  ? buildDailyReview({
      photos: findPhotosOnThisDay(diaryBridge.diary.entries.value, today.value),
      snippets: clip.snippets.value,
      journals: journalApi.getAll(),
      today: today.value,
    })
  : null))
/** 零数据时整块不渲染，绝不补假照片 / 假片段 / 假手札 */
const hasReview = computed(() => {
  const r = review.value
  return !!r && !!(r.photo || r.snippet || r.journal)
})

const draft = ref('')
const snippets = computed(() => clip.snippets.value)
/** 最近暂存：只取置顶条目，最多 3 条，避免抽屉被稀释 */
const pinnedItems = computed(() => clip.items.value.filter((i) => i.isPinned).slice(0, 3))

const SUMMARY_MAX = 60
function summary(content: string): string {
  const oneLine = content.replace(/\s+/g, ' ').trim()
  return oneLine.length > SUMMARY_MAX ? `${oneLine.slice(0, SUMMARY_MAX)}…` : oneLine
}

/** 存为常用：标题留空时由 addSnippet 内部取内容首 20 字（此处显式传入，语义一致） */
function save() {
  const content = draft.value.trim()
  if (!content) return
  clip.addSnippet({ title: content.slice(0, 20), content })
  draft.value = ''
}

function useIt(id: string) {
  void clip.useSnippet(id)
}
function removeIt(id: string) {
  clip.removeSnippet(id)
}
function copyPinned(id: string) {
  void clip.copyBack(id)
}
</script>

<style scoped>
/* 紧凑适配抽屉宽度：全部间距 / 圆角 / 字号 / 配色走令牌，无裸 px 与自定义层级。 */
.dsp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  width: 100%;
  box-sizing: border-box;
}
.dsp-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}
/* T5-6 今日回顾卡：与抽屉同调的紧凑只读卡，无任何自定义层级 */
.dsp-review {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border: thin solid var(--glass-border-faint);
  border-radius: var(--hf-r-sm);
  background: color-mix(in srgb, var(--accent) 8%, transparent);
}
.dsp-review-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  min-width: 0;
}
.dsp-review-img {
  flex: none;
  width: var(--hf-s-4xl);
  height: var(--hf-s-4xl);
  object-fit: cover;
  border-radius: var(--hf-r-xs);
}
.dsp-review-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}
.dsp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dsp-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.dsp-input {
  width: 100%;
  box-sizing: border-box;
  min-height: var(--hf-s-5xl);
  padding: var(--hf-s-sm);
  border: thin solid var(--glass-border-faint);
  border-radius: var(--hf-r-sm);
  background: var(--glass-surface);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  resize: vertical;
}
.dsp-input:focus-visible {
  outline: thin solid var(--accent);
  outline-offset: var(--hf-s-xxs);
}
.dsp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.dsp-count {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}
.dsp-btn,
.dsp-mini {
  font-family: inherit;
  cursor: pointer;
  border-radius: var(--hf-r-sm);
  transition: background var(--hf-motion-md) var(--hf-ease-base),
    color var(--hf-motion-md) var(--hf-ease-base),
    border-color var(--hf-motion-md) var(--hf-ease-base);
}
.dsp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: thin solid transparent;
  font-size: var(--hf-f-sm);
  background: var(--glass-surface);
  color: var(--text-primary);
}
.dsp-btn-primary {
  border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--accent);
}
.dsp-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--accent) 28%, transparent);
}
.dsp-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.dsp-btn:focus-visible,
.dsp-mini:focus-visible {
  outline: thin solid var(--accent);
  outline-offset: var(--hf-s-xxs);
}
.dsp-mini {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: thin solid var(--glass-border-faint);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  white-space: nowrap;
}
.dsp-mini:hover {
  color: var(--text-primary);
  border-color: var(--accent);
}
.dsp-mini-danger:hover {
  color: var(--danger);
  border-color: var(--danger);
}
.dsp-list,
.dsp-pinned-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dsp-item,
.dsp-pinned {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border: thin solid var(--glass-border-faint);
  border-radius: var(--hf-r-sm);
  background: color-mix(in srgb, var(--glass-surface) 60%, transparent);
}
.dsp-item-main {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.dsp-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsp-content {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}
.dsp-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}
.dsp-actions {
  display: flex;
  flex-shrink: 0;
  gap: var(--hf-s-xxs);
}
.dsp-pinned-text {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}
.dsp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}
@media (prefers-reduced-motion: reduce) {
  .dsp-btn,
  .dsp-mini { transition: none; }
}
</style>
