<!--
  书架式文章收藏 · 文集内层（T06）
  展示当前文集的文章列表（按 article_collections.sort_order 排序），支持：
    - 拖拽排序（自研 HTML5 drag，移动端降级为上移/下移按钮）
    - 「移出本书」= 只删关联行，原文保留回到收件箱
    - 「删除」= 软删（trashed=1，进回收站）
    - 归架到其它文集（一文多归属）
    - 多归属角标：同时属于 N 本文集
-->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import EmptyState from '../EmptyState.vue'
import { useArticleShelf } from '../../engine/library/useArticleShelf'
import { canMoveDown, canMoveUp } from '../../engine/library/dnd'
import * as api from '../../engine/library/api'
import type { Article } from '../../engine/library/types'

const props = defineProps<{
  collectionId: string
  collectionTitle?: string
  /** 列表口径：collection=某个文集；inbox=未归架；all=全部；trash=回收站 */
  scope?: 'collection' | 'inbox' | 'all' | 'trash'
  /** 标签筛选（书架层点标签进来时用） */
  tagFilter?: string
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'open-article', article: Article): void
}>()

const { articles, collections, loading, error, loadArticles, moveArticle, detach, remove } =
  useArticleShelf()

const listScope = computed(() => props.scope ?? 'collection')
/** 是否为「真实文集」视图：决定能否移出/删除/排序（收件箱与全部文章是视图，不是容器） */
const isCollectionScope = computed(() => listScope.value === 'collection')
/** 标签筛选后的可见列表 */
const visibleArticles = computed(() =>
  props.tagFilter
    ? articles.value.filter((a) => (a.tags ?? []).includes(props.tagFilter as string))
    : articles.value,
)
/** 排序仅在「真实文集 + 无标签筛选」时可用：筛选态下下标与库内顺序不对应 */
const canSort = computed(() => isCollectionScope.value && !props.tagFilter)

function reload(): Promise<void> {
  return loadArticles({
    scope: listScope.value,
    collectionId: listScope.value === 'collection' ? props.collectionId : undefined,
    sort: 'custom',
  })
}

onMounted(() => {
  void reload()
})

watch(
  () => [props.collectionId, listScope.value],
  () => {
    void reload()
  },
)

/** 可归架的目标文集（排除当前文集与内置容器） */
const targetCollections = computed(() =>
  collections.value.filter((c) => c.id !== props.collectionId && c.kind === 'collection'),
)

// ───────────────── 标签（对标 Cubox / 印象笔记的标签体系） ─────────────────

const tagEditingId = ref('')
const tagDraft = ref('')

function startTagEdit(id: string): void {
  tagEditingId.value = id
  tagDraft.value = ''
}

async function commitTag(a: Article): Promise<void> {
  const t = tagDraft.value.trim()
  tagEditingId.value = ''
  if (!t) return
  const next = [...(a.tags ?? [])]
  if (!next.includes(t)) next.push(t)
  await api.setArticleTags(a.id, next)
  await reload()
}

async function removeTag(a: Article, t: string): Promise<void> {
  await api.setArticleTags(
    a.id,
    (a.tags ?? []).filter((x) => x !== t),
  )
  await reload()
}

// ───────────────── 拖拽排序 ─────────────────

const dragIndex = ref<number | null>(null)
const overIndex = ref<number | null>(null)

function onDragStart(index: number, e: DragEvent): void {
  dragIndex.value = index
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(index))
  }
}

function onDragOver(index: number, e: DragEvent): void {
  e.preventDefault()
  overIndex.value = index
}

async function onDrop(index: number, e: DragEvent): Promise<void> {
  e.preventDefault()
  const from = dragIndex.value
  dragIndex.value = null
  overIndex.value = null
  if (from === null || from === index) return
  const moved = articles.value[from]
  if (!moved) return
  await moveArticle(moved.id, from, index)
}

/** 移动端降级：上移 / 下移 */
async function shift(index: number, delta: number): Promise<void> {
  const a = articles.value[index]
  if (!a) return
  await moveArticle(a.id, index, index + delta)
}

// ───────────────── 两种删除语义（强区分） ─────────────────

type PendingAction = { kind: 'detach' | 'delete'; id: string } | null
const pending = ref<PendingAction>(null)

function askDetach(id: string): void {
  pending.value = { kind: 'detach', id }
}

