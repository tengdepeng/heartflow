<template>
  <section class="bsf" aria-label="我的书架">
    <div class="hf-panel-head bsf-head">
      <div class="bsf-title-wrap">
        <span class="hf-panel-title bsf-title">📚 我的书架</span>
        <span class="hf-panel-sub bsf-sub">录入藏书与阅读进度，驱动总览、习惯与荐书</span>
      </div>
      <span class="bsf-count">{{ books.length }} 本</span>
    </div>

    <!-- 继续阅读：从在读/有续读位置的书中取最近一本，一键回到上次位置 -->
    <div v-if="continueBook" class="bsf-continue" data-test="continue-reading">
      <div class="bsf-continue-main">
        <span class="bsf-continue-label">继续阅读</span>
        <span class="bsf-continue-title">{{ continueBook.title }}</span>
        <span class="bsf-continue-progress">{{ continuePercent }}%</span>
      </div>
      <button type="button" class="hf-btn" data-test="continue-reading-go" @click="openReading(continueBook)">接着读</button>
    </div>

    <!-- 年度目标 -->
    <div class="bsf-goal">
      <div class="bsf-goal-row">
        <span class="bsf-goal-label">年度目标</span>
        <span class="bsf-goal-val">{{ goal.finished }} / {{ goal.yearlyTarget }} 本</span>
        <button class="bsf-link" type="button" @click="editingGoal = !editingGoal">
          {{ editingGoal ? '收起' : '设定' }}
        </button>
      </div>
      <div class="bsf-goal-bar"><i :style="{ width: goalPct + '%' }"></i></div>
      <div v-if="editingGoal" class="bsf-goal-edit">
        <label class="bsf-field">
          <span>年度本数</span>
          <input v-model.number="goalForm.yearlyTarget" type="number" min="1" class="bsf-num" />
        </label>
        <label class="bsf-field">
          <span>每日分钟</span>
          <input v-model.number="goalForm.dailyTarget" type="number" min="1" class="bsf-num" />
        </label>
        <button class="hf-btn" type="button" @click="saveGoal">保存目标</button>
      </div>
    </div>

    <!-- 新增书籍 -->
    <form class="bsf-add" @submit.prevent="onAdd">
      <input v-model="newBook.title" class="bsf-input" placeholder="书名" aria-label="书名" />
      <input v-model="newBook.author" class="bsf-input" placeholder="作者" aria-label="作者" />
      <input v-model.number="newBook.totalPages" type="number" min="1" class="bsf-input bsf-input--num" placeholder="页数" aria-label="页数" />
      <input v-model="newBook.tags" class="bsf-input" placeholder="标签,逗号分隔" aria-label="标签" />
      <button type="submit" class="hf-btn" :disabled="!newBook.title.trim()">加入书架</button>
    </form>

    <!-- 导入电子书（本地解析支持格式见 BOOK_ACCEPT → 按书正文） -->
    <div class="bsf-import-row">
      <button type="button" class="hf-btn bsf-import-btn" :title="`支持 ${BOOK_ACCEPT.split(',').join(' / ')}`" @click="importInput?.click()">导入电子书</button>
      <button type="button" class="hf-btn bsf-merge-btn" data-test="merge-import-open" @click="openMerge">合并分章导入</button>
    </div>
    <input ref="importInput" type="file" :accept="BOOK_ACCEPT" hidden @change="onImportBook" />

    <!-- 合并分章导入：多个分章文件 → 自然排序预览 → 调序/移除 → 合成一本 -->
    <div v-if="mergeOpen" class="bsf-merge" data-test="merge-import-panel">
      <div class="bsf-composer-head">
        <span class="bsf-composer-title">合并分章导入</span>
        <button type="button" class="bsf-link" @click="closeMerge">收起</button>
      </div>
      <p class="bsf-composer-hint">
        选多个分章文件（如 001.txt ~ 100.txt），按文件名自然排序后拼成一本连续正文。每章前会插入章名；单文件导入请点上面的按钮。
      </p>
      <label class="hf-btn bsf-upload-label">
        选择分章文件（可多选）
        <input ref="mergeInput" type="file" :accept="BOOK_ACCEPT" multiple hidden @change="onMergeFiles" />
      </label>

      <template v-if="mergeParts.length">
        <div class="bsf-merge-title-row">
          <label class="bsf-field">
            <span>合成书名</span>
            <input v-model="mergeTitle" class="bsf-input" aria-label="合成书名" placeholder="留空自动从文件名推断" />
          </label>
          <label class="bsf-private-toggle">
            <input v-model="mergeWithHeadings" type="checkbox" />
            <span>每章插入章名</span>
          </label>
        </div>
        <p class="bsf-merge-count">共 {{ mergeParts.length }} 章 · {{ mergeCharCount }} 字</p>
        <ul class="bsf-merge-list">
          <li v-for="(part, i) in mergeParts" :key="`${part.name}-${i}`" class="bsf-merge-item">
            <span class="bsf-merge-idx">{{ i + 1 }}</span>
            <span class="bsf-merge-name" :title="part.name">{{ part.name }}</span>
            <span class="bsf-merge-len">{{ part.text.length }} 字</span>
            <button type="button" class="bsf-merge-mv" :disabled="i === 0" title="上移" @click="moveMergePart(i, -1)"><UiIcon name="up" /></button>
            <button type="button" class="bsf-merge-mv" :disabled="i === mergeParts.length - 1" title="下移" @click="moveMergePart(i, 1)"><UiIcon name="down" /></button>
            <button type="button" class="bsf-merge-mv" title="移除" @click="removeMergePart(i)"><UiIcon name="close" /></button>
          </li>
        </ul>
        <p v-if="mergeErrors.length" class="bsf-merge-errors">
          {{ mergeErrors.length }} 个文件未能解析：{{ mergeErrors.map(e => e.name).join('、') }}（已跳过，不影响其余分章）
        </p>
        <div class="bsf-composer-actions">
          <button type="button" class="hf-btn" data-test="merge-import-confirm" :disabled="!mergeParts.length" @click="confirmMerge">合并并加入书架</button>
          <span v-if="mergeMsg" class="bsf-composer-msg">{{ mergeMsg }}</span>
        </div>
      </template>
      <p v-else-if="mergePicked" class="bsf-composer-msg">没有可用的正文，请换一批文件重试。</p>
    </div>

    <!-- 书架工具条：视图切换 · 排序 · 显示私密（INCR-522） -->
    <div class="bsf-tools">
      <div class="bsf-view-switch" role="group" aria-label="书架视图">
        <button
          type="button"
          class="bsf-view-btn"
          :class="{ active: shelfPrefs.view === 'list' }"
          :aria-pressed="shelfPrefs.view === 'list'"
          @click="setView('list')"
        >列表</button>
        <button
          type="button"
          class="bsf-view-btn"
          :class="{ active: shelfPrefs.view === 'grid' }"
          :aria-pressed="shelfPrefs.view === 'grid'"
          @click="setView('grid')"
        >网格</button>
      </div>
      <div class="bsf-search-field">
        <span class="bsf-search-icon" aria-hidden="true">⌕</span>
        <input
          v-model="shelfQuery"
          type="search"
          class="bsf-search"
          data-test="shelf-search"
          placeholder="找书：书名/作者/标签，支持 * ?"
          aria-label="搜索书架"
        />
        <button
          v-if="shelfQuery"
          type="button"
          class="bsf-search-clear"
          data-test="shelf-search-clear"
          aria-label="清空搜索"
          @click="shelfQuery = ''"
        >✕</button>
      </div>
      <label class="bsf-sort-field">
        <span>排序</span>
        <select class="bsf-sort" :value="shelfPrefs.sort" @change="onSortChange">
          <option v-for="(label, key) in SHELF_SORT_META" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label class="bsf-private-toggle">
        <input type="checkbox" :checked="shelfPrefs.showPrivate" @change="onShowPrivateChange" />
        <span>显示私密</span>
      </label>
    </div>

    <!-- 标签筛选条（静读天下式灵活标签：按标签横向过滤两个视图） -->
    <div v-if="allTagList.length" class="bsf-tagbar">
      <button
        type="button"
        class="bsf-tagchip"
        :class="{ active: activeTag === '' }"
        @click="activeTag = ''"
      >全部 {{ queryFilteredBooks.length }}</button>
      <button
        v-for="t in allTagList"
        :key="t.tag"
        type="button"
        class="bsf-tagchip"
        :class="{ active: activeTag === t.tag }"
        :title="`按标签「${t.tag}」过滤`"
        @click="activeTag = activeTag === t.tag ? '' : t.tag"
      >{{ t.tag }} {{ t.count }}</button>
    </div>

    <!-- 分类书单（默认关；启用后按书单顺序/集合筛选，不改原书与摘录） -->
    <BookListsPanel :books="books" @filter-change="onListFilter" />

    <!-- 封面网格视图 -->
    <ShelfGridPanel
      v-if="shelfPrefs.view === 'grid'"
      :books="listFilteredBooks"
      :pinned-ids="shelfPinned"
      :private-ids="shelfPrivate"
      :sort="shelfPrefs.sort"
      :show-private="shelfPrefs.showPrivate"
      @open-reading="openReadingById"
      @compose="openComposerById"
      @toggle-pin="togglePin"
      @toggle-private="togglePrivate"
      @update-tags="onUpdateTags"
    />

    <!-- 列表分区视图 -->
    <template v-else>
      <div v-if="queryFilteredBooks.length === 0" class="bsf-empty" data-test="shelf-empty">
        <template v-if="books.length === 0">
          <p class="bsf-empty-title">这里放你正在读和想读的书</p>
          <p class="bsf-empty-hint">导入一本，就能开始阅读、记进度、摘录。</p>
          <div class="bsf-empty-actions">
            <button type="button" class="hf-btn" data-test="shelf-empty-import" @click="importInput?.click()">导入第一本书</button>
            <button type="button" class="bsf-link" @click="openMerge">或多份分章合并</button>
          </div>
        </template>
        <template v-else-if="shelfQuery.trim()">
          <p class="bsf-empty-title">没有匹配「{{ shelfQuery.trim() }}」的书</p>
          <p class="bsf-empty-hint">书名、作者、标签都能找；* 表示任意字符，? 表示一个字符。</p>
          <div class="bsf-empty-actions">
            <button type="button" class="bsf-link" data-test="shelf-search-clear-empty" @click="shelfQuery = ''">清空搜索</button>
          </div>
        </template>
        <template v-else>
          <p class="bsf-empty-title">没有符合条件的书</p>
          <p class="bsf-empty-hint">试试切换标签，或打开「显示私密」。</p>
        </template>
      </div>
      <div v-for="st in STATUS_ORDER" :key="st" class="bsf-shelf">
        <div class="bsf-shelf-head">
          <span class="bsf-shelf-icon">{{ READING_STATUS_META[st].icon }}</span>
          <span class="bsf-shelf-name">{{ READING_STATUS_META[st].label }}</span>
          <span class="bsf-shelf-count">{{ listByStatus[st].length }}</span>
        </div>

        <p v-if="!listByStatus[st].length" class="bsf-shelf-empty">—</p>

        <div
          v-for="b in listByStatus[st]"
          :key="b.id"
          class="bsf-book"
          :class="{ 'is-private': shelfPrivate.includes(b.id) }"
        >
          <div class="bsf-book-main">
            <div class="bsf-book-title">
              <span v-if="shelfPinned.includes(b.id)" class="bsf-pin-flag" title="已置顶">📌</span>{{ b.title }}
            </div>
            <div class="bsf-book-meta">
              {{ b.author }}
              <template v-if="b.totalPages"> · 进度 {{ progressPercent(b) }}%</template>
              <template v-if="b.totalReadingTime"> · 已读 {{ b.totalReadingTime }} 分</template>
            </div>
            <div class="bsf-tags">
              <span v-for="t in b.tags" :key="t" class="bsf-tag">
                {{ t }}<button class="bsf-tag-x" type="button" :title="`移除标签 ${t}`" @click.stop="removeTag(b, t)"><UiIcon name="close" /></button>
              </span>
              <template v-if="tagEditId === b.id">
                <input
                  v-model="tagDraft"
                  class="bsf-tag-input"
                  type="text"
                  placeholder="加标签，回车"
                  @keyup.enter="commitTag(b)"
                  @blur="commitTag(b)"
                />
                <button
                  v-for="qt in QUICK_TAGS"
                  :key="qt"
                  type="button"
                  class="bsf-tag-quick"
                  :disabled="(b.tags ?? []).includes(qt)"
                  :title="`快捷归入「${qt}」书类`"
                  @click.stop="quickAddTag(b, qt)"
                >{{ qt }}</button>
              </template>
              <button v-else class="bsf-tag-add" type="button" title="添加标签" @click.stop="startTagEdit(b.id)">＋</button>
            </div>
          </div>

          <div class="bsf-book-side">
            <!-- 已读：评分 -->
            <div v-if="st === 'finished'" class="bsf-stars" :aria-label="`评分 ${b.rating || 0} / 5`">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                class="bsf-star"
                :class="{ on: (b.rating || 0) >= n }"
                :aria-pressed="(b.rating || 0) >= n"
                :aria-label="`评分 ${n} 星`"
                @click="onRate(b, n)"
              >★</button>
            </div>

            <!-- 状态切换 -->
            <select
              :value="b.status"
              class="bsf-select"
              aria-label="阅读状态"
              @change="onStatus(b, $event)"
            >
              <option v-for="s in STATUS_ORDER" :key="s" :value="s">{{ READING_STATUS_META[s].label }}</option>
            </select>

            <!-- 在读：记进度 -->
            <button v-if="st === 'reading'" type="button" class="bsf-link" @click="openSession(b)">记进度</button>

            <!-- 有正文：打开逐书阅读器（自动定位续读）；无正文：补正文（任意书都能读） -->
            <button v-if="hasBookContent(b.id)" type="button" class="bsf-read" @click="openReading(b)">打开阅读</button>
            <button v-else type="button" class="bsf-compose" :data-test="`compose-${b.id}`" @click="openComposer(b)">补正文</button>

            <!-- 置顶 / 私密（INCR-522） -->
            <button
              type="button"
              class="bsf-pin"
              :class="{ on: shelfPinned.includes(b.id) }"
              :title="shelfPinned.includes(b.id) ? '取消置顶' : '置顶'"
              :aria-pressed="shelfPinned.includes(b.id)"
              @click="togglePin(b.id)"
            >📌</button>
            <button
              type="button"
              class="bsf-priv"
              :class="{ on: shelfPrivate.includes(b.id) }"
              :title="shelfPrivate.includes(b.id) ? '取消私密' : '设为私密'"
              :aria-pressed="shelfPrivate.includes(b.id)"
              @click="togglePrivate(b.id)"
            >{{ shelfPrivate.includes(b.id) ? '🔒' : '🔓' }}</button>

            <button type="button" class="bsf-del" :title="`移除《${b.title}》`" @click="onRemove(b)"><UiIcon name="close" /></button>
          </div>

          <!-- 阅读会话录入 -->
          <div v-if="sessionFor === b.id" class="bsf-session">
            <input v-model.number="session.startPage" type="number" min="0" class="bsf-input bsf-input--num" placeholder="起页" aria-label="起页" />
            <input v-model.number="session.endPage" type="number" min="0" class="bsf-input bsf-input--num" placeholder="止页" aria-label="止页" />
            <input v-model.number="session.duration" type="number" min="0" class="bsf-input bsf-input--num" placeholder="分钟" aria-label="分钟" />
            <button type="button" class="hf-btn" @click="saveSession(b)">记录</button>
            <button type="button" class="bsf-link" @click="sessionFor = ''">取消</button>
          </div>
        </div>
      </div>

      <p v-if="hiddenPrivate" class="bsf-hidden-note">另有 {{ hiddenPrivate }} 本私密藏书已隐藏</p>
    </template>

    <!-- 补正文面板：任意书（含手动加入、无正文的书）粘贴/上传正文后即可沉浸阅读 -->
    <div v-if="composerId" class="bsf-composer" data-test="book-composer">
      <div class="bsf-composer-head">
        <span class="bsf-composer-title">补正文 · 《{{ composerTitle }}》</span>
        <button type="button" class="bsf-link" @click="closeComposer">收起</button>
      </div>
      <p class="bsf-composer-hint">粘贴正文或上传 txt / epub / pdf，保存后即可打开阅读、续读与摘录。</p>
      <textarea
        v-model="composerText"
        class="bsf-composer-area"
        rows="8"
        aria-label="书籍正文"
        placeholder="在此粘贴这本书的正文……"
      ></textarea>
      <div class="bsf-composer-actions">
        <button type="button" class="hf-btn" :disabled="!composerText.trim()" @click="saveComposer">保存到书架</button>
        <label class="hf-btn bsf-upload-label">
          或上传文件补正文
          <input type="file" :accept="BOOK_ACCEPT" hidden @change="onComposerFile" />
        </label>
        <span v-if="composerMsg" class="bsf-composer-msg">{{ composerMsg }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive, ref } from 'vue'
