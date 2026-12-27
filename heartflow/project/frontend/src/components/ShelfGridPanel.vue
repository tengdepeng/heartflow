<template>
  <section class="sgp" aria-label="书架封面网格">
    <div class="sgp-tools">
      <div class="sgp-stats">
        <span class="sgp-stat">共 {{ stats.total }} 本</span>
        <span v-if="stats.pinned" class="sgp-stat">置顶 {{ stats.pinned }}</span>
        <span v-if="stats.privateCount" class="sgp-stat">私密 {{ stats.privateCount }}</span>
      </div>
    </div>

    <div v-if="sections.pinned.length" class="sgp-section">
      <div class="sgp-sec-head">
        <span class="sgp-sec-name">📌 置顶</span>
        <span class="sgp-sec-count">{{ sections.pinned.length }}</span>
      </div>
      <div class="sgp-grid">
        <article
          v-for="b in sections.pinned"
          :key="b.id"
          class="sgp-card is-pinned"
          :class="{ 'is-private': isPrivate(b.id) }"
        >
          <button class="sgp-cover" type="button" :title="`打开《${b.title}》`" @click="openOrCompose(b)">
            <img v-if="b.cover" class="sgp-cover-img" :src="b.cover" :alt="b.title" />
            <span v-else class="sgp-cover-ph" :style="coverStyle(b.title)">{{ initials(b.title) }}</span>
            <svg class="sgp-ring" viewBox="0 0 36 36" aria-hidden="true">
              <circle class="sgp-ring-bg" cx="18" cy="18" r="15.5" pathLength="100" />
              <circle
                class="sgp-ring-fg"
                cx="18"
                cy="18"
                r="15.5"
                pathLength="100"
                :stroke-dasharray="`${progressPercent(b)} 100`"
              />
            </svg>
            <span class="sgp-ring-val">{{ progressPercent(b) }}%</span>
          </button>
          <div class="sgp-meta">
            <div class="sgp-name">{{ b.title }}</div>
            <div class="sgp-author">{{ b.author || '佚名' }}</div>
            <div class="sgp-tags">
              <span v-for="t in b.tags" :key="t" class="sgp-tag">
                {{ t }}<button class="sgp-tag-x" type="button" :title="`移除标签 ${t}`" @click.stop="removeTag(b, t)"><UiIcon name="close" /></button>
              </span>
              <template v-if="tagEditId === b.id">
                <input
                  v-model="tagDraft"
                  class="sgp-tag-input"
                  type="text"
                  placeholder="加标签，回车"
                  @keyup.enter="commitTag(b)"
                  @blur="commitTag(b)"
                />
                <button
                  v-for="qt in QUICK_TAGS"
                  :key="qt"
                  type="button"
                  class="sgp-tag-quick"
                  :disabled="(b.tags ?? []).includes(qt)"
                  :title="`快捷归入「${qt}」书类`"
                  @click.stop="quickAddTag(b, qt)"
                >{{ qt }}</button>
              </template>
              <button v-else class="sgp-tag-add" type="button" title="添加标签" @click.stop="startTagEdit(b.id)">＋</button>
            </div>
          </div>
          <div class="sgp-actions">
            <button
              class="sgp-act sgp-pin"
              :class="{ on: isPinned(b.id) }"
              type="button"
              :title="isPinned(b.id) ? '取消置顶' : '置顶'"
              :aria-pressed="isPinned(b.id)"
              @click="emit('toggle-pin', b.id)"
            >📌</button>
            <button
              class="sgp-act sgp-priv"
              :class="{ on: isPrivate(b.id) }"
              type="button"
              :title="isPrivate(b.id) ? '取消私密' : '设为私密'"
              :aria-pressed="isPrivate(b.id)"
              @click="emit('toggle-private', b.id)"
            >{{ isPrivate(b.id) ? '🔒' : '🔓' }}</button>
            <button v-if="hasBookContent(b.id)" class="sgp-read" type="button" @click="openReading(b)">阅读</button>
            <button v-else class="sgp-read sgp-compose" type="button" :data-test="`compose-${b.id}`" @click="openCompose(b)">补正文</button>
          </div>
        </article>
      </div>
    </div>

    <div class="sgp-section">
      <div class="sgp-sec-head">
        <span class="sgp-sec-name">全部</span>
        <span class="sgp-sec-count">{{ sections.normal.length }}</span>
      </div>
      <p v-if="!sections.normal.length" class="sgp-empty">书架还空着，先加入一本想读的书吧。</p>
      <div class="sgp-grid">
        <article
          v-for="b in sections.normal"
          :key="b.id"
          class="sgp-card"
          :class="{ 'is-private': isPrivate(b.id) }"
        >
          <button class="sgp-cover" type="button" :title="`打开《${b.title}》`" @click="openOrCompose(b)">
            <img v-if="b.cover" class="sgp-cover-img" :src="b.cover" :alt="b.title" />
            <span v-else class="sgp-cover-ph" :style="coverStyle(b.title)">{{ initials(b.title) }}</span>
            <svg class="sgp-ring" viewBox="0 0 36 36" aria-hidden="true">
              <circle class="sgp-ring-bg" cx="18" cy="18" r="15.5" pathLength="100" />
              <circle
                class="sgp-ring-fg"
                cx="18"
                cy="18"
                r="15.5"
                pathLength="100"
                :stroke-dasharray="`${progressPercent(b)} 100`"
              />
            </svg>
            <span class="sgp-ring-val">{{ progressPercent(b) }}%</span>
          </button>
          <div class="sgp-meta">
            <div class="sgp-name">{{ b.title }}</div>
            <div class="sgp-author">{{ b.author || '佚名' }}</div>
            <div class="sgp-tags">
              <span v-for="t in b.tags" :key="t" class="sgp-tag">
                {{ t }}<button class="sgp-tag-x" type="button" :title="`移除标签 ${t}`" @click.stop="removeTag(b, t)"><UiIcon name="close" /></button>
              </span>
              <template v-if="tagEditId === b.id">
                <input
                  v-model="tagDraft"
                  class="sgp-tag-input"
                  type="text"
                  placeholder="加标签，回车"
                  @keyup.enter="commitTag(b)"
                  @blur="commitTag(b)"
                />
                <button
                  v-for="qt in QUICK_TAGS"
                  :key="qt"
                  type="button"
                  class="sgp-tag-quick"
                  :disabled="(b.tags ?? []).includes(qt)"
                  :title="`快捷归入「${qt}」书类`"
                  @click.stop="quickAddTag(b, qt)"
                >{{ qt }}</button>
              </template>
              <button v-else class="sgp-tag-add" type="button" title="添加标签" @click.stop="startTagEdit(b.id)">＋</button>
            </div>
          </div>
          <div class="sgp-actions">
            <button
              class="sgp-act sgp-pin"
              :class="{ on: isPinned(b.id) }"
              type="button"
              :title="isPinned(b.id) ? '取消置顶' : '置顶'"
              :aria-pressed="isPinned(b.id)"
              @click="emit('toggle-pin', b.id)"
            >📌</button>
            <button
              class="sgp-act sgp-priv"
              :class="{ on: isPrivate(b.id) }"
              type="button"
              :title="isPrivate(b.id) ? '取消私密' : '设为私密'"
              :aria-pressed="isPrivate(b.id)"
              @click="emit('toggle-private', b.id)"
            >{{ isPrivate(b.id) ? '🔒' : '🔓' }}</button>
            <button v-if="hasBookContent(b.id)" class="sgp-read" type="button" @click="openReading(b)">阅读</button>
            <button v-else class="sgp-read sgp-compose" type="button" :data-test="`compose-${b.id}`" @click="openCompose(b)">补正文</button>
          </div>
        </article>
      </div>
    </div>

    <p v-if="sections.hiddenPrivate" class="sgp-hidden-note">
      另有 {{ sections.hiddenPrivate }} 本私密藏书已隐藏
    </p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import type { Book } from '../modules/reading/types'