function askDelete(id: string): void {
  pending.value = { kind: 'delete', id }
}

function cancelPending(): void {
  pending.value = null
}

async function confirmPending(): Promise<void> {
  const p = pending.value
  pending.value = null
  if (!p) return
  if (p.kind === 'detach') {
    await detach(p.id)
  } else {
    await remove(p.id)
  }
}

// ───────────────── 归架到其它文集（一文多归属） ─────────────────

const copyTarget = ref('')

async function copyTo(articleId: string): Promise<void> {
  const target = copyTarget.value
  if (!target) return
  await api.copyArticleTo(articleId, target)
  copyTarget.value = ''
  await reload()
}

function sourceLabel(a: Article): string {
  if (a.sourceKind === 'wechat') return a.sourceAccount || '公众号'
  if (a.sourceKind === 'note') return '手记'
  return '网页'
}
</script>

<template>
  <section class="acp" aria-label="文集内文章列表">
    <div class="acp-tools">
      <button class="acp-back" type="button" @click="emit('back')">← 返回书架</button>
      <div class="hf-panel-title acp-title" :title="collectionTitle">{{ collectionTitle || '文集' }}</div>
      <div class="acp-stats">
        <span class="acp-stat">{{ articles.length }} 篇</span>
      </div>
    </div>

    <p v-if="error" class="acp-error">{{ error }}</p>

    <EmptyState
      v-if="!loading && !visibleArticles.length"
      :icon="tagFilter ? '🏷' : '📖'"
      :title="tagFilter ? `没有带「${tagFilter}」标签的文章。` : '这本书还空着。'"
      :hint="tagFilter ? '换个标签，或给文章加上这个标签' : '去收件箱挑几篇归入本书，或粘贴链接收藏'"
      cta-label=""
      :glow="false"
    />

    <ul v-else class="acp-list">
      <li
        v-for="(a, i) in visibleArticles"
        :key="a.id"
        class="acp-item"
        :class="{ 'is-over': overIndex === i, 'is-dragging': dragIndex === i }"
        :draggable="canSort"
        @dragstart="onDragStart(i, $event)"
        @dragover="onDragOver(i, $event)"
        @dragleave="overIndex = null"
        @drop="onDrop(i, $event)"
        @dragend="dragIndex = null; overIndex = null"
      >
        <span v-if="canSort" class="acp-handle" title="拖拽排序">⠿</span>
        <button class="acp-main" type="button" @click="emit('open-article', a)">
          <div class="acp-title-line">
            <span class="acp-article-title" :title="a.title">{{ a.title || '（无标题）' }}</span>
            <span v-if="(a.collectionCount ?? 0) > 1" class="hf-panel-status acp-badge" :title="`同时属于 ${a.collectionCount} 本文集`">
              同时属于 {{ a.collectionCount }} 本文集
            </span>
            <span v-if="a.fetchStatus === 'failed'" class="hf-panel-status acp-badge acp-badge--warn" title="抓取失败，正文可能不完整">
              抓取失败
            </span>
            <span
              v-if="a.contentSource === 'feed_summary'"
              class="hf-panel-status acp-badge acp-badge--summary"
              title="源站抓取全文失败，当前为订阅源提供的摘要"
            >仅摘要</span>
          </div>
          <div class="acp-meta">
            <span class="acp-tag">{{ sourceLabel(a) }}</span>
            <span v-if="a.author" class="acp-tag">{{ a.author }}</span>
            <span class="acp-tag">{{ a.wordCount ? `${a.wordCount} 字` : '未抓取' }}</span>
          </div>
          <p v-if="a.excerpt" class="acp-excerpt">{{ a.excerpt }}</p>
        </button>

        <!-- 标签（点击 × 移除；＋ 添加） -->
        <div class="acp-tags">
          <span v-for="t in a.tags ?? []" :key="t" class="acp-tag">
            {{ t }}
            <button class="acp-tag-x" type="button" title="移除标签" @click.stop="removeTag(a, t)">×</button>
          </span>
          <input
            v-if="tagEditingId === a.id"
            v-model="tagDraft"
            class="acp-tag-input"
            type="text"
            placeholder="标签，回车"
            aria-label="添加标签"
            @keyup.enter="commitTag(a)"
            @blur="commitTag(a)"
          />
          <button
            v-else
            class="acp-tag-add"
            type="button"
            title="添加标签"
            @click.stop="startTagEdit(a.id)"
          >＋</button>
        </div>

        <div class="acp-actions">
          <!-- 排序与两种删除语义只在真实文集视图可用 -->
          <template v-if="isCollectionScope">
            <!-- 移动端降级排序 -->
            <button
              class="acp-act"
              type="button"
              title="上移"
              :disabled="!canMoveUp(i)"
              @click="shift(i, -1)"
            >↑</button>
            <button
              class="acp-act"
              type="button"
              title="下移"
              :disabled="!canMoveDown(i, articles.length)"
              @click="shift(i, 1)"
            >↓</button>

            <!-- 两步确认：移出本书 vs 删除 -->
            <template v-if="pending && pending.id === a.id">
              <span class="acp-confirm-tip">
                {{ pending.kind === 'detach' ? '原文保留，回到收件箱' : '移入回收站，可还原' }}
              </span>
              <button class="acp-act acp-act--primary" type="button" @click="confirmPending">确认</button>
              <button class="acp-act" type="button" @click="cancelPending">取消</button>
            </template>
            <template v-else>
              <button class="acp-act" type="button" title="只移出本书，原文保留" @click="askDetach(a.id)">
                移出本书
              </button>
              <button class="acp-act acp-act--danger" type="button" title="移入回收站" @click="askDelete(a.id)">
                删除
              </button>
            </template>
          </template>

          <!-- 归架到其它文集 -->
          <select v-if="targetCollections.length" v-model="copyTarget" class="acp-select" aria-label="归架到其它文集">
            <option value="">归架到…</option>
            <option v-for="c in targetCollections" :key="c.id" :value="c.id">{{ c.title }}</option>
          </select>
          <button
            v-if="targetCollections.length"
            class="acp-act"
            type="button"
            :disabled="!copyTarget"
            @click="copyTo(a.id)"
          >归架</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.acp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.acp-tools {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.acp-back {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  white-space: nowrap;
}

.acp-back:hover {
  background: rgba(var(--accent-rgb), 0.12);
}

.acp-title {
  flex: 1;
  min-width: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.acp-stats {
  display: flex;
  gap: var(--hf-s-sm);
}

.acp-stat {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
}

.acp-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.acp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.acp-item {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: border-color var(--hf-motion-md);
}

.acp-item.is-over {
  border-color: rgba(var(--accent-rgb), 0.85);
  border-style: dashed;
}

.acp-item.is-dragging {
  opacity: 0.45;
}

.acp-handle {
  cursor: grab;
  color: rgba(var(--text-primary-rgb), 0.35);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
}

.acp-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
  padding: 0;
  font-family: inherit;
}

.acp-title-line {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.acp-article-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.92);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.acp-badge {
  font-size: var(--hf-f-micro);
  padding: 1px 5px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.14);
  color: rgba(var(--accent-text-rgb), 0.9);
  white-space: nowrap;
}