import { useReadingBridge } from '../modules/reading/reading-bridge'
import { READING_STATUS_META } from '../modules/reading/types'
import { hasBookContent, normalizeBookForReader, parseBookFile, BOOK_ACCEPT, filterBooksByQuery, structureText } from '../modules/reading'
import { saveBookContentAsync, saveBookStructure } from '../modules/reading/book-content'
import { showToast } from '../modules/toast'
import type { BookChapter } from '../modules/reading/book-structure'
import {
  useShelfOrganizer,
  orderBooks,
  progressPercent,
  SHELF_SORT_META,
  allTags,
  booksWithTag,
} from '../modules/reading/shelf-organizer'
import {
  parseMergeParts,
  deriveMergeTitle,
  composeMergedText,
  type MergePart,
  type MergeParseError,
} from '../modules/reading/book-merge'
import type { ShelfSort, ShelfView } from '../modules/reading/shelf-organizer'
import type { Book, ReadingStatus } from '../modules/reading/types'
import ShelfGridPanel from './ShelfGridPanel.vue'
import BookListsPanel from './BookListsPanel.vue'

const bridge = useReadingBridge()
const emit = defineEmits<{ (e: 'open-reading', id: string): void }>()

const books = bridge.books
const readingGoal = bridge.readingGoal