import type { ShelfSort } from '../modules/reading/shelf-organizer'
import { progressPercent, shelfSections, shelfStats, toggleBookTag } from '../modules/reading/shelf-organizer'
import { hasBookContent } from '../modules/reading/book-content'

const props = withDefaults(
  defineProps<{
    books: Book[]
    pinnedIds?: string[]
    privateIds?: string[]
    sort?: ShelfSort
    showPrivate?: boolean
  }>(),
  {
    pinnedIds: () => [],
    privateIds: () => [],
    sort: 'manual',
    showPrivate: false,
  },
)

const emit = defineEmits<{
  (e: 'open-reading', id: string): void
  (e: 'compose', id: string): void
  (e: 'toggle-pin', id: string): void
  (e: 'toggle-private', id: string): void
  (e: 'update-tags', id: string, tags: string[]): void
}>()

// ---- 每卡片标签编辑（静读天下式灵活标签） ----
const tagEditId = ref('')
const tagDraft = ref('')

function startTagEdit(id: string): void {
  tagEditId.value = id
  tagDraft.value = ''
}

function removeTag(b: Book, t: string): void {
  emit('update-tags', b.id, toggleBookTag(b, t))
}

function commitTag(b: Book): void {
  const tokens = tagDraft.value.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean)
  tagEditId.value = ''
  tagDraft.value = ''
  if (!tokens.length) return
  const set = new Set(b.tags ?? [])
  for (const t of tokens) set.add(t)
  emit('update-tags', b.id, [...set])
}

// 预设书类快捷标签（谷子典·书籍字典类可归入，INCR-574 欧路前置）
const QUICK_TAGS = ['字典', '工具书', '古籍', '外语'] as const

function quickAddTag(b: Book, t: string): void {
  if ((b.tags ?? []).includes(t)) return
  const set = new Set(b.tags ?? [])
  set.add(t)
  emit('update-tags', b.id, [...set])
}

