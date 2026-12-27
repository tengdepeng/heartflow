<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance bookmarks">
    <!-- 统一房间壳层 -->
    <RoomLayout
      title="书签入口架"
      kicker="收藏网络入口"
      content-first
      data-enter
    >
      <template #meta>
        <div class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
        <div class="overview-card">
          <span class="overview-num">{{ bookmarks.length }}</span>
          <span class="overview-label">总书签</span>
        </div>
        <div class="overview-card">
          <span class="overview-num">{{ activeBookmarks.length }}</span>
          <span class="overview-label">活跃</span>
        </div>
        <div class="overview-card">
          <span class="overview-num">{{ archivedBookmarks.length }}</span>
          <span class="overview-label">归档</span>
        </div>
        <div class="overview-card">
          <span class="overview-num">{{ folders.length }}</span>
          <span class="overview-label">分类数</span>
        </div>
          <span v-if="!hasAnyStats" class="overview-empty">尚无书签 · 从下方「+ 新书签」开始</span>
        </div>
      </template>

    <!-- 4D 书签房直达导入时的轻量引导：自带选择文件按钮，手机首屏不必再滑一屏找工具栏 -->
    <div v-if="importIntent" data-enter class="bm-import-intent">
      <span>从 4D 书签房直达 · 支持浏览器导出的 HTML / Chromium Bookmarks JSON（只读同步，不写回浏览器）</span>
      <button type="button" class="hf-btn bm-ghost-btn bm-import-intent-btn" @click="triggerImport">选择书签文件</button>
    </div>

    <!-- 视图切换 -->
    <div data-enter class="view-toggle">
      <button :class="['view-btn', { active: viewMode === 'drawer' }]" @click="viewMode = 'drawer'" title="抽屉柜视图">🗄 抽屉柜</button>
      <button :class="['view-btn', { active: viewMode === 'list' }]" @click="viewMode = 'list'" title="入口册视图">📋 入口册</button>
      <button :class="['view-btn', { active: viewMode === 'tagcloud' }]" @click="viewMode = 'tagcloud'" title="标签云视图">☁ 标签云</button>
    </div>

    <!-- 工具栏 -->
    <div data-enter class="toolbar">
      <input class="search-input" v-model="searchQuery" placeholder="搜索书签…" aria-label="搜索书签" />
      <select class="folder-select" v-model="filterFolder" aria-label="按分类筛选书签">
        <option value="">全部分类</option>
        <option v-for="f in folders" :key="f" :value="f">{{ f }}</option>
      </select>
      <select class="status-select" v-model="filterStatus" aria-label="按状态筛选书签">
        <option value="all">全部状态</option>
        <option value="active">活跃</option>
        <option value="archived">已归档</option>
      </select>
      <button type="button" class="hf-btn" @click="openAddForm">+ 新书签</button>
      <button type="button" class="hf-btn bm-ghost-btn" @click="exportBookmarks">导出</button>
      <button ref="importBtnRef" type="button" :class="['hf-btn', 'bm-ghost-btn', { 'bm-import-focus': importIntent }]" @click="triggerImport" title="支持心流工坊 JSON、浏览器导出的书签 HTML 与 Chromium Bookmarks JSON（只读同步，不写回浏览器）">导入 / 同步书签</button>
      <button type="button" :class="['hf-btn', 'bm-ghost-btn', 'bm-keeper-btn', { 'is-open': keeperOpen }]" @click="toggleKeeper" :title="keeperSupported ? '书签后台保活（点击展开）' : '后台保活需在桌面 / 安卓 App 内运行'">🛡 保活<span v-if="keeperStatus && keeperStatus.queued" class="bm-keeper-dot">{{ keeperStatus.queued }}</span></button>
      <input ref="importInput" type="file" accept=".json,.txt,.html,.htm" style="display:none" aria-label="导入或同步书签文件" @change="importBookmarks" />
    </div>

    <!-- 后台保活：点击才展开的紧凑卡 -->
    <div v-if="keeperOpen" data-enter class="bm-keeper-card" aria-label="书签后台保活">
      <div class="bm-keeper-head">
        <div class="bm-keeper-title">
          <span>🛡 后台保活</span>
          <span class="bm-keeper-sub">{{ keeperSummary(keeperStatus) }}</span>
        </div>
        <button type="button" :class="['bm-switch', { on: keeperStatus?.enabled }]" :disabled="!keeperSupported || keeperBusy" @click="toggleKeeperGlobal" :aria-pressed="!!keeperStatus?.enabled" aria-label="开关后台保活"><span /></button>
      </div>
      <div v-if="!keeperSupported" class="bm-keeper-note">当前为浏览器模式，后台保活仅在心流工坊桌面 / 安卓 App 内运行。</div>
      <template v-else>
        <div class="bm-keeper-row">
          <label class="bm-keeper-days">重抓周期
            <input type="number" min="1" max="365" :value="keeperDays" :disabled="keeperBusy" @change="onKeeperDaysChange" aria-label="后台保活重抓周期（天）" /> 天
          </label>
          <span class="bm-keeper-hint">正文有变化才新增本地版本；无变化仅更新检查时间</span>
        </div>
        <div v-if="keeperError" class="bm-keeper-err">{{ keeperError }}</div>
        <div v-if="keeperNotice" class="bm-keeper-notice">{{ keeperNotice }}</div>
        <div v-if="keeperStatus && keeperStatus.items.length" class="bm-keeper-list">
          <div v-for="item in keeperStatus.items" :key="item.url" class="bm-keeper-item">
            <div class="bm-keeper-item-main">
              <span :class="['bm-k-dot', item.last_error ? 'err' : item.version_count ? 'ok' : 'idle']" />
              <span class="bm-k-title" :title="item.url">{{ item.title || item.url }}</span>
              <span class="bm-k-meta">{{ item.version_count ? `${item.version_count} 版` : '未留存' }} · {{ formatKeeperTime(item.last_checked_at) }}</span>
            </div>
            <div class="bm-keeper-item-acts">
              <button type="button" :disabled="keeperBusy" @click="onKeeperRefresh(item.url)" title="立即重抓">重抓</button>
              <button v-if="item.version_count" type="button" @click="onKeeperVersions(item)" title="离线查看历史快照">版本</button>
              <button type="button" :disabled="keeperBusy" @click="onKeeperToggleItem(item)" :title="item.enabled ? '暂停此条' : '恢复此条'">{{ item.enabled ? '暂停' : '恢复' }}</button>
              <button type="button" :disabled="keeperBusy" @click="onKeeperRemove(item)" title="删除此条保活状态与本地快照">删</button>
            </div>
          </div>
        </div>
        <div v-else class="bm-keeper-empty">还没有保活条目 · 添加书签后会自动纳入</div>
      </template>

      <div v-if="keeperPreview" class="bm-keeper-preview">
        <div class="bm-keeper-preview-head">
          <span>{{ keeperPreview.title }} · 离线快照</span>
          <div class="bm-keeper-preview-acts">
            <button v-for="v in keeperPreview.versions" :key="v.version_no" type="button" :class="['bm-v-btn', { active: keeperPreview.current === v.version_no }]" @click="onKeeperSelectVersion(v.version_no)">v{{ v.version_no }}</button>
            <button type="button" class="bm-v-close" @click="keeperPreview = null" aria-label="关闭离线快照">×</button>
          </div>
        </div>
        <iframe class="bm-keeper-frame" sandbox="" :srcdoc="keeperPreview.html" title="离线快照预览" />
      </div>
    </div>

    <!-- 添加/编辑表单 -->
    <div data-enter v-if="showAddForm" class="add-form">
      <div class="form-row">
        <input class="form-input" v-model="editUrl" placeholder="URL（必填）" aria-label="书签网址 URL" @keydown.enter="saveBookmark" />
        <input class="form-input" v-model="editTitle" placeholder="标题" aria-label="书签标题" @keydown.enter="saveBookmark" />
      </div>
      <div class="form-row">
        <input class="form-input" v-model="editFolder" placeholder="分类（可选）" aria-label="书签分类" list="folder-suggestions" />
        <datalist id="folder-suggestions">
          <option v-for="f in folders" :key="f">{{ f }}</option>
        </datalist>
        <input class="form-input" v-model="editTags" placeholder="标签，逗号分隔" aria-label="书签标签，逗号分隔" />
      </div>
      <div class="form-row">
        <input class="form-input" v-model="editDescription" placeholder="简短描述（可选）" aria-label="书签简短描述" />
      </div>
      <div class="form-row">
        <textarea class="form-textarea" v-model="editNote" placeholder="私人备注（可选）" aria-label="书签私人备注" rows="2" />
      </div>
      <div class="form-actions">
        <button type="button" class="hf-btn" @click="saveBookmark">{{ editingId ? '更新' : '放入抽屉' }}</button>
        <button type="button" class="hf-btn bm-ghost-btn" @click="cancelEdit">取消</button>
      </div>
    </div>

    <!-- 分类统计 -->
    <div data-enter class="folder-stats" v-if="viewMode !== 'tagcloud'">
      <span v-for="(count, folder) in folderStats" :key="folder" class="folder-stat" role="button" tabindex="0" :aria-label="'筛选分类 ' + (folder || '未分类')" @click="filterFolder = folder || ''" @keydown.enter.prevent="filterFolder = folder || ''" @keydown.space.prevent="filterFolder = folder || ''">
        <span class="folder-dot" :style="{ background: folderColor(folder) }"></span>
        {{ folder || '未分类' }} ({{ count }})
      </span>
    </div>

    <!-- ===== 抽屉柜视图 ===== -->
    <div data-enter v-if="viewMode === 'drawer'" class="drawer-cabinet">
      <div v-for="folder in folderDrawers" :key="folder.name" class="drawer-group">
        <div class="drawer-header" role="button" tabindex="0" :aria-label="'展开或收起文件夹 ' + (folder.name || '未分类')" :aria-expanded="openDrawers.has(folder.name)" @click="toggleDrawer(folder.name)" @keydown.enter.prevent="toggleDrawer(folder.name)" @keydown.space.prevent="toggleDrawer(folder.name)" :style="{ borderLeftColor: folderColor(folder.name) }">
          <span class="drawer-handle" :style="{ background: folderColor(folder.name) }"></span>
          <span class="drawer-name">{{ folder.name || '未分类' }}</span>
          <span class="drawer-count">{{ folder.bookmarks.length }}</span>
          <span class="drawer-arrow" :class="{ open: openDrawers.has(folder.name) }">▼</span>
        </div>
        <div v-if="openDrawers.has(folder.name)" class="drawer-content">
          <div v-for="b in folder.bookmarks" :key="b.bookmark_id" class="bookmark-card" :class="cardClass(b)" role="button" tabindex="0" :aria-label="'翻转书签 ' + b.title" :aria-pressed="flippedCards.has(b.bookmark_id)" @click="toggleCardFlip(b.bookmark_id)" @keydown.enter.self.prevent="toggleCardFlip(b.bookmark_id)" @keydown.space.self.prevent="toggleCardFlip(b.bookmark_id)">
            <div class="card-inner" :class="{ flipped: flippedCards.has(b.bookmark_id) }">
              <!-- 正面 -->
              <div class="card-front">
                <span class="bm-icon">{{ b.favicon || '📎' }}</span>
                <div class="bm-info">
                  <span class="hf-panel-title bm-title">{{ b.title || b.url }}</span>
                  <span class="bm-url">{{ b.url }}</span>
                </div>
                <span v-if="b.folder" class="bm-folder" :style="{ background: folderColor(b.folder) + '20', color: folderColor(b.folder) }">{{ b.folder }}</span>
                <span class="bm-time">{{ fmt(b.created_at) }}</span>
              </div>
              <!-- 背面 -->
              <div class="card-back">
                <div class="card-back-content">
                  <p v-if="b.description" class="back-desc">{{ b.description }}</p>
                  <p v-if="b.note" class="back-note">📝 {{ b.note }}</p>
                  <div class="back-meta">
                    <span>访问 {{ b.visit_count || 0 }} 次</span>
                    <span v-if="b.last_visited_at">最近: {{ fmt(b.last_visited_at) }}</span>
                  </div>
                  <div v-if="b.tags && b.tags.length" class="back-tags">
                    <span v-for="t in b.tags" :key="t" class="back-tag">{{ t }}</span>
                  </div>
                  <div class="back-actions">
                    <button class="hf-btn hf-btn--sm" @click.stop="openBookmark(b)">打开</button>
                    <button class="hf-btn hf-btn--sm bm-ghost-btn" @click.stop="editBookmark(b)">编辑</button>
                    <button v-if="b.status !== 'archived'" class="hf-btn hf-btn--sm bm-ghost-btn" @click.stop="archiveBookmark(b.bookmark_id)">归档</button>
                    <button v-else class="hf-btn hf-btn--sm bm-ghost-btn" @click.stop="unarchiveBookmark(b.bookmark_id)">取回</button>
                    <button class="hf-btn hf-btn--sm del-btn-text" @click.stop="deleteBookmark(b.bookmark_id)">删除</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 入口册视图 ===== -->
    <div data-enter v-if="viewMode === 'list'" class="entry-book">
      <div v-for="b in filteredBookmarks" :key="b.bookmark_id" class="entry-row hf-press" :class="{ archived: b.status === 'archived' }" role="button" tabindex="0" :aria-label="'打开书签 ' + (b.title || b.url)" @click="openBookmark(b)" @keydown.enter.prevent="openBookmark(b)" @keydown.space.prevent="openBookmark(b)">
        <span class="entry-icon">{{ b.favicon || '📎' }}</span>
        <div class="entry-info">
          <span class="entry-title">{{ b.title || b.url }}</span>
          <span class="entry-domain">{{ extractDomain(b.url) }}</span>
        </div>
        <span v-if="b.folder" class="entry-folder-dot" :style="{ background: folderColor(b.folder) }"></span>
        <span class="entry-time">{{ fmt(b.created_at) }}</span>
        <span v-if="b.visit_count" class="entry-visits">{{ b.visit_count }}次</span>
      </div>
    </div>

    <!-- ===== 标签云视图 ===== -->
    <div data-enter v-if="viewMode === 'tagcloud'" class="tag-cloud-view">
      <div class="tag-cloud">
        <span v-for="tag in tagCloud" :key="tag.name" class="cloud-tag hf-press" :class="{ active: filterTag === tag.name }" :style="{ fontSize: tag.size + 'px', opacity: 0.4 + tag.weight * 0.6 }" role="button" tabindex="0" :aria-pressed="filterTag === tag.name" :aria-label="'切换标签筛选 ' + tag.name" @click="toggleTagFilter(tag.name)" @keydown.enter.prevent="toggleTagFilter(tag.name)" @keydown.space.prevent="toggleTagFilter(tag.name)">
          {{ tag.name }}
          <span class="cloud-tag-count">{{ tag.count }}</span>
        </span>
      </div>
      <div v-if="filterTag" class="tag-filter-label">
        筛选标签: <strong>{{ filterTag }}</strong>
        <button class="hf-btn hf-btn--sm bm-ghost-btn" @click="filterTag = ''">清除</button>
      </div>
      <div v-if="tagFilteredBookmarks.length" class="tag-results">
        <div v-for="b in tagFilteredBookmarks" :key="b.bookmark_id" class="bookmark-card" :class="cardClass(b)">
          <span class="bm-icon">{{ b.favicon || '📎' }}</span>
          <div class="bm-info">
            <span class="hf-panel-title bm-title">{{ b.title || b.url }}</span>
            <span class="bm-url">{{ b.url }}</span>
          </div>
          <button class="hf-btn hf-btn--sm" @click.stop="openBookmark(b)">打开</button>
        </div>
      </div>
      <EmptyState v-else-if="filterTag" icon="" title="没有匹配的书签" :glow="false" cta-label="" />
    </div>

    <!-- 归档柜 (抽屉柜视图底部) -->
    <div data-enter v-if="viewMode === 'drawer' && archivedBookmarks.length" class="archive-cabinet">
      <div class="archive-header" role="button" tabindex="0" :aria-label="'展开或收起归档柜'" :aria-expanded="showArchive" @click="showArchive = !showArchive" @keydown.enter.prevent="showArchive = !showArchive" @keydown.space.prevent="showArchive = !showArchive">
        <span class="archive-icon">📦</span>
        <span class="archive-label">归档柜</span>
        <span class="archive-count">{{ archivedBookmarks.length }}</span>
        <span class="drawer-arrow" :class="{ open: showArchive }">▼</span>
      </div>
      <div v-if="showArchive" class="archive-content">
        <div v-for="b in archivedBookmarks" :key="b.bookmark_id" class="bookmark-card archived-card">
          <span class="bm-icon">{{ b.favicon || '📎' }}</span>
          <div class="bm-info">
            <span class="hf-panel-title bm-title">{{ b.title || b.url }}</span>
            <span class="bm-url">{{ b.url }}</span>
          </div>
          <button class="hf-btn hf-btn--sm bm-ghost-btn" @click.stop="unarchiveBookmark(b.bookmark_id)">取回</button>
        </div>
      </div>
    </div>

    <EmptyState v-if="viewMode === 'list' && !filteredBookmarks.length" icon="" title="还没有书签，添加一个吧" :glow="false" cta-label="" />
    <div data-enter class="stats">共 {{ bookmarks.length }} 个书签（{{ activeBookmarks.length }} 活跃 · {{ archivedBookmarks.length }} 归档）</div>

    <!-- 网页剪藏（bookmarks·clip） -->
    <ClipPanel />

    <!-- 收藏气象（INCR-288 补挂载孤儿组件 BookmarkArchivePanel：已读/回访/整理三轴 + 健康徽章 + 概览 + 类型分布 + 今日最值得打开 + 温和洞察，消费 modules/bookmarks/bookmarks-analytics 纯函数，引擎应用库内唯一） -->
    <div data-enter class="bm-archive">
      <BookmarkArchivePanel :bookmarks="bookmarks" @open="openBookmark" />
    </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick, inject } from 'vue'