// ---- 书架整理（INCR-522）：视图/排序偏好 + 置顶/私密集合 ----
const shelf = useShelfOrganizer()
const { prefs: shelfPrefs, pinned: shelfPinned, privateIds: shelfPrivate } = shelf

function setView(v: ShelfView): void {
  shelf.setPref('view', v)
}
function onSortChange(e: Event): void {
  shelf.setPref('sort', (e.target as HTMLSelectElement).value as ShelfSort)
}
function onShowPrivateChange(e: Event): void {
  shelf.setPref('showPrivate', (e.target as HTMLInputElement).checked)
}
function togglePin(id: string): void {
  shelf.togglePin(id)
}
function togglePrivate(id: string): void {
  shelf.togglePrivate(id)
}
function openReadingById(id: string): void {
  emit('open-reading', id)
}

// 网格卡片标签编辑回写引擎（updateBook 经 hall 持久化）
function onUpdateTags(id: string, tags: string[]): void {
  bridge.updateBook(id, { tags })
}

/** 私密过滤后的可见书目（showPrivate 关闭时隐藏私密藏书） */
const visibleBooks = computed(() => {
  if (shelfPrefs.value.showPrivate) return books.value
  const priv = new Set(shelfPrivate.value)
  return books.value.filter((b) => !priv.has(b.id))
})

