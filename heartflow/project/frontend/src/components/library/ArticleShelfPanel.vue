<!--
  书架式文章收藏 · 书架层（T05）
  顶层视图：卡片 = 一本文集（bookshelf 意义上的「书」），可新建 / 删除 / 拖拽排序。
  文集内文章列表与阅读器分别由 ArticleCollectionPanel / ArticleReaderPanel 承接，
  三层在同一个阅览殿页签内下钻，避免为子视图新增路由（不触发 room-wiring 闸门）。
-->
<script setup lang="ts">
import { onMounted } from 'vue'
import EmptyState from '../EmptyState.vue'
import ArticleCollectionPanel from './ArticleCollectionPanel.vue'
import ArticleReaderPanel from './ArticleReaderPanel.vue'
import FeedPanel from './FeedPanel.vue'
import { useArticleShelf } from '../../engine/library/useArticleShelf'
import { useArticleShelfNavigation } from './composables/use-article-shelf-navigation'
import { useArticleShelfTags } from './composables/use-article-shelf-tags'
import { useArticleShelfCollectionActions } from './composables/use-article-shelf-collection-actions'
import { useArticleShelfCapture } from './composables/use-article-shelf-capture'
import { useArticleShelfSearch } from './composables/use-article-shelf-search'
import { useArticleShelfBundle } from './composables/use-article-shelf-bundle'
import { useArticleShelfNotes } from './composables/use-article-shelf-notes'
import { coverStyle, initials } from './composables/shelf-display'

const { collections, loading, error, refreshCollections, createCollection } = useArticleShelf()

const {
  shelfView,
  feedUnread,
  loadFeedUnread,
  selectedId,
  readingArticle,
  readingSiblings,
  builtinCollections,
  userCollections,
  selected,
  openCollection,
  backToShelf,
  openArticle,
} = useArticleShelfNavigation(collections)

const { activeTag, allTags, loadAllArticles, filterByTag } = useArticleShelfTags({
  collections: () => collections.value,
  selectedId,
  readingArticle,
})

const {
  creating,
  draftTitle,
  draftSubtitle,
  draftColor,
  SPINE_COLORS,
  startCreate,
  cancelCreate,
  submitCreate,
  confirmDeleteId,
  askDelete,
  cancelDelete,
  doDelete,
  dragIndex,
  overIndex,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
} = useArticleShelfCollectionActions({
  createCollection,
  refreshCollections,
  userCollections: () => userCollections.value,
  builtinCollections: () => builtinCollections.value,
})

const {
  captureUrl,
  capturing,
  captureMsg,
  captureErr,
  doCapture,
  clipMsg,
  pasteFromClipboard,
} = useArticleShelfCapture({ refreshCollections, refreshAllArticles: loadAllArticles })

const {
  searchKeyword,
  searching,
  searchHits,
  searchMsg,
  doSearch,
  openSearchHit,
  highlightParts,
} = useArticleShelfSearch({ onOpenArticle: (a) => openArticle(a) })

const {
  bundleBusy,
  bundleMsg,
  bundleErr,
  mdBusy,
  mdMsg,
  mdErr,
  doExportMarkdown,
  doExport,
  doImport,
} = useArticleShelfBundle({ refreshCollections })

const { noteOpen, noteTitle, noteBody, noteErr, openNote, saveNote } = useArticleShelfNotes({
  loadAllArticles,
  refreshCollections,
})

onMounted(() => {
  void refreshCollections()
  void loadAllArticles()
  void loadFeedUnread()
})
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
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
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
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.asp-act--danger:hover {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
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
