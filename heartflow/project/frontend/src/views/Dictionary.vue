<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance dictionary">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 眉标） -->
    <RoomLayout
      title="殿堂辞典"
      kicker="记录你的专属词汇"
      content-first
      data-enter
    >
      <template #meta>
        <div class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
          <div class="overview-card">
            <span class="ov-label">总词条</span>
            <span class="ov-value">{{ store.entries.length }}</span>
          </div>
          <div class="overview-card">
            <span class="ov-label">分类数</span>
            <span class="ov-value">{{ store.categories.length }}</span>
          </div>
          <div class="overview-card">
            <span class="ov-label">最新词条</span>
            <span class="ov-value">{{ store.latestWord }}</span>
          </div>
          <span v-if="!hasAnyStats" class="overview-empty">尚无词条 · 从下方记一个开始</span>
        </div>
      </template>

    <!-- D 批：知微阁 / 古典语引并入辞典阁，顶部 hub-nav 切内嵌视图 -->
    <div class="dc-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="dc-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="dc-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="dc-embedded-panel" data-test="embedded-panel">
      <div class="dc-embedded-bar">
        <button type="button" class="dc-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回辞典阁</button>
        <span class="dc-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- 搜索 + 分类筛选 + 排序 + 视图切换 -->
    <div v-if="!activeEmbedded" data-enter class="toolbar">
      <input class="search-input" v-model="searchQuery" placeholder="搜索词条或释义…" aria-label="搜索词条或释义" />
      <select class="cat-select" v-model="filterCategory" aria-label="按词条分类筛选" >
        <option value="">全部分类</option>
        <option v-for="cat in store.categories" :key="cat" :value="cat">{{ cat }}</option>
      </select>
      <div class="sort-toggle">
        <button class="sort-btn" :class="{ active: sortMode === 'name' }" @click="sortMode = 'name'" title="按名称排序">A-Z</button>
        <button class="sort-btn" :class="{ active: sortMode === 'time' }" @click="sortMode = 'time'" title="按时间排序">时</button>
      </div>
      <div class="sort-toggle" style="margin-left:var(--hf-s-xs)">
        <button class="sort-btn" :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'" title="词典视图">☰</button>
        <button class="sort-btn" :class="{ active: viewMode === 'shelf' }" @click="viewMode = 'shelf'" title="书架视图">▦</button>
      </div>
      <button class="hf-btn" @click="showEditor=true">+ 新词条</button>
      <button class="hf-btn dc-ghost-btn" @click="exportDict">导出</button>
      <button class="hf-btn dc-ghost-btn" @click="triggerImport">导入</button>
      <input ref="importInput" type="file" accept=".json,.txt" style="display:none" @change="importDict" aria-label="导入词典文件" />
    </div>

    <!-- 词典视图 -->
    <template v-if="viewMode === 'list'">
      <div data-enter class="entry-list" v-if="displayEntries.length">
        <div
          v-for="e in displayEntries"
          :key="e.id"
          class="entry-card"
          :class="entryCardClass(e)"
          role="button"
          tabindex="0"
          :aria-label="'编辑词条 ' + e.word"
          @click="editEntry(e)"
          @keydown.enter.prevent="editEntry(e)"
          @keydown.space.prevent="editEntry(e)"
        >
          <div class="entry-head">
            <span v-if="e.category" class="entry-cat-dot" :style="{ background: catColor(e.category) }"></span>
            <span class="entry-word">{{ e.word }}</span>
            <span v-if="e.category" class="entry-cat">{{ e.category }}</span>
            <span v-if="isNew(e)" class="entry-badge-new">新</span>
            <span v-if="e.status === 'archived'" class="entry-badge-archived">归档</span>
          </div>
          <p class="entry-def">{{ e.definition }}</p>
          <div class="entry-actions">
            <button class="archive-btn" v-if="e.status !== 'archived'" @click.stop="archiveEntry(e.id)">归档</button>
            <button class="archive-btn restore-btn" v-else @click.stop="unarchiveEntry(e.id)">恢复</button>
            <button class="tts-btn" v-if="ttsSupported" @click.stop="speakEntry(e)" :aria-label="'朗读 ' + e.word" title="朗读">🔊</button>
            <button aria-label="删除词条" class="del-btn" @click.stop="deleteEntry(e.id)"><UiIcon name="close" /></button>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="" title="还没有词条，点击上方按钮添加" :glow="false" cta-label="" />
    </template>

    <!-- 书架视图 -->
    <template v-else>
      <div data-enter class="shelf-view" v-if="shelfCategories.length">
        <div
          v-for="cat in shelfCategories"
          :key="cat.name"
          class="shelf-slot"
          :class="{ expanded: expandedShelf === cat.name }"
          @click="expandedShelf = expandedShelf === cat.name ? '' : cat.name"
         role="button" tabindex="0" @keydown.enter.self.prevent="expandedShelf = expandedShelf === cat.name ? '' : cat.name" @keydown.space.self.prevent="expandedShelf = expandedShelf === cat.name ? '' : cat.name">
          <div class="shelf-slot-header">
            <span class="shelf-cat-dot" :style="{ background: catColor(cat.name) }"></span>
            <span class="shelf-cat-name">{{ cat.name }}</span>
            <span class="shelf-cat-count">{{ cat.count }}</span>
          </div>
          <div v-if="expandedShelf === cat.name" class="shelf-entries">
            <div
              v-for="e in cat.entries"
              :key="e.id"
              class="shelf-entry-card"
              :class="entryCardClass(e)"
              @click.stop="editEntry(e)"
             role="button" tabindex="0" @keydown.enter.self.prevent.stop="editEntry(e)" @keydown.space.self.prevent.stop="editEntry(e)">
              <span class="entry-word">{{ e.word }}</span>
              <span class="entry-def-preview">{{ e.definition.slice(0, 60) }}{{ e.definition.length > 60 ? '…' : '' }}</span>
              <button class="tts-btn tts-btn--mini" v-if="ttsSupported" @click.stop="speakEntry(e)" :aria-label="'朗读 ' + e.word" title="朗读">🔊</button>
            </div>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="" title="还没有词条，点击上方按钮添加" :glow="false" cta-label="" />
    </template>

    <!-- 归档/活跃切换 -->
    <div data-enter class="archive-toggle-row" v-if="store.archivedEntries.length">
      <label class="archive-toggle-label">
        <input type="checkbox" v-model="showArchived" />
        <span>显示归档词条 ({{ store.archivedEntries.length }})</span>
      </label>
    </div>

    <!-- 统计 -->
    <div data-enter class="stats">共 {{ store.entries.length }} 条词条 · {{ store.categories.length }} 个分类</div>

    <!-- 字源随时查（INCR-04：拼音/部首/笔画查字） -->
    <HanziLookupPanel />

    <!-- 手写查字（INCR-178） -->
    <HandwritingPanel />

    <!-- 诗词卡片（wisdom/poetry 引擎：今日一诗/搜索/收藏/洞察，INCR-205） -->
    <PoetryPanel />

    <!-- 汉字档案画廊（hanzi 引擎：拼音/部首/笔画三入口+汉字档案概览/部首分布/洞察+收录到词库，INCR-206） -->
    <HanziGalleryPanel :collectable="true" @collect="onCollectHanzi" />

    <!-- 自定义字库（hanzi 引擎，把查过的字收进字库，INCR-186） -->
    <CustomHanziPanel />

    <!-- 每日荐字（word-mirror/daily-recommendation 引擎：每日一词/复习/主题包/个性化推荐，INCR-224） -->
    <DailyWordPanel :words="wordItems" />

    <!-- 词源网络（word-mirror/etymology 引擎：词源追溯/字根分解/同源词/共享词根/词源分布，INCR-305 补挂载孤儿组件） -->
    <EtymologyNetworkPanel />

    <!-- 语义网络（word-mirror/semantic-network 引擎：近义/反义/搭配/相关关系图+关联推荐+保存网络，INCR-306 补挂载孤儿组件） -->
    <SemanticNetworkPanel :words="wordItems" />

    <!-- 编辑模态框 -->
    <div data-enter v-if="showEditor" class="modal-overlay" @click.self="closeEditor">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="editingId ? '编辑词条' : '新词条'">
        <h3>{{ editingId ? '编辑词条' : '新词条' }}</h3>
        <input class="modal-input" v-model="editWord" placeholder="词条名称" aria-label="词条名称" />
        <textarea class="modal-textarea" v-model="editDef" placeholder="释义…" rows="4" aria-label="释义" ></textarea>
        <div class="modal-row">
          <input class="modal-input" v-model="editCategory" placeholder="分类（可选）" list="cat-suggestions" aria-label="分类" />
          <datalist id="cat-suggestions">
            <option v-for="cat in store.categories" :key="cat">{{ cat }}</option>
          </datalist>
        </div>
        <div class="modal-row tag-row">
          <input class="modal-input" v-model="editTagInput" placeholder="添加标签（回车确认）" @keydown.enter.prevent="addEditTag" aria-label="添加标签（回车确认）" />
        </div>
        <div class="tag-list" v-if="editTags.length">
          <span v-for="(t, i) in editTags" :key="i" class="tag-pill">{{ t }} <button aria-label="移除标签" @click="editTags.splice(i,1)" class="tag-remove"><UiIcon name="close" /></button></span>
        </div>
        <div class="modal-actions">
          <button class="hf-btn" @click="saveEntry">保存</button>
          <button class="hf-btn dc-ghost-btn" @click="closeEditor">取消</button>
        </div>
      </div>
    </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { showToast } from '../modules/toast'
