<template>
  <section class="cp" aria-label="书籍创作工作台" data-test="compose-panel">
    <header class="hf-panel-head cp-head">
      <div class="cp-head-main">
        <span class="hf-panel-title cp-title">✎ 著书 · 书籍创作工作台</span>
        <span class="hf-panel-sub cp-sub">写书名 → 选书 → 块编辑（文字/图片/表格/链接/视频）</span>
      </div>
      <div v-if="selectedId" class="cp-modes" role="tablist" aria-label="著书工作模式">
        <button
          v-for="m in modeItems"
          :key="m.key"
          type="button"
          role="tab"
          class="cp-mode"
          :class="{ active: mode === m.key }"
          :aria-selected="mode === m.key"
          :data-test="`cp-mode-${m.key}`"
          @click="mode = m.key"
        >{{ m.label }}</button>
      </div>
    </header>

    <div class="cp-picker">
      <label class="cp-field">
        <span>书名</span>
        <input v-model="newTitle" class="cp-input" placeholder="例如：中国传统文学" data-test="cp-new-title" @keydown.enter="createBook" />
      </label>
      <button type="button" class="hf-btn" :disabled="!newTitle.trim()" data-test="cp-create" @click="createBook">+ 新建并编辑</button>
      <label class="cp-field cp-field-grow">
        <span>正在编辑</span>
        <select v-model="selectedId" class="cp-select" data-test="cp-book-select" @change="onSelect">
          <option value="">— 选一本书 —</option>
          <option v-for="b in books" :key="b.id" :value="b.id">{{ b.title }}</option>
        </select>
      </label>
    </div>

    <div class="cp-import">
      <label class="cp-check">
        <input v-model="ocrConsent" type="checkbox" data-test="cp-ocr-consent" />
        <span>开启本地文字识别（模型已随包安装，仅本机运行，不联网）</span>
      </label>
      <label class="cp-field">
        <span>识别类型</span>
        <select v-model="ocrLang" class="cp-select cp-lang-select" data-test="cp-ocr-lang">
          <option v-for="it in langItems" :key="it.key" :value="it.key">{{ it.label }}</option>
        </select>
      </label>
      <label class="hf-btn cp-import-label" :class="{ disabled: importing }">
        {{ importing ? importProgress : '📷 导入图片书（可多选）' }}
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          data-test="cp-image-book-file"
          @change="onImageBookImport"
        />
      </label>
      <span class="cp-import-note">书页照片 → 逐页识别成可改文字，原图保留在旁边对照</span>
      <span v-if="ocrLang === 'handwrite' || ocrLang === 'handwrite_vert'" class="cp-import-note" data-test="cp-handwrite-note">
        手写增强首次识别需加载约 36MB 本地模型（约 21MB 模型 + 15MB 运行时），仅本机运行
      </span>
    </div>

    <p v-if="hint" class="cp-hint" role="status" data-test="cp-hint">{{ hint }}</p>

    <template v-if="selectedId">
      <!-- 编辑器保活：切到导图/图谱不卸载，回来光标与续编位置还在 -->
      <div v-show="mode === 'edit'" data-test="cp-editor-wrap">
        <BookBlockEditor
          :key="selectedId"
          :book-id="selectedId"
          :title="selectedTitle"
          @open-link="onOpenLink"
          @popout-video="onPopoutVideo"
          @switch-to-read="onSwitchToRead"
          @change="onChange"
        />
      </div>
      <BookStructureView
        v-show="mode !== 'edit'"
        :book-id="selectedId"
        :title="selectedTitle"
        :blocks="editorBlocks"
        :mode="mode === 'graph' ? 'graph' : 'mind'"
        @update:mode="onStructureMode"
      />
    </template>
    <div v-else class="cp-empty" data-test="cp-empty">
      新建一本书，或从下拉框选一本已有的书开始编辑。已有纯文本正文会自动转成可编辑段落，不会丢。
    </div>

    <!-- 视频小窗：卡片内播放不打断编辑（浮层路线预留，后续可接 FloatingLayerHost 拖拽） -->
    <div v-if="videoFloat" class="cp-vfloat" data-test="cp-vfloat" role="dialog" aria-label="视频小窗">
      <div class="cp-vfloat-bar">
        <span class="cp-vfloat-title">▷ 视频小窗</span>
        <button type="button" class="cp-vfloat-close" title="关闭小窗" data-test="cp-vfloat-close" @click="closeVideo"><UiIcon name="close" /></button>
      </div>
      <video :src="videoFloat.src" controls autoplay playsinline class="cp-vfloat-video" data-test="cp-vfloat-video"></video>
      <p class="cp-vfloat-hint">小窗播放不影响编辑。声音随视频。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import BookBlockEditor from './BookBlockEditor.vue'