// ---- 书名/文件名检索（静读天下式通配符 * ?，普通词按包含匹配） ----
const shelfQuery = ref('')
/** 检索过滤后的书目：私密过滤之后、标签过滤之前 */
const queryFilteredBooks = computed(() => filterBooksByQuery(visibleBooks.value, shelfQuery.value))

// ---- 标签筛选（静读天下式灵活标签） ----
const activeTag = ref('')
const tagFilteredBooks = computed(() =>
  activeTag.value ? booksWithTag(queryFilteredBooks.value, activeTag.value) : queryFilteredBooks.value,
)
const allTagList = computed(() => allTags(queryFilteredBooks.value))

// ---- 分类书单筛选（K22）：默认关，未启用时与 tagFilteredBooks 完全一致 ----
const activeListIds = ref<string[] | null>(null)
const listFilteredBooks = computed(() => {
  if (!activeListIds.value) return tagFilteredBooks.value
  const allowed = new Set(activeListIds.value)
  return tagFilteredBooks.value.filter(b => allowed.has(b.id))
})
function onListFilter(ids: string[] | null) {
  activeListIds.value = ids
}

/** 被隐藏的私密藏书数量（供提示文案） */
const hiddenPrivate = computed(() => {
  if (shelfPrefs.value.showPrivate) return 0
  const priv = new Set(shelfPrivate.value)
  return books.value.filter((b) => priv.has(b.id)).length
})

const STATUS_ORDER: ReadingStatus[] = ['want_to_read', 'reading', 'finished', 'rereading', 'abandoned']

/** 列表分区：私密过滤 + 组内排序 + 置顶前移 */
const listByStatus = computed<Record<ReadingStatus, Book[]>>(() => {
  const out = {} as Record<ReadingStatus, Book[]>
  for (const st of STATUS_ORDER) {
    out[st] = orderBooks(
      listFilteredBooks.value.filter((b) => b.status === st),
      shelfPinned.value,
      shelfPrefs.value.sort,
    )
  }
  return out
})

const goal = computed(() => ({
  yearlyTarget: readingGoal.value.yearlyTarget || 12,
  dailyTarget: readingGoal.value.dailyTarget || 30,
  finished: books.value.filter(b => b.status === 'finished').length,
}))

const goalPct = computed(() =>
  Math.max(0, Math.min(100, Math.round((goal.value.finished / (goal.value.yearlyTarget || 1)) * 100))),
)