import { usePersistedView } from '../modules/customization/room-layout-prefs'
import { useRouter, useRoute } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { getLocalDateKey } from '../utils/time'
import { useDictionaryStore, type DictEntry } from '../stores/dictionary'
import { speakText, isTtsSupported } from '../modules/tts'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import HanziLookupPanel from '../components/HanziLookupPanel.vue'
import HandwritingPanel from '../components/HandwritingPanel.vue'
import CustomHanziPanel from '../components/CustomHanziPanel.vue'
import PoetryPanel from '../components/PoetryPanel.vue'
import HanziGalleryPanel from '../components/HanziGalleryPanel.vue'
import DailyWordPanel from '../components/DailyWordPanel.vue'
import EtymologyNetworkPanel from '../components/EtymologyNetworkPanel.vue'
import SemanticNetworkPanel from '../components/SemanticNetworkPanel.vue'
import type { HanziEntry } from '../modules/hanzi'
import type { WordItem } from '../modules/word-mirror/word-mirror-store'

const { entranceRef, entranceClass } = useViewEntrance()
const store = useDictionaryStore()
// 手机端零值统计降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() => store.entries.length > 0)
const router = useRouter(); const route = useRoute()

// D 批：原 /wisdom /morphology 并入本房间为内嵌视图
const EMBEDDED_KEY = 'hf:dictionary:active-view'
const embeddedViews = [
  { id: 'wisdom', label: '知微阁', icon: '🔮', comp: defineAsyncComponent(() => import('./WisdomPavilion.vue')) },
  { id: 'morphology', label: '古典语引', icon: 'Ω', comp: defineAsyncComponent(() => import('./MorphologyAnalysis.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
const initEmbedded = route.query.view ?? getKV<string>(EMBEDDED_KEY, '')
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...route.query }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => route.query.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})

// 词条 → 字镜阁 WordItem 映射（每日荐字数据源，INCR-224）
const wordItems = computed<WordItem[]>(() =>
  store.activeEntries.map(e => ({
    id: e.id,
    word: e.word,
    definition: e.definition,
    proficiency: 3,
    favorite: false,
    createdAt: e.createdAt,
  })),
)

const searchQuery = ref('')
const filterCategory = ref('')
const sortMode = ref<'name' | 'time'>('name')
const viewMode = usePersistedView<'list' | 'shelf'>('dictionary', 'list')
const showArchived = ref(false)
const showEditor = ref(false)
const editingId = ref('')
const editWord = ref('')
const editDef = ref('')
const editCategory = ref('')
const editTags = ref<string[]>([])
const editTagInput = ref('')
const importInput = ref<HTMLInputElement>()
const expandedShelf = ref('')

// 语音朗读（TTS Provider 抽象层，默认 Web Speech；Breeze 等本地模型为可选扩展）
const ttsSupported = isTtsSupported()
function speakEntry(e: DictEntry) {
  speakText(`${e.word}。${e.definition}`)
}

// 7种预置暖色（根据分类名哈希分配）
const CAT_COLORS = [
  '#c8956c', '#b8864e', '#d4a574', '#a67c52',
  '#c49a6c', '#8b6914', '#b8956c',
]

function catColor(cat: string): string {
  let hash = 0
  for (let i = 0; i < cat.length; i++) {
    hash = ((hash << 5) - hash + cat.charCodeAt(i)) | 0
  }
  return CAT_COLORS[Math.abs(hash) % CAT_COLORS.length]
}

// 视觉演化：新词条（<7天）
function isNew(e: DictEntry): boolean {
  const age = Date.now() - new Date(e.createdAt).getTime()
  return age < 7 * 24 * 3600 * 1000
}

// 视觉演化：词条卡片样式类
function entryCardClass(e: DictEntry): string {
  const classes: string[] = []
  if (isNew(e)) classes.push('entry-new')
  if (e.status === 'archived') classes.push('entry-archived')
  return classes.join(' ')
}

const filteredEntries = computed(() => {
  const result = store.filterEntries(searchQuery.value || undefined, filterCategory.value || undefined)
  if (sortMode.value === 'time') {
    return [...result].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }
  return result
})

// 根据 showArchived 决定显示哪些词条
const displayEntries = computed(() => {
  if (showArchived.value) {
    return filteredEntries.value
  }
  return filteredEntries.value.filter(e => e.status !== 'archived')
})

// 书架视图：按分类分组
const shelfCategories = computed(() => {
  const entries = displayEntries.value
  const map = new Map<string, DictEntry[]>()
  for (const e of entries) {
    const cat = e.category || '未分类'
    if (!map.has(cat)) map.set(cat, [])
    map.get(cat)!.push(e)
  }
  const result = [...map.entries()].map(([name, items]) => ({
    name,
    count: items.length,
    entries: items.sort((a, b) => a.word.localeCompare(b.word, 'zh')),
  }))
  return result.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
})

function editEntry(e: { id: string; word: string; definition: string; category: string; tags?: string[] }) {
  editingId.value = e.id
  editWord.value = e.word
  editDef.value = e.definition
  editCategory.value = e.category
  editTags.value = e.tags ? [...e.tags] : []
  showEditor.value = true
}
function closeEditor() {
  showEditor.value = false
  editingId.value = ''
  editWord.value = ''
  editDef.value = ''
  editCategory.value = ''
  editTags.value = []
  editTagInput.value = ''
}

// Esc 关闭契约：词条编辑浮层（Esc 与「取消」同义，不落库）
useEscapeDismiss(() => showEditor.value, closeEditor)
useBodyScrollLock(() => showEditor.value)

function onCollectHanzi(entry: HanziEntry) {
  store.addEntry(
    entry.char,
    entry.meaning || `${entry.radical}部 ${entry.strokes}画`,
    '汉字',
    [entry.pinyin || '', entry.radical].filter(Boolean),
  )
}
function addEditTag() {
  const t = editTagInput.value.trim()
  if (t && !editTags.value.includes(t)) { editTags.value.push(t) }
  editTagInput.value = ''
}
function saveEntry() {
  if (!editWord.value.trim()) return
  if (editingId.value) {
    store.updateEntry(editingId.value, {
      word: editWord.value,
      definition: editDef.value,
      category: editCategory.value,
      tags: editTags.value,
    })
  } else {
    store.addEntry(editWord.value, editDef.value, editCategory.value, editTags.value)
  }
  closeEditor()
}
function deleteEntry(id: string) {
  store.deleteEntry(id)
}
function archiveEntry(id: string) {
  store.archiveEntry(id)
}
function unarchiveEntry(id: string) {
  store.unarchiveEntry(id)
}

function exportDict() {
  const data = store.exportDict()
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = `heartflow-dictionary-${getLocalDateKey()}.json`
  a.click(); URL.revokeObjectURL(url)
}
function triggerImport() { importInput.value?.click() }
function importDict(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]; if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const text = reader.result as string
      let result: { added: number; skipped: number }
      if (file.name.endsWith('.txt')) {
        // 纯文本导入：每行格式 "词条名：释义"
        const lines = text.split('\n').filter(l => l.trim())
        let added = 0
        for (const line of lines) {
          const colonIdx = line.indexOf('：') !== -1 ? line.indexOf('：') : line.indexOf(':')
          if (colonIdx === -1) continue
          const word = line.slice(0, colonIdx).trim()
          const def = line.slice(colonIdx + 1).trim()
          if (word && def) {
            // 检查去重
            const existing = store.entries.find(e => e.word === word)
            if (!existing) {
              store.addEntry(word, def)
              added++
            }
          }
        }
        result = { added, skipped: 0 }
      } else {
        result = store.importDict(text)
      }
      showToast(`导入完成，新增 ${result.added} 条词条`)
    } catch { showToast('导入失败：文件格式不正确', 'error') }
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<style scoped>
/* ============ 深夜食堂 · 暖琥珀主题 ============ */
.dictionary {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  position: relative;
  z-index: var(--hf-z-base);
  color: var(--text-high);
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .dictionary { max-width: var(--hf-content-width-wide, 860px); }
}
/* 环境光晕 */
.dictionary::before,
.dictionary::after {
  content: '';
  position: fixed;
  width: 480px;
  height: 480px;
  border-radius: 50%;
  pointer-events: none;
  z-index: calc(var(--hf-z-base) - 1);
}
.dictionary::before {
  top: -120px;
  left: -160px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
}
.dictionary::after {
  bottom: -120px;
  right: -160px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.05) 0%, transparent 70%);
}