import { routeLocationKey } from 'vue-router'
import { usePersistedView } from '../modules/customization/room-layout-prefs'
import { useBookmarks } from '../modules/bookmarks'
import type { Bookmark } from '../modules/bookmarks'
import {
  clampKeeperDays, formatKeeperTime, keeperSummary,
  getKeeperStatus, setKeeperGlobal, setKeeperItem, refreshKeeperItem,
  listKeeperVersions, readKeeperVersion, removeKeeperItem,
} from '../modules/bookmarks/keeper'
import type { KeeperState, KeeperStatus, KeeperVersion } from '../modules/bookmarks/keeper'
import { isTauriRuntime } from '../utils/platform'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useBookmarkViews } from '../modules/bookmarks/use-bookmark-views'
import { useBookmarkActions } from '../modules/bookmarks/use-bookmark-actions'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import ClipPanel from '../components/ClipPanel.vue'
import BookmarkArchivePanel from '../components/BookmarkArchivePanel.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const route = inject(routeLocationKey, null)
const importIntent = computed(() => route?.query?.intent === 'import')
const importBtnRef = ref<HTMLButtonElement | null>(null)
const { bookmarks, load, save } = useBookmarks()
onMounted(() => {
  load()
  if (importIntent.value) void nextTick(() => importBtnRef.value?.focus({ preventScroll: true }))
})
// 手机端把四张 0 值卡降为一行引导；桌面仍显示原始统计，不改变数据口径
const hasAnyStats = computed(() => bookmarks.value.length > 0)