const sections = computed(() =>
  shelfSections(props.books, {
    pinnedIds: props.pinnedIds,
    privateIds: props.privateIds,
    showPrivate: props.showPrivate,
    sort: props.sort,
  }),
)

const stats = computed(() => shelfStats(props.books, props.pinnedIds, props.privateIds))

const isPinned = (id: string): boolean => props.pinnedIds.includes(id)
const isPrivate = (id: string): boolean => props.privateIds.includes(id)

/** 无封面图时按书名派生确定性渐变 + 首字，避免网络图片 */
function coverStyle(title: string): Record<string, string> {
  let h = 0
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) >>> 0
  const hue = h % 360
  return {
    background: `linear-gradient(135deg, hsl(${hue} 30% 36%), hsl(${(hue + 42) % 360} 28% 22%))`,
  }
}

function initials(title: string): string {
  const t = title.trim()
  if (!t) return '书'
  return t.slice(0, 2)
}

function openReading(b: Book): void {
  emit('open-reading', b.id)
}

/** 封面点击：有正文直接读，无正文进补正文（任意书都能读，不再静默失败） */
function openOrCompose(b: Book): void {
  if (hasBookContent(b.id)) emit('open-reading', b.id)
  else emit('compose', b.id)
}
function openCompose(b: Book): void {
  emit('compose', b.id)
}
</script>

<style scoped>
.sgp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.sgp-tools {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-md);
}

.sgp-stats {
  display: flex;
  gap: var(--hf-s-sm);
}

.sgp-stat {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
}

.sgp-section {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
}

.sgp-sec-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.sgp-sec-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.sgp-sec-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.sgp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  padding: var(--hf-s-md) 0;
}

.sgp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: var(--hf-s-md);
}

.sgp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: border-color var(--hf-motion-md), transform var(--hf-motion-sm);
}

.sgp-card:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  transform: translateY(-2px);
}

.sgp-card.is-private {
  border-style: dashed;
}

.sgp-cover {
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

.sgp-cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sgp-cover-ph {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: clamp(28px, 5vw, 40px);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-white-rgb), 0.82);
  letter-spacing: 2px;
}

.sgp-ring {
  position: absolute;
  right: var(--hf-s-xs);
  bottom: var(--hf-s-xs);
  width: 30px;
  height: 30px;
  transform: rotate(-90deg);
  pointer-events: none;
}

.sgp-ring-bg {
  fill: var(--hf-overlay-black-10);
  stroke: rgba(var(--hf-white-rgb), 0.18);
  stroke-width: 3;
}

.sgp-ring-fg {
  fill: none;
  stroke: #c49a5a;
  stroke-width: 3;
  stroke-linecap: round;
  transition: stroke-dasharray var(--hf-motion-xl);
}

.sgp-ring-val {
  position: absolute;
  right: var(--hf-s-xs);
  bottom: var(--hf-s-xs);
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  font-variant-numeric: tabular-nums;
  color: rgba(var(--hf-ink-white-rgb), 0.9);
  pointer-events: none;
}

.sgp-meta {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.sgp-name {
  font-size: var(--hf-f-sm);
  line-height: 1.4;
  color: rgba(var(--text-primary-rgb), 0.9);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  min-height: 2.8em;
}

.sgp-author {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sgp-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.sgp-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
}

.sgp-tag {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--text-primary-rgb), 0.6);
  white-space: nowrap;
}

.sgp-tag-x {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: var(--hf-f-xs);
  line-height: 1;
  padding: 0 0 0 var(--hf-s-xxs);
  opacity: 0.55;
}

.sgp-tag-x:hover {
  opacity: 1;
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.sgp-tag-input {
  width: 64px;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-black-7);
  color: var(--text-high);
  font-family: inherit;
}

.sgp-tag-input:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.85);
}

.sgp-tag-add {
  border: 1px dashed rgba(var(--accent-rgb), 0.35);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  line-height: 1;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
}

.sgp-tag-add:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text);
}

.sgp-tag-quick {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  cursor: pointer;
  font-size: var(--hf-f-micro);
  line-height: 1;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-family: inherit;
}

.sgp-tag-quick:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.sgp-tag-quick:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.sgp-act {
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: var(--hf-f-xs);
  line-height: 1;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  filter: grayscale(1) opacity(0.5);
  transition: filter var(--hf-motion-sm), background var(--hf-motion-sm);
}

.sgp-act:hover {
  background: rgba(var(--accent-rgb), 0.1);
}

.sgp-act.on {
  filter: none;
}

.sgp-compose { border-style: dashed; }
.sgp-read {
  margin-left: auto;
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  white-space: nowrap;
}

.sgp-read:hover {
  background: rgba(var(--accent-rgb), 0.2);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.sgp-hidden-note {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
  text-align: center;
}

@media (max-width: 600px) {
  .sgp-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .sgp-card {
    padding: 6px;
  }
  .sgp-name {
    font-size: var(--hf-f-base);
  }
  .sgp-read {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xs) var(--hf-s-sm);
  }
  .sgp-ring,
  .sgp-ring-val {
    width: 32px;
    height: 32px;
  }
}
</style>