/* ============ 概览卡片（头部已迁移至 RoomLayout，以下样式仍被 #meta 插槽复用） ============ */
.overview-cards {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
}
.overview-card {
  flex: 1;
  max-width: 140px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  backdrop-filter: blur(4px);
}
.ov-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  letter-spacing: 1px;
}
.ov-value {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ============ 工具栏 ============ */
.toolbar {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xl);
  flex-wrap: wrap;
}
.search-input {
  flex: 1;
  min-width: 140px;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.search-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.search-input::placeholder {
  color: var(--text-secondary);
}
.cat-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.cat-select:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
/* 排序切换 */
.sort-toggle {
  display: flex;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  overflow: hidden;
}
.sort-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.sort-btn.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.sort-btn + .sort-btn {
  border-left: 1px solid rgba(var(--accent-rgb), 0.12);
}
.dc-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.dc-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.35);
}
.dc-ghost-btn {
  border-color: rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-secondary);
}
.dc-ghost-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: rgba(var(--text-primary-rgb), 0.75);
  background: var(--bg-card);
}

/* ============ 词条列表 ============ */
.entry-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.entry-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--bg-card);
  cursor: pointer;
  position: relative;
  transition: all var(--hf-motion-lg);
}
.entry-card:hover {
  background: var(--bg-card-hover);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.entry-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.entry-word {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.entry-cat-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  opacity: 0.7;
}
.entry-cat {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.entry-def {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}
.del-btn {
  position: absolute;
  top: var(--hf-s-sm);
  right: 10px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: rgba(var(--text-primary-rgb), 0.04);
  color: var(--text-faint);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}
.del-btn:hover {
  color: var(--danger);
  background: rgba(var(--danger-rgb), 0.1);
}
.stats {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-top: var(--hf-s-lg);
  text-align: center;
}

/* ============ 模态框 ============ */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: var(--hf-overlay-black-13);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-panel);
}
.modal {
  width: 380px;
  max-width: 90vw;
  padding: var(--hf-s-2xl);
  max-height: 86vh;
  overflow-y: auto;
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-panel-rgb), 0.95);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  backdrop-filter: blur(12px);
}
.modal h3 {
  font-size: var(--hf-f-md);
  margin-bottom: var(--hf-s-lg);
  color: var(--text-high);
}
.modal-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  margin-bottom: var(--hf-s-sm);
  box-sizing: border-box;
  transition: border-color var(--hf-motion-md);
}
.modal-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.modal-input::placeholder {
  color: var(--text-secondary);
}
.modal-textarea {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  margin-bottom: var(--hf-s-sm);
  resize: vertical;
  box-sizing: border-box;
  transition: border-color var(--hf-motion-md);
}
.modal-textarea:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.modal-textarea::placeholder {
  color: var(--text-secondary);
}
.modal-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.modal-row .modal-input {
  flex: 1;
  margin-bottom: 0;
}
.modal-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