import BookStructureView from './BookStructureView.vue'
import { useReadingHall } from '../modules/reading'
import { blocksToPlainText, loadBlocks, saveBlocks } from '../modules/reading/book-blocks'
import { saveBookContent } from '../modules/reading/book-content'
import { importImageBook } from '../modules/reading/book-image-import'
import { getOcrLang, setOcrLang, OCR_LANG_LABELS, type OcrLang } from '../modules/knowledge/alchemy'
import { storage } from '../engine/storage'
import type { BookBlock } from '../modules/reading/book-blocks'

type ComposeMode = 'edit' | 'mind' | 'graph'

/** 上次编辑的书（“退出再进来记住从哪开始”）：仅存 id，书被删则回落空 */
const COMPOSE_LAST_BOOK_KEY = 'hf:reading:compose_last_book'

const emit = defineEmits<{
  (e: 'switch-to-read'): void
}>()

const hall = useReadingHall()
const books = computed(() => hall.books.value)
function loadLastBookId(): string {
  const id = storage.getKV<string>(COMPOSE_LAST_BOOK_KEY, '')
  return id && books.value.some(b => b.id === id) ? id : ''
}
const newTitle = ref('')
const selectedId = ref(loadLastBookId())
const hint = ref('')
const videoFloat = ref<{ id: string; src: string } | null>(null)
/** 图片书导入：OCR 开关必须用户主动勾选，默认不碰设置 */
const ocrConsent = ref(false)
const importing = ref(false)
const importProgress = ref('')
/** 本次识别类型：竖排古籍必须选对应模型，否则不是「率低」而是读不通 */
const ocrLang = ref<OcrLang>(getOcrLang())
const langItems = (Object.entries(OCR_LANG_LABELS) as Array<[OcrLang, string]>)
  .map(([key, label]) => ({ key, label }))
watch(ocrLang, (v) => setOcrLang(v))
const selectedTitle = computed(() => books.value.find(b => b.id === selectedId.value)?.title || '')

/** 三态工作台：编辑保活 + 导图 / 图谱只读视图一键切换 */
const modeItems: Array<{ key: ComposeMode; label: string }> = [
  { key: 'edit', label: '块编辑' },
  { key: 'mind', label: '思维导图' },
  { key: 'graph', label: '知识图谱' },
]
const mode = ref<ComposeMode>('edit')
/** 编辑器的当前块快照，供结构视图实时投影（不另写存储） */
const editorBlocks = ref<BookBlock[]>([])

watch(selectedId, (id) => {
  editorBlocks.value = id ? loadBlocks(id) : []
  mode.value = 'edit'
}, { immediate: true })

function createBook(): void {
  const title = newTitle.value.trim()
  if (!title) return
  const existing = hall.books.value.find(b => b.title.trim() === title)
  if (existing) {
    selectedId.value = existing.id
    hint.value = `已打开同名书《${title}》，未新建重复书目。`
  } else {
    const book = hall.addBook(title, '', 200, [])
    selectedId.value = book.id
    hint.value = `已建《${title}》。在下方插入第一段开始写。`
  }
  videoFloat.value = null
  newTitle.value = ''
  rememberSelected()
}

/** 图片书导入：多图 → 图文对照块 + 纯文本镜像；失败页只留原图，不编造文字 */
async function onImageBookImport(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const files = Array.from(input?.files ?? [])
  input.value = ''
  if (!files.length || importing.value) return
  importing.value = true
  importProgress.value = '准备识别…'
  try {
    const result = await importImageBook(files, {
      title: newTitle.value.trim(),
      enableOcr: ocrConsent.value,
      lang: ocrLang.value,
      onProgress: (done, total) => { importProgress.value = `识别 ${done}/${total} 页…` },
    })
    if (!result.pages.length) {
      hint.value = result.errors.join('；') || '没有可识别的图片'
      return
    }
    // 同名不覆盖已有编辑成果，自动加后缀
    const base = result.title || files[0]?.name.replace(/\.[^.]+$/, '') || '图片书'
    let title = base
    let n = 2
    while (books.value.some(b => b.title.trim() === title)) title = `${base}（${n++}）`
    const book = hall.addBook(title, '', result.pages.length, ['图片书导入'])
    saveBlocks(book.id, result.blocks)
    saveBookContent(book.id, result.text)
    selectedId.value = book.id
    editorBlocks.value = result.blocks
    mode.value = 'edit'
    rememberSelected()
    newTitle.value = ''
    videoFloat.value = null
    const notes: string[] = []
    if (result.failedCount) notes.push(`${result.failedCount} 页未识别，原图已保留，可对照补写`)
    if (result.lowConfidenceCount) notes.push(`${result.lowConfidenceCount} 页置信度偏低，建议对照原图校对`)
    hint.value = `已导入《${title}》：${result.okCount} 页转成可编辑文字${notes.length ? `；${notes.join('；')}` : ''}。`
  } catch (err) {
    hint.value = `导入失败：${err instanceof Error ? err.message : String(err)}`
  } finally {
    importing.value = false
    importProgress.value = ''
  }
}