const searchQuery = ref('')
const filterFolder = ref('')
const filterStatus = ref<'all' | 'active' | 'archived'>('all')
const filterTag = ref('')
const viewMode = usePersistedView<'drawer' | 'list' | 'tagcloud'>('bookmarks', 'drawer')
const openDrawers = ref<Set<string>>(new Set())
const flippedCards = ref<Set<string>>(new Set())
const showArchive = ref(false)

const folderColors = ['#a07c8c', '#5ab8a0', '#f0c040', '#8a9a7a', '#d98c7a', '#cf8b6b', '#b5707a', '#6b9fc4']
function folderColor(folder: string): string {
  if (!folder) return folderColors[0]
  let hash = 0; for (let i = 0; i < folder.length; i++) hash = folder.charCodeAt(i) + ((hash << 5) - hash)
  return folderColors[Math.abs(hash) % folderColors.length]
}

const views = useBookmarkViews({ bookmarks, searchQuery, filterFolder, filterStatus, filterTag })
const {
  activeBookmarks, archivedBookmarks, folders, folderStats,
  filteredBookmarks, tagFilteredBookmarks, folderDrawers, tagCloud,
} = views
const actions = useBookmarkActions({ bookmarks, save, folderColor, flippedCards })
const {
  showAddForm, editingId, editUrl, editTitle, editFolder, editTags, editDescription, editNote, importInput,
  openAddForm, editBookmark, cancelEdit, saveBookmark, openBookmark,
  archiveBookmark, unarchiveBookmark, deleteBookmark, exportBookmarks, triggerImport, importBookmarks,
} = actions