/* ============ 标签 ============ */
.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.tag-pill {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.tag-remove {
  width: 14px;
  height: 14px;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.5;
  transition: opacity var(--hf-motion-sm);
}
.tag-remove:hover { opacity: 1; }
.tag-row {
  margin-bottom: var(--hf-s-xs);
}
.tag-row .modal-input {
  margin-bottom: 0;
}

/* ============ 视觉演化 ============ */
/* 新词条（<7天）：边缘暖色光晕 */
.entry-card.entry-new {
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.08);
}
/* 归档词条：半透明 */
.entry-card.entry-archived {
  opacity: 0.55;
  background: rgba(var(--bg-panel-rgb), 0.5);
}

/* 新词条/归档徽章 */
.entry-badge-new {
  font-size: var(--hf-f-micro);
  padding: 0px var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
  margin-left: var(--hf-s-xs);
}
.entry-badge-archived {
  font-size: var(--hf-f-micro);
  padding: 0px var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--text-primary-rgb), 0.08);
  color: var(--text-secondary);
  margin-left: var(--hf-s-xs);
}

/* 归档/恢复按钮 */
.entry-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
  justify-content: flex-end;
}
.archive-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--text-primary-rgb), 0.08);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-sm);

  min-height: var(--hf-ctrl-mini);
}
.archive-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
}
.archive-btn.restore-btn:hover {
  border-color: rgba(var(--success-rgb), 0.2);
  color: var(--success);
}