.acp-badge--warn {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

/* 订阅源仅摘要：中性灰底，不占用告警色 */
.acp-badge--summary {
  background: rgba(var(--text-primary-rgb), 0.1);
  color: rgba(var(--text-primary-rgb), 0.62);
}

.acp-meta {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.acp-tag {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.42);
  white-space: nowrap;
}

.acp-excerpt {
  margin: 0;
  font-size: var(--hf-f-micro);
  line-height: 1.5;
  color: var(--text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 标签 */
.acp-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs);
}

.acp-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--hf-f-micro);
  padding: 0 4px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.12);
  color: rgba(var(--accent-text-rgb), 0.9);
  white-space: nowrap;
}

.acp-tag-x {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: var(--hf-f-micro);
  line-height: 1;
  padding: 0;
  opacity: 0.55;
}

.acp-tag-x:hover {
  opacity: 1;
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.acp-tag-input {
  width: 68px;
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: 0 4px;
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
}

.acp-tag-add {
  border: 1px dashed rgba(var(--accent-rgb), 0.35);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  font-size: var(--hf-f-micro);
  line-height: 1;
  padding: 0 4px;
  border-radius: var(--hf-r-xs);
}

.acp-tag-add:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text);
}

.acp-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
  justify-content: flex-end;
}

.acp-confirm-tip {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  white-space: nowrap;
}

.acp-act {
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

.acp-act:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.12);
}

.acp-act:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.acp-act--primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.acp-act--danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.acp-select {
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
  max-width: 96px;
}
</style>