function toggleDrawer(folder: string) {
  if (openDrawers.value.has(folder)) openDrawers.value.delete(folder)
  else openDrawers.value.add(folder)
  openDrawers.value = new Set(openDrawers.value)
}
// 抽屉柜默认折叠：用户一输入搜索词就自动展开有命中的抽屉，否则「搜到了却看不见」
watch(searchQuery, (q) => {
  if (!q.trim()) return
  const names = folderDrawers.value.filter((d) => d.bookmarks.length).map((d) => d.name)
  if (names.length) openDrawers.value = new Set([...openDrawers.value, ...names])
})
function toggleCardFlip(id: string) {
  if (flippedCards.value.has(id)) flippedCards.value.delete(id)
  else flippedCards.value.add(id)
  flippedCards.value = new Set(flippedCards.value)
}
function toggleTagFilter(tag: string) { filterTag.value = filterTag.value === tag ? '' : tag }
function cardClass(b: Bookmark) {
  const days = (Date.now() - new Date(b.created_at).getTime()) / (1000 * 60 * 60 * 24)
  const isNew = days < 7
  const isFrequent = (b.visit_count || 0) >= 5
  const isStale = days > 90 && (b.visit_count || 0) === 0
  return {
    'new-bookmark': isNew && b.status === 'active',
    'frequent-bookmark': isFrequent && b.status === 'active',
    'stale-bookmark': isStale && b.status === 'active',
    'archived-card': b.status === 'archived',
  }
}
function extractDomain(url: string): string {
  try { return new URL(url).hostname } catch { return url }
}
function fmt(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ---- 后台保活（点击才展开的紧凑卡） ----
interface KeeperPreview {
  url: string
  title: string
  versions: KeeperVersion[]
  current: number
  html: string
}
const keeperSupported = computed(() => isTauriRuntime())
const keeperOpen = ref(false)
const keeperStatus = ref<KeeperStatus | null>(null)
const keeperDays = ref(7)
const keeperBusy = ref(false)
const keeperError = ref('')
const keeperNotice = ref('')
const keeperPreview = ref<KeeperPreview | null>(null)
let keeperPollTimer: ReturnType<typeof setInterval> | null = null

async function loadKeeperStatus(): Promise<void> {
  if (!keeperSupported.value) return
  const status = await getKeeperStatus()
  keeperStatus.value = status
  if (status) keeperDays.value = clampKeeperDays(status.interval_days)
}

function toggleKeeper(): void {
  keeperOpen.value = !keeperOpen.value
}

async function toggleKeeperGlobal(): Promise<void> {
  keeperBusy.value = true
  keeperError.value = ''
  keeperNotice.value = ''
  try {
    const ok = await setKeeperGlobal({ enabled: !keeperStatus.value?.enabled })
    if (!ok) keeperError.value = '设置失败，请重试'
    await loadKeeperStatus()
  } finally {
    keeperBusy.value = false
  }
}

async function onKeeperDaysChange(e: Event): Promise<void> {
  const days = clampKeeperDays((e.target as HTMLInputElement).value)
  keeperDays.value = days
  keeperBusy.value = true
  keeperError.value = ''
  try {
    const ok = await setKeeperGlobal({ intervalDays: days })
    if (!ok) keeperError.value = '周期设置失败，请重试'
    await loadKeeperStatus()
  } finally {
    keeperBusy.value = false
  }
}

async function onKeeperRefresh(url: string): Promise<void> {
  keeperBusy.value = true
  keeperError.value = ''
  keeperNotice.value = ''
  try {
    const res = await refreshKeeperItem(url)
    if (res) keeperNotice.value = res.message
    else keeperError.value = '重抓失败（离线或站点不可达时请稍后重试）'
    await loadKeeperStatus()
  } finally {
    keeperBusy.value = false
  }
}

async function onKeeperVersions(item: KeeperState): Promise<void> {
  keeperError.value = ''
  const versions = await listKeeperVersions(item.url)
  if (!versions.length) {
    keeperError.value = '暂无本地快照'
    return
  }
  const html = await readKeeperVersion(item.url, versions[0].version_no)
  if (html === null) {
    keeperError.value = '快照读取失败'
    return
  }
  keeperPreview.value = {
    url: item.url,
    title: item.title || item.url,
    versions,
    current: versions[0].version_no,
    html,
  }
}

async function onKeeperSelectVersion(versionNo: number): Promise<void> {
  const preview = keeperPreview.value
  if (!preview) return
  const html = await readKeeperVersion(preview.url, versionNo)
  if (html === null) {
    keeperError.value = '快照读取失败'
    return
  }
  keeperPreview.value = { ...preview, current: versionNo, html }
}

async function onKeeperToggleItem(item: KeeperState): Promise<void> {
  keeperBusy.value = true
  keeperError.value = ''
  try {
    await setKeeperItem(item.url, { enabled: !item.enabled })
    await loadKeeperStatus()
  } finally {
    keeperBusy.value = false
  }
}

async function onKeeperRemove(item: KeeperState): Promise<void> {
  keeperBusy.value = true
  keeperError.value = ''
  try {
    await removeKeeperItem(item.url)
    if (keeperPreview.value?.url === item.url) keeperPreview.value = null
    await loadKeeperStatus()
  } finally {
    keeperBusy.value = false
  }
}

watch(keeperOpen, (open) => {
  if (keeperPollTimer) { clearInterval(keeperPollTimer); keeperPollTimer = null }
  if (open && keeperSupported.value) {
    void loadKeeperStatus()
    keeperPollTimer = setInterval(() => void loadKeeperStatus(), 30000)
  }
})
onUnmounted(() => {
  if (keeperPollTimer) clearInterval(keeperPollTimer)
})
</script>


<style scoped>
.bookmarks {
  max-width: 720px;
  margin: 0 auto;
  position: relative;
  background: transparent;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 720px, wide screens follow user setting */
@media (min-width: 1024px) {
  .bookmarks { max-width: var(--hf-content-width-wide, 860px); }
}

.bookmarks :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

.bookmarks::before {
  content: '';
  position: fixed;
  top: -40%;
  left: 50%;
  transform: translateX(-50%);
  width: 700px;
  height: 700px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04) 0%, transparent 65%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}


/* ===== 概览卡片 ===== */
.overview-cards {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
}
.overview-card {
  flex: 1;
  max-width: 120px;
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  transition: border-color var(--hf-motion-md);
}
.overview-card:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
}
.overview-num {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.overview-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.overview-empty {
  display: none;
}

/* ===== 视图切换 ===== */
.view-toggle {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-lg);
  position: relative;
  z-index: var(--hf-z-raised);
  justify-content: center;
}
.view-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.view-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--text-high);
}
.view-btn.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}