/* 朗读按钮（TTS 抽象层接入，默认 Web Speech） */
.tts-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--text-primary-rgb), 0.08);
  background: transparent;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: var(--hf-f-micro);
  cursor: pointer;
  transition: color var(--hf-motion-md), border-color var(--hf-motion-md);
}
.tts-btn:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.2);
}
.tts-btn--mini {
  flex-shrink: 0;
  align-self: center;
  padding: 2px 6px;
}

/* 归档切换行 */
.archive-toggle-row {
  margin-top: var(--hf-s-md);
  text-align: center;
}
.archive-toggle-label {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  cursor: pointer;
}
.archive-toggle-label input {
  accent-color: var(--accent);
}

/* ============ 书架视图 ============ */
.shelf-view {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.shelf-slot {
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--bg-card);
  overflow: hidden;
  cursor: pointer;
  transition: all var(--hf-motion-lg);
}
.shelf-slot:hover {
  border-color: rgba(var(--accent-rgb), 0.15);
  background: var(--bg-card-hover);
}
.shelf-slot.expanded {
  border-color: rgba(var(--accent-rgb), 0.2);
}
.shelf-slot-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
}
.shelf-cat-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  opacity: 0.7;
}
.shelf-cat-name {
  flex: 1;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}
.shelf-cat-count {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.shelf-entries {
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
  padding: var(--hf-s-sm) var(--hf-s-md) var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.shelf-entry-card {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-black-4);
  cursor: pointer;
  transition: background var(--hf-motion-sm);
}
.shelf-entry-card:hover {
  background: rgba(var(--accent-rgb), 0.08);
}
.shelf-entry-card .entry-word {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
  flex-shrink: 0;
}
.shelf-entry-card .entry-def-preview {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.4;
}
.shelf-entry-card.entry-new {
  box-shadow: 0 0 8px rgba(var(--accent-rgb), 0.06);
}
.shelf-entry-card.entry-archived {
  opacity: 0.55;
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .overview-cards { gap: var(--hf-s-sm); }
  .overview-card { padding: var(--hf-s-md) var(--hf-s-sm); }
  .entry-list { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .overview-cards { flex-direction: column; }
}

@media (max-width: 480px) {
  .overview-cards { flex-direction: column; gap: var(--hf-s-xs); }
  .search-input { width: 100%; }
}

/* D 批：内嵌视图 hub-nav + embedded-panel */
.dc-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.dc-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.dc-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.dc-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.dc-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.dc-hub-icon { font-size: var(--hf-icon-sm); }
.dc-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.dc-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.dc-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.dc-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.dc-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.dc-embedded-title { font-size: var(--hf-f-sm); color: var(--text-secondary); }
@media (max-width: 639px) { .dc-hub-nav { gap: var(--hf-s-xxs); } .dc-hub-btn { padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-micro); } .dc-embedded-panel { padding: var(--hf-s-sm); } }

/* 手机首屏 IA：零值统计降为一行引导（桌面零变化） */
.overview-empty { display: none; }
@media (max-width: 639px) {
  .overview-cards--empty .overview-card,
  .stats-row--empty .stat-card,
  .stats-row--empty .stat-item { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
}
</style>