function rememberSelected(): void {
  storage.setKV(COMPOSE_LAST_BOOK_KEY, selectedId.value)
}

function onSelect(): void {
  rememberSelected()
  hint.value = selectedId.value ? '已载入上次编辑位置（若有）。' : ''
  videoFloat.value = null
}

function onOpenLink(url: string): void {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      hint.value = '只打开 http/https 链接，其它协议已拦截。'
      return
    }
  } catch {
    hint.value = '链接格式无效。'
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
  hint.value = `已在新标签打开：${url}`
}

function onPopoutVideo(_block: BookBlock, src: string): void {
  videoFloat.value = { id: String(Date.now()), src }
  hint.value = '视频已缩小为小窗，可继续编辑正文。'
}
function closeVideo(): void {
  videoFloat.value = null
}
function onSwitchToRead(): void {
  emit('switch-to-read')
}
function onStructureMode(next: 'mind' | 'graph'): void {
  mode.value = next
}
/** 编辑后的块正文拍平回纯文本镜像，供阅读/TTS/问书等旧消费者读最新版本 */
function onChange(blocks: BookBlock[]): void {
  editorBlocks.value = blocks
  if (!selectedId.value) return
  saveBookContent(selectedId.value, blocksToPlainText(blocks))
}
</script>

<style scoped>
.cp { display: flex; flex-direction: column; gap: var(--hf-s-md); position: relative; }
.cp-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.cp-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); font-size: var(--hf-f-lg); font-weight: 500; }
.cp-sub { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
.cp-modes { display: inline-flex; gap: var(--hf-s-xxs); padding: var(--hf-s-xxs); border: 1px solid rgba(var(--hf-white-rgb), 0.16); border-radius: var(--hf-r-pill); }
.cp-mode { border: 0; border-radius: var(--hf-r-pill); background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); padding: 4px 12px; cursor: pointer; }
.cp-mode.active { background: rgba(var(--accent-rgb), 0.18); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
.cp-picker { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; }
.cp-field { display: flex; flex-direction: column; gap: 4px; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); }
.cp-field-grow { flex: 1; min-width: 200px; }
.cp-input, .cp-select { background: rgba(var(--hf-overlay-white-12), 1); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border: 1px solid rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md); padding: 6px 10px; font-size: var(--hf-f-md); }
.cp-btn { border: 1px solid rgba(var(--accent-rgb), 0.6); background: rgba(var(--accent-rgb), 0.14); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border-radius: var(--hf-r-pill); padding: 6px 14px; font-size: var(--hf-f-sm); cursor: pointer; }
.cp-btn:disabled, .cp-btn.disabled { opacity: 0.35; cursor: default; }
.cp-import { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.cp-check { display: inline-flex; align-items: center; gap: 6px; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); cursor: pointer; }
.cp-check input { accent-color: rgb(var(--accent-rgb)); }
.cp-import-label { display: inline-block; cursor: pointer; }
.cp-import-note { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.62); font-size: var(--hf-f-xs); }
.cp-lang-select { max-width: 210px; }
.cp-hint { color: rgba(var(--accent-rgb), 0.95); font-size: var(--hf-f-sm); }
.cp-empty { padding: 28px; border: 1px dashed rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
.cp-vfloat { position: fixed; right: 20px; bottom: 20px; width: 340px; z-index: 60; border: 1px solid rgba(var(--accent-rgb), 0.5); border-radius: var(--hf-r-md); background: var(--bg-surface); padding: 8px; box-shadow: 0 8px 28px rgba(var(--hf-black-rgb), 0.45); }
.cp-vfloat-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.cp-vfloat-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); font-size: var(--hf-f-sm); }
.cp-vfloat-close { border: 0; background: transparent; color: rgb(var(--hf-ink-azure-red-240-242-255-rgb)); font-size: var(--hf-f-lg); cursor: pointer; }
.cp-vfloat-video { width: 100%; max-height: 200px; border-radius: 6px; display: block; }
.cp-vfloat-hint { margin: 6px 0 0; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
@media (max-width: 720px) { .cp-vfloat { width: calc(100vw - 40px); } }
</style>