/* ===== 工具栏 ===== */
.toolbar {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  flex-wrap: wrap;
  align-items: center;
  position: relative;
  z-index: var(--hf-z-raised);
}
.search-input {
  flex: 1;
  min-width: 120px;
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
.folder-select, .status-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.bm-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.bm-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
}
.bm-ghost-btn {
  border-color: rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-secondary);
}
.bm-ghost-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--text-high);
}
.bm-import-focus {
  border-color: rgba(var(--accent-rgb), 0.72);
  color: var(--text-high);
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.16);
}
.bm-import-intent {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  flex-wrap: wrap;
  margin: 0 0 12px;
  padding: 9px 14px;
  border: 1px solid rgba(var(--accent-rgb), 0.36);
  border-radius: 10px;
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.55;
}
.bm-import-intent-btn { flex: 0 0 auto; }

/* 后台保活：紧凑点击卡 */
.bm-keeper-btn { position: relative; }
.bm-keeper-btn.is-open {
  border-color: var(--glass-border-strong, rgba(var(--accent-rgb), 0.46));
  color: var(--text-high);
}
.bm-keeper-dot {
  margin-left: 5px;
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--text-high);
  font-size: 10px;
}
.bm-keeper-card {
  margin: 0 0 14px;
  padding: 12px 14px;
  border: 1px solid var(--glass-border, rgba(var(--accent-rgb), 0.24));
  border-radius: 12px;
  background: var(--glass-bg, var(--card-bg));
  backdrop-filter: blur(18px) saturate(135%);
  -webkit-backdrop-filter: blur(18px) saturate(135%);
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.5;
}
.bm-keeper-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.bm-keeper-title {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--text-high);
  font-weight: 600;
}
.bm-keeper-sub {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 400;
}
.bm-switch {
  flex: none;
  width: 34px;
  height: 19px;
  padding: 2px;
  border: 1px solid var(--glass-border, rgba(var(--accent-rgb), 0.24));
  border-radius: 999px;
  background: var(--glass-surface, rgba(var(--accent-rgb), 0.04));
  cursor: pointer;
  transition: background 0.2s ease;
}
.bm-switch span {
  display: block;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: transform 0.2s ease, background 0.2s ease;
}
.bm-switch.on { background: rgba(var(--accent-rgb), 0.32); }
.bm-switch.on span { transform: translateX(15px); background: var(--text-high); }
.bm-switch:disabled { opacity: 0.5; cursor: not-allowed; }
.bm-keeper-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}
.bm-keeper-days {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
}
.bm-keeper-days input {
  width: 56px;
  padding: 2px 6px;
  border: 1px solid var(--glass-border, rgba(var(--accent-rgb), 0.24));
  border-radius: 6px;
  background: var(--glass-surface, transparent);
  color: var(--text-high);
  font-size: 12px;
  text-align: center;
}
.bm-keeper-hint, .bm-keeper-note, .bm-keeper-empty {
  color: var(--text-muted);
  font-size: 11.5px;
}
.bm-keeper-note, .bm-keeper-empty { margin-top: 10px; }
.bm-keeper-err, .bm-keeper-notice { margin-top: 8px; font-size: 11.5px; }
.bm-keeper-err { color: var(--text-danger, #e8897a); }
.bm-keeper-notice { color: var(--text-high); }
.bm-keeper-list {
  margin-top: 10px;
  max-height: 232px;
  overflow-y: auto;
  border-top: 1px solid var(--glass-border-faint, rgba(var(--accent-rgb), 0.13));
}
.bm-keeper-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 0;
  border-bottom: 1px solid var(--glass-border-faint, rgba(var(--accent-rgb), 0.13));
}
.bm-keeper-item-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}
.bm-k-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-muted);
}
.bm-k-dot.ok { background: #6fb89b; }
.bm-k-dot.err { background: var(--text-danger, #e8897a); }
.bm-k-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-high);
  max-width: 48%;
}
.bm-k-meta {
  color: var(--text-muted);
  font-size: 11px;
  white-space: nowrap;
}
.bm-keeper-item-acts {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}
.bm-keeper-item-acts button, .bm-v-btn, .bm-v-close {
  padding: 2px 7px;
  border: 1px solid var(--glass-border-faint, rgba(var(--accent-rgb), 0.13));
  border-radius: 6px;
  background: var(--glass-surface, transparent);
  color: var(--text-secondary);
  font-size: 11px;
  cursor: pointer;
}
.bm-keeper-item-acts button:hover, .bm-v-btn:hover, .bm-v-close:hover { color: var(--text-high); }
.bm-keeper-item-acts button:disabled { opacity: 0.45; cursor: not-allowed; }
.bm-keeper-preview {
  margin-top: 12px;
  border: 1px solid var(--glass-border, rgba(var(--accent-rgb), 0.24));
  border-radius: 10px;
  overflow: hidden;
}
.bm-keeper-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  background: var(--glass-surface, rgba(var(--accent-rgb), 0.04));
  color: var(--text-high);
  font-size: 11.5px;
}
.bm-keeper-preview-acts { display: flex; align-items: center; gap: 4px; }
.bm-v-btn.active { border-color: rgba(var(--accent-rgb), 0.6); color: var(--text-high); }
.bm-keeper-frame {
  display: block;
  width: 100%;
  height: 260px;
  border: 0;
  background: #fff;
}
@media (max-width: 560px) {
  .bm-keeper-item { flex-wrap: wrap; }
  .bm-k-title { max-width: 62%; }
  .bm-keeper-item-acts { margin-left: 13px; }
}
.bm-btn-sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);

  min-height: var(--hf-ctrl-mini);
}
.del-btn-text {
  border-color: rgba(var(--error-rgb), 0.15);
  background: transparent;
  color: rgba(var(--error-rgb), 0.6);
}
.del-btn-text:hover {
  border-color: rgba(var(--error-rgb), 0.3);
  background: rgba(var(--error-rgb), 0.08);
  color: var(--error);
}