/** 继续阅读候选：在读或有续读位置的书；优先最近有阅读会话的，其次有续读位置的 */
const continueBook = computed<Book | null>(() => {
  const candidates = books.value.filter(
    (b) => b.status === 'reading' || (b.lastPosition ?? 0) > 0,
  )
  if (!candidates.length) return null
  const lastSessionByBook = new Map<string, string>()
  for (const s of bridge.sessions.value) {
    const prev = lastSessionByBook.get(s.bookId)
    if (!prev || s.timestamp > prev) lastSessionByBook.set(s.bookId, s.timestamp)
  }
  const sorted = [...candidates].sort((a, b) => {
    const ta = lastSessionByBook.get(a.id) ?? ''
    const tb = lastSessionByBook.get(b.id) ?? ''
    if (ta !== tb) return tb.localeCompare(ta)
    return (b.lastPosition ?? 0) - (a.lastPosition ?? 0)
  })
  return sorted[0]
})
const continuePercent = computed(() => {
  const b = continueBook.value
  return b ? progressPercent(b) : 0
})

// ---- 新增书籍 ----
const newBook = reactive({ title: '', author: '', totalPages: 200 as number | null, tags: '' })
const importInput = ref<HTMLInputElement | null>(null)

function onAdd() {
  if (!newBook.title.trim()) return
  const pages = Number(newBook.totalPages) > 0 ? Number(newBook.totalPages) : 1
  const tags = newBook.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean)
  bridge.addBook(newBook.title.trim(), newBook.author.trim(), pages, tags)
  newBook.title = ''
  newBook.author = ''
  newBook.totalPages = 200
  newBook.tags = ''
}