/* ===== 添加表单 ===== */
.add-form {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  margin-bottom: var(--hf-s-lg);
  position: relative;
  z-index: var(--hf-z-raised);
}
.form-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.form-input {
  flex: 1;
  min-width: 120px;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-input);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.form-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.form-textarea {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-input);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  resize: vertical;
  transition: border-color var(--hf-motion-md);
}
.form-textarea:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.form-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

/* ===== 分类统计 ===== */
.folder-stats {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-lg);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  position: relative;
  z-index: var(--hf-z-raised);
}
.folder-stat {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  transition: background var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.folder-stat:hover {
  background: rgba(var(--accent-rgb), 0.06);
}
.folder-stat:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.08);
}
.folder-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

/* ===== 抽屉柜视图 ===== */
.drawer-cabinet {
  position: relative;
  z-index: var(--hf-z-raised);
}
.drawer-group {
  margin-bottom: var(--hf-s-xs);
}
.drawer-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border-left: 3px solid rgba(var(--accent-rgb), 0.2);
  background: var(--bg-card);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.drawer-header:hover {
  background: rgba(var(--accent-rgb), 0.04);
}
.drawer-header:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.04);
}
.drawer-handle {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  opacity: 0.7;
}
.drawer-name {
  flex: 1;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}
.drawer-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.08);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}
.drawer-arrow {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  transition: transform var(--hf-motion-xl);
}
.drawer-arrow.open {
  transform: rotate(180deg);
}
.drawer-content {
  padding: var(--hf-s-sm) 0 var(--hf-s-sm) var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  animation: drawerOpen var(--hf-motion-2xl) var(--hf-ease-out);
}
@keyframes drawerOpen {
  from { opacity: 0; transform: translateY(-10px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ===== 书签卡片 ===== */
.bookmark-card {
  perspective: 800px;
  cursor: pointer;
}
.bookmark-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--hf-r-md);
}
.card-inner {
  position: relative;
  transition: transform var(--hf-motion-2xl) var(--hf-ease-base);
  transform-style: preserve-3d;
}
.card-inner.flipped {
  transform: rotateY(180deg);
}
.card-front, .card-back {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  background: var(--bg-card);
  transition: all var(--hf-motion-lg);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}
.card-front {
  position: relative;
}
.card-back {
  position: absolute;
  inset: 0;
  transform: rotateY(180deg);
  padding: var(--hf-s-sm) var(--hf-s-md);
  overflow-y: auto;
  /* 未翻转时背面不参与命中测试，避免覆盖正面或抢占键盘焦点 */
  visibility: hidden;
  pointer-events: none;
}
/* 翻转后由背面撑开高度，正面完全退出交互与可读层 */
.card-inner.flipped .card-front {
  position: absolute;
  inset: 0;
  visibility: hidden;
  pointer-events: none;
}
.card-inner.flipped .card-back {
  position: relative;
  inset: auto;
  overflow-y: visible;
  visibility: visible;
  pointer-events: auto;
}
.card-back-content {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.back-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  margin: 0;
  line-height: 1.5;
}
.back-note {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  margin: 0;
  line-height: 1.5;
  font-style: italic;
}
.back-meta {
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.back-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.back-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}
.back-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-top: var(--hf-s-xs);
}

.bookmark-card:hover .card-front {
  border-color: rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card-hover);
  box-shadow: 0 0 24px rgba(var(--accent-rgb), 0.05);
}

/* 视觉演化 */
.new-bookmark .card-front {
  border-color: rgba(var(--accent-rgb), 0.18);
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.08);
}
.new-bookmark .bm-icon {
  animation: newPulse 2s var(--hf-ease-in-out) infinite;
}
@keyframes newPulse {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}
.frequent-bookmark .card-front {
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow: 0 0 16px rgba(var(--accent-rgb), 0.1);
}
.stale-bookmark .card-front {
  opacity: 0.75;
}

.bm-icon {
  font-size: var(--hf-icon-sm);
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  flex-shrink: 0;
}
.bm-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.bm-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bm-url {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bm-folder {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
}
.bm-time {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  white-space: nowrap;
}

/* ===== 入口册视图 ===== */
.entry-book {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  position: relative;
  z-index: var(--hf-z-raised);
}
.entry-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  transition: background var(--hf-motion-sm), transform calc(calc(var(--hf-motion-sm) + 10ms) / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
}
.entry-row:hover {
  background: rgba(var(--accent-rgb), 0.04);
}
.entry-row:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.04);
}
.entry-row.archived {
  opacity: 0.5;
}
.entry-icon {
  font-size: var(--hf-icon-sm);
  width: 24px;
  text-align: center;
  flex-shrink: 0;
}
.entry-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.entry-title {
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.entry-domain {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.entry-folder-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.entry-time {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  white-space: nowrap;
}
.entry-visits {
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  opacity: 0.6;
}

/* ===== 标签云视图 ===== */
.tag-cloud-view {
  position: relative;
  z-index: var(--hf-z-raised);
}
.tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  justify-content: center;
  padding: var(--hf-s-xl);
  min-height: 80px;
  align-items: center;
}
.cloud-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  cursor: pointer;
  color: var(--accent-text);
  transition: all var(--hf-motion-md);
  user-select: none;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);

  min-height: var(--hf-ctrl-mini);
}
.cloud-tag:hover {
  background: rgba(var(--accent-rgb), 0.08);
}
.cloud-tag:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.1);
}
.cloud-tag.active {
  background: rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
}
.cloud-tag-count {
  font-size: var(--hf-f-micro);
  vertical-align: super;
  opacity: 0.5;
  margin-left: var(--hf-s-xxs);
}
.tag-filter-label {
  text-align: center;
  font-size: var(--hf-f-sm);
  color: var(--text-medium);
  margin-bottom: var(--hf-s-md);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
}
.tag-results {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.tag-results .bookmark-card {
  cursor: default;
}
.tag-results .card-front {
  cursor: default;
}

/* ===== 归档柜 ===== */
.archive-cabinet {
  margin-top: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
  opacity: 0.85;
}
.archive-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.archive-header:hover {
  background: rgba(var(--accent-rgb), 0.06);
}
.archive-header:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.06);
}
.archive-icon {
  font-size: var(--hf-icon-sm);
}
.archive-label {
  flex: 1;
  font-size: var(--hf-f-sm);
  color: var(--text-medium);
}
.archive-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.archive-content {
  padding: var(--hf-s-sm) 0 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.archived-card {
  opacity: 0.6;
}
.archived-card:hover {
  opacity: 0.85;
}

/* ===== 底部统计 ===== */
.stats {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-top: var(--hf-s-xl);
  text-align: center;
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ===== 收藏气象（BookmarkArchivePanel 容器） ===== */
.bm-archive {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-top: var(--hf-s-2xl);
  max-width: 640px;
  margin-left: auto;
  margin-right: auto;
}

/* ===== 空状态 ===== */

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .bookmarks { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .overview-cards { gap: var(--hf-s-xs); }
  .overview-card { padding: var(--hf-s-sm) var(--hf-s-xs); }
  .form-row { flex-wrap: wrap; }
}
@media (max-width: 639px) {
  .bookmarks { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  /* 概览压成单行数值条：不再让四张统计卡把主行动推到首屏底部 */
  .overview-cards { flex-wrap: nowrap; gap: 6px; }
  .overview-card { flex: 1; max-width: none; padding: 6px 4px; }
  .overview-num { font-size: var(--hf-f-sm); }
  .overview-label { font-size: 12px; }
  .overview-cards--empty .overview-card { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
  .header-title { font-size: var(--hf-f-xl); }
  /* 收起房间头装饰性统计/目标/最近访问，把「+ 新书签」与搜索推回首屏 */
  .bookmarks :deep(.goal-chips),
  .bookmarks :deep(.recent-visited-bar),
  .bookmarks :deep(.room-stats),
  .bookmarks :deep(.path-badge) { display: none; }
  /* 手机端工具栏两列网格：搜索与主行动占满首行，筛选成对，次级操作收在下方 */
  .toolbar {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--hf-s-xs);
  }
  .toolbar > .search-input { order: 1; grid-column: 1 / -1; width: 100%; }
  .toolbar > .hf-btn:not(.bm-ghost-btn) { order: 2; grid-column: 1 / -1; }
  .toolbar > .folder-select { order: 3; width: 100%; }
  .toolbar > .status-select { order: 4; width: 100%; }
  .toolbar > .bm-ghost-btn { order: 5; }
  .view-toggle { flex-wrap: nowrap; }
  .view-btn { flex: 1; padding: 8px 4px; }
}
@media (max-width: 480px) {
  .bookmarks { padding: var(--hf-s-md); }
  .bookmark-card { padding: var(--hf-s-sm); gap: var(--hf-s-xs); }
  .drawer-content { padding-left: var(--hf-s-sm); }
}
</style>