// 导入电子书：本地解析为纯文本并按书名建书（含按书正文），随后可在书卡上「打开阅读」
async function onImportBook(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input?.files?.[0]
  input.value = '' // 允许重复导入同名文件
  if (!file) return
  try {
    const { title, text, chapters } = await parseBookFile(file)
    if (!text) return
    const bookTitle = title || file.name.replace(/\.[^.]+$/, '')
    const norm = normalizeBookForReader(text, chapters ?? [], bookTitle)
    if (!norm.text) return
    const book = await bridge.addBookFromTextAsync(
      bookTitle,
      '',
      Math.max(1, norm.paragraphCount),
      norm.text,
      [],
      { normalized: true },
    )
    saveBookStructure(book.id, norm.chapters?.length ? norm.chapters : structureText(norm.text, bookTitle).chapters)
  } catch (err) {
    console.error('[BookShelfPanel] 导入电子书失败', err)
    showToast(`导入电子书失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
  }
}

// ---- 合并分章导入（P0）----
const mergeOpen = ref(false)
const mergeInput = ref<HTMLInputElement | null>(null)
const mergeParts = ref<MergePart[]>([])
const mergeErrors = ref<MergeParseError[]>([])
const mergeTitle = ref('')
const mergeWithHeadings = ref(true)
const mergePicked = ref(false)
const mergeMsg = ref('')
const mergeCharCount = computed(() => mergeParts.value.reduce((n, p) => n + p.text.length, 0))

function openMerge(): void {
  mergeOpen.value = true
  mergeMsg.value = ''
}
function closeMerge(): void {
  mergeOpen.value = false
}

async function onMergeFiles(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const files = Array.from(input?.files ?? [])
  input.value = '' // 允许重复选择同一批文件
  if (!files.length) return
  mergeMsg.value = ''
  mergePicked.value = true
  const { parts, errors } = await parseMergeParts(files)
  mergeParts.value = parts
  mergeErrors.value = errors
  if (parts.length) mergeTitle.value = deriveMergeTitle(parts)
}

function moveMergePart(i: number, delta: number): void {
  const j = i + delta
  if (j < 0 || j >= mergeParts.value.length) return
  const next = [...mergeParts.value]
  ;[next[i], next[j]] = [next[j], next[i]]
  mergeParts.value = next
}

function removeMergePart(i: number): void {
  mergeParts.value = mergeParts.value.filter((_, idx) => idx !== i)
}

async function confirmMerge(): Promise<void> {
  if (!mergeParts.value.length) return
  const title = mergeTitle.value.trim() || deriveMergeTitle(mergeParts.value)
  const text = composeMergedText(mergeParts.value, { withHeadings: mergeWithHeadings.value })
  if (!text.trim()) { mergeMsg.value = '合并后的正文为空'; return }
  mergeMsg.value = '正在合并入书架…'
  try {
    const norm = normalizeBookForReader(text, [], title)
    const pages = Math.max(1, norm.paragraphCount)
    const book = await bridge.addBookFromTextAsync(title, '', pages, norm.text, [], { normalized: true })
    saveBookStructure(book.id, norm.chapters?.length ? norm.chapters : structureText(norm.text, title).chapters)
    mergeMsg.value = `已合并 ${mergeParts.value.length} 章 →《${book.title}》，点书卡「打开阅读」即可续读`
    mergeParts.value = []
    mergeErrors.value = []
    mergePicked.value = false
  } catch (err) {
    console.error('[BookShelfPanel] 合并导入失败', err)
    mergeMsg.value = `合并保存失败：${err instanceof Error ? err.message : '未知错误'}`
  }
}

// ---- 状态 / 评分 / 移除 ----
function onStatus(b: Book, e: Event) {
  const v = (e.target as HTMLSelectElement).value as ReadingStatus
  bridge.updateBookStatus(b.id, v)
}

function onRate(b: Book, n: number) {
  bridge.rateBook(b.id, n)
}

function onRemove(b: Book) {
  bridge.removeBook(b.id)
}

// 打开逐书阅读器（由父组件 ReadingHall 接管加载正文 + 续读定位）
function openReading(b: Book) {
  emit('open-reading', b.id)
}

// ---- 补正文：任意书（含手动加入无正文的书）都能存入正文后沉浸阅读 ----
const composerId = ref('')
const composerText = ref('')
const composerChapters = ref<BookChapter[]>([])
const composerParsedSnapshot = ref('')
const composerMsg = ref('')
const composerTitle = computed(() => books.value.find(b => b.id === composerId.value)?.title ?? '')

function openComposer(b: Book): void {
  composerId.value = b.id
  composerText.value = ''
  composerChapters.value = []
  composerParsedSnapshot.value = ''
  composerMsg.value = ''
}
function openComposerById(id: string): void {
  const b = books.value.find(x => x.id === id)
  if (b) openComposer(b)
}
function closeComposer(): void {
  composerId.value = ''
  composerText.value = ''
  composerChapters.value = []
  composerParsedSnapshot.value = ''
  composerMsg.value = ''
}
async function saveComposer(): Promise<void> {
  if (!composerId.value || !composerText.value.trim()) return
  const book = books.value.find(b => b.id === composerId.value)
  try {
    await saveBookContentAsync(composerId.value, composerText.value)
  } catch (err) {
    console.error('[BookShelfPanel] 保存正文失败', err)
    composerMsg.value = `保存失败：${err instanceof Error ? err.message : '未知错误'}`
    return
  }
  const chapters = composerParsedSnapshot.value === composerText.value && composerChapters.value.length
    ? composerChapters.value
    : structureText(composerText.value, book?.title).chapters
  saveBookStructure(composerId.value, chapters)
  const pages = Math.max(1, composerText.value.split(/\n+/).filter(p => p.trim()).length)
  if (book) bridge.updateBook(book.id, { totalPages: pages })
  composerMsg.value = '已保存，可点「打开阅读」开始'
  // 不立即关闭：让用户看到成功反馈；再次打开即走阅读器
}
async function onComposerFile(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input?.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const { text, chapters } = await parseBookFile(file)
    if (!text) { composerMsg.value = '文件里没有可读正文'; return }
    composerText.value = text
    composerParsedSnapshot.value = text
    composerChapters.value = chapters ?? []
    composerMsg.value = `已解析 ${file.name}，点保存到书架`
  } catch (err) {
    composerMsg.value = '解析失败，请改用粘贴正文'
    console.error('[BookShelfPanel] 补正文解析失败', err)
  }
}

// ---- 列表态标签编辑（静读天下式灵活标签，与网格卡片同语义） ----
const tagEditId = ref('')
const tagDraft = ref('')

function startTagEdit(id: string): void {
  tagEditId.value = id
  tagDraft.value = ''
}

function removeTag(b: Book, t: string): void {
  bridge.updateBook(b.id, { tags: (b.tags ?? []).filter((x) => x !== t) })
}

function commitTag(b: Book): void {
  const tokens = tagDraft.value.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean)
  tagEditId.value = ''
  tagDraft.value = ''
  if (!tokens.length) return
  const set = new Set(b.tags ?? [])
  for (const t of tokens) set.add(t)
  bridge.updateBook(b.id, { tags: [...set] })
}

// 预设书类快捷标签（谷子典·书籍字典类可归入，INCR-574 欧路前置）
const QUICK_TAGS = ['字典', '工具书', '古籍', '外语'] as const

function quickAddTag(b: Book, t: string): void {
  if ((b.tags ?? []).includes(t)) return
  const set = new Set(b.tags ?? [])
  set.add(t)
  bridge.updateBook(b.id, { tags: [...set] })
}

// ---- 年度目标 ----
const editingGoal = ref(false)
const goalForm = reactive({ yearlyTarget: 12, dailyTarget: 30 })

function openGoalEditor() {
  goalForm.yearlyTarget = goal.value.yearlyTarget
  goalForm.dailyTarget = goal.value.dailyTarget
  editingGoal.value = true
}

function saveGoal() {
  bridge.updateGoal({
    yearlyTarget: Math.max(1, Number(goalForm.yearlyTarget) || 12),
    dailyTarget: Math.max(1, Number(goalForm.dailyTarget) || 30),
  })
  editingGoal.value = false
}

// ---- 阅读会话录入 ----
const sessionFor = ref('')
const session = reactive({ startPage: 0, endPage: 0, duration: 0 })

function openSession(b: Book) {
  sessionFor.value = b.id
  session.startPage = b.currentPage
  session.endPage = b.currentPage
  session.duration = 0
}

function saveSession(b: Book) {
  const start = Math.max(0, Number(session.startPage) || 0)
  const end = Math.max(0, Number(session.endPage) || 0)
  const dur = Math.max(0, Number(session.duration) || 0)
  bridge.recordSession(b.id, start, end, dur)
  sessionFor.value = ''
}

// 暴露给模板（openGoalEditor 在模板里没有直接引用，保留以备将来扩展）
void openGoalEditor
</script>

<style scoped>
.bsf {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.bsf-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-sm); }
.bsf-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.bsf-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.85); letter-spacing: 1px; }
.bsf-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); letter-spacing: 0.5px; }
.bsf-count { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); white-space: nowrap; padding-top: var(--hf-s-xxs); }

/* 工具条：视图切换 · 排序 · 显示私密（INCR-522） */
.bsf-tools { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); }
.bsf-view-switch { display: inline-flex; padding: var(--hf-s-xxs); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.5); border: 1px solid rgba(var(--accent-rgb), 0.1); }
.bsf-view-btn { border: none; background: transparent; color: var(--text-secondary); font-size: var(--hf-f-xs); font-family: inherit; padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); cursor: pointer; transition: all var(--hf-motion-md); }
.bsf-view-btn:hover { color: rgba(var(--text-primary-rgb), 0.75); }
.bsf-view-btn.active { background: rgba(var(--accent-rgb), 0.12); color: var(--accent); }
.bsf-search-field { display: inline-flex; align-items: center; gap: var(--hf-s-xxs); min-width: 220px; padding: 0 var(--hf-s-sm); border: 1px solid rgba(var(--accent-rgb), 0.15); border-radius: var(--hf-r-sm); background: var(--hf-overlay-black-8); transition: border-color var(--hf-motion-md); }
.bsf-search-field:focus-within { border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-search-icon { font-size: var(--hf-f-md); line-height: 1; color: rgba(var(--accent-rgb), 0.85); }
.bsf-search { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; color: var(--text-high); font-size: var(--hf-f-xs); font-family: inherit; padding: var(--hf-s-xs) 0; }
.bsf-search::placeholder { color: rgba(var(--text-primary-rgb), 0.45); }
.bsf-search::-webkit-search-cancel-button { display: none; }
.bsf-search-clear { border: 0; background: transparent; color: var(--text-secondary); font-size: var(--hf-f-xs); cursor: pointer; padding: 2px 4px; }
.bsf-search-clear:hover { color: var(--accent); }
.bsf-sort-field { display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bsf-sort { background: var(--hf-overlay-black-8); border: 1px solid rgba(var(--accent-rgb), 0.15); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); color: var(--text-high); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.bsf-sort:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-private-toggle { display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-secondary); cursor: pointer; }
.bsf-private-toggle input { accent-color: var(--accent); cursor: pointer; }

.bsf-pin-flag { font-size: var(--hf-f-micro); margin-right: var(--hf-s-xxs); }
.bsf-book.is-private { border-style: dashed; }
.bsf-pin, .bsf-priv { border: none; background: transparent; cursor: pointer; font-size: var(--hf-f-xs); line-height: 1; padding: var(--hf-s-xs) var(--hf-s-xs); border-radius: var(--hf-r-xs); filter: grayscale(1) opacity(0.45); transition: filter var(--hf-motion-sm), background var(--hf-motion-sm); }
.bsf-pin:hover, .bsf-priv:hover { background: rgba(var(--accent-rgb), 0.1); }
.bsf-pin.on, .bsf-priv.on { filter: none; }
.bsf-hidden-note { margin: 0; font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.4); text-align: center; padding-top: var(--hf-s-xs); }

/* 继续阅读 */
.bsf-continue { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; padding: var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.25); background: rgba(var(--accent-rgb), 0.08); }
.bsf-continue-main { display: flex; align-items: baseline; gap: var(--hf-s-sm); flex-wrap: wrap; }
.bsf-continue-label { font-size: var(--hf-f-micro); color: var(--accent); letter-spacing: 1px; }
.bsf-continue-title { font-size: var(--hf-f-sm); color: var(--text-high); font-weight: var(--hf-fw-medium); }
.bsf-continue-progress { font-size: var(--hf-f-xs); color: var(--text-secondary); }

/* 空态引导 */
.bsf-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xl) 0; }
.bsf-empty-title { margin: 0; font-size: var(--hf-f-sm); color: var(--text-high); }
.bsf-empty-hint { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bsf-empty-actions { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-top: var(--hf-s-xs); }

/* 年度目标 */
.bsf-goal { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--bg-card-rgb), 0.5); border: 1px solid rgba(var(--accent-rgb), 0.06); }
.bsf-goal-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.bsf-goal-label { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bsf-goal-val { font-size: var(--hf-f-sm); color: var(--accent); font-weight: var(--hf-fw-medium); }
.bsf-goal-bar { height: 6px; border-radius: var(--hf-r-hair); background: rgba(var(--accent-rgb), 0.1); overflow: hidden; }
.bsf-goal-bar i { display: block; height: 100%; border-radius: var(--hf-r-hair); background: linear-gradient(90deg, #c49a5a, rgb(var(--hf-ink-moss-138-154-122-rgb))); transition: width var(--hf-motion-xl); }
.bsf-goal-edit { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--hf-s-sm); }
.bsf-field { display: inline-flex; flex-direction: column; gap: var(--hf-s-xxs); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bsf-num { width: 84px; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.15); background: var(--hf-overlay-black-8); color: var(--text-high); font-size: var(--hf-f-xs); font-family: inherit; }
.bsf-num:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }

/* 新增书籍 */
.bsf-add { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.bsf-input {
  flex: 1;
  min-width: 100px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--hf-black-rgb), 0.22);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.bsf-input:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-input--num { width: 72px; flex: 0 0 auto; }
.bsf-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.bsf-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-btn:disabled { opacity: 0.35; cursor: not-allowed; }

/* 合并分章导入 */
.bsf-import-row { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.bsf-merge-btn { border-style: dashed; }
.bsf-merge { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.2); border-radius: var(--hf-r-md); background: var(--card-bg); }
.bsf-merge-title-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--hf-s-md); }
.bsf-merge-count { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bsf-merge-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); max-height: 220px; overflow-y: auto; }
.bsf-merge-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.45); font-size: var(--hf-f-xs); }
.bsf-merge-idx { color: var(--text-low); min-width: 20px; text-align: right; }
.bsf-merge-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-high); }
.bsf-merge-len { color: var(--text-secondary); font-size: var(--hf-f-micro); white-space: nowrap; }
.bsf-merge-mv { border: 1px solid rgba(var(--accent-rgb), 0.2); background: transparent; color: var(--accent); border-radius: var(--hf-r-xs); cursor: pointer; font-size: var(--hf-f-xs); min-width: 24px; }
.bsf-merge-mv:disabled { opacity: 0.35; cursor: not-allowed; }
.bsf-merge-errors { margin: 0; font-size: var(--hf-f-xs); color: var(--warning); line-height: 1.6; }

/* 书架分区 */
.bsf-shelf { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding-top: var(--hf-s-md); border-top: 1px solid rgba(var(--accent-rgb), 0.06); }
.bsf-shelf-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.bsf-shelf-icon { font-size: var(--hf-icon-micro); }
.bsf-shelf-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--accent); letter-spacing: 1px; }
.bsf-shelf-count { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.bsf-shelf-empty { margin: 0; font-size: var(--hf-f-xs); color: var(--text-low); padding-left: var(--hf-s-xs); }


.bsf-book { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--bg-card-rgb), 0.45); border: 1px solid rgba(var(--accent-rgb), 0.08); }
.bsf-book-main { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.bsf-book-title { font-size: var(--hf-f-base); color: rgba(var(--text-primary-rgb), 0.9); }
.bsf-book-meta { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.4); }
.bsf-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-xxs); align-items: center; }
.bsf-tag { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.1); color: rgba(var(--text-primary-rgb), 0.6); display: inline-flex; align-items: center; gap: var(--hf-s-xxs); }
.bsf-tag-x { border: none; background: transparent; color: inherit; cursor: pointer; font-size: var(--hf-f-xs); line-height: 1; padding: 0 0 0 var(--hf-s-xxs); opacity: 0.55; }
.bsf-tag-x:hover { opacity: 1; color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.bsf-tag-input { width: 64px; font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), 0.25); background: rgba(var(--hf-black-rgb), 0.22); color: var(--text-high); font-family: inherit; }
.bsf-tag-input:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-tag-add { border: 1px dashed rgba(var(--accent-rgb), 0.35); background: transparent; color: rgba(var(--accent-rgb), 0.85); cursor: pointer; font-size: var(--hf-f-xs); line-height: 1; padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); }
.bsf-tag-add:hover { border-color: rgba(var(--accent-rgb), 0.85); color: var(--accent); }
.bsf-tag-quick { border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.08); color: var(--accent); cursor: pointer; font-size: var(--hf-f-micro); line-height: 1; padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); font-family: inherit; }
.bsf-tag-quick:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-tag-quick:disabled { opacity: 0.35; cursor: not-allowed; }

/* 标签筛选条 */
.bsf-tagbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs); }
.bsf-tagchip { display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-lg); border: 1px solid rgba(var(--accent-rgb), 0.14); background: transparent; color: rgba(var(--text-primary-rgb), 0.5); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.bsf-tagchip:hover { background: rgba(var(--accent-rgb), 0.06); }
.bsf-tagchip.active { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.12); color: var(--accent); }

.bsf-book-side { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.bsf-stars { display: inline-flex; gap: var(--hf-s-xxs); }
.bsf-star { border: none; background: transparent; cursor: pointer; font-size: var(--hf-f-base); line-height: 1; color: rgba(var(--accent-rgb), 0.25); padding: 0 var(--hf-s-xxs); transition: color var(--hf-motion-sm); }
.bsf-star.on { color: var(--warning); }
.bsf-select {
  background: var(--hf-overlay-black-8);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.bsf-select:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-link { border: none; background: transparent; color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; padding: var(--hf-s-xs) var(--hf-s-xs); border-radius: var(--hf-r-xs); }
.bsf-link:hover { background: rgba(var(--accent-rgb), 0.1); }
.bsf-read { border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.12); color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-lg); cursor: pointer; transition: all var(--hf-motion-md); white-space: nowrap; }
.bsf-read:hover { background: rgba(var(--accent-rgb), 0.2); border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-compose { border: 1px dashed rgba(var(--accent-rgb), 0.35); background: transparent; color: var(--accent-text); font-size: var(--hf-f-xs); font-family: inherit; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-lg); cursor: pointer; white-space: nowrap; transition: all var(--hf-motion-md); }
.bsf-compose:hover { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.1); }

/* 补正文面板：任意书都能存入正文后阅读 */
.bsf-composer { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.2); border-radius: var(--hf-r-md); background: rgba(var(--bg-card-rgb), 0.6); }
.bsf-composer-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.bsf-composer-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--accent-text); }
.bsf-composer-hint { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; }
.bsf-composer-area { width: 100%; box-sizing: border-box; padding: var(--hf-s-sm); border: 1px solid rgba(var(--accent-rgb), 0.18); border-radius: var(--hf-r-sm); background: rgba(var(--hf-black-rgb), 0.22); color: var(--text-high); font-family: inherit; font-size: var(--hf-f-xs); line-height: 1.7; resize: vertical; }
.bsf-composer-area:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.bsf-composer-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); }
.bsf-upload-label { cursor: pointer; }
.bsf-composer-msg { font-size: var(--hf-f-xs); color: var(--accent-text); }
.bsf-del { border: none; background: transparent; color: rgba(var(--text-primary-rgb), 0.35); cursor: pointer; font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-xs); }
.bsf-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.bsf-session { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; padding-top: var(--hf-s-sm); border-top: 1px dashed rgba(var(--accent-rgb), 0.12); margin-top: var(--hf-s-xxs); }

@media (max-width: 480px) {
  .bsf { padding: var(--hf-s-md) var(--hf-s-md); }
  .bsf-input { min-width: 0; flex: 1 1 100%; }
  .bsf-input--num { width: 100%; flex: 1 1 100%; }
  .bsf-add .bsf-btn { flex: 1 1 100%; }
  .bsf-import-row { flex-direction: column; }
  .bsf-import-row .bsf-btn { width: 100%; }
  .bsf-book-main { min-width: 0; flex-basis: 100%; }
}
</style>
