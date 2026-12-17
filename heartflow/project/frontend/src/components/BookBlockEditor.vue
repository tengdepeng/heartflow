<template>
  <section class="bbe" aria-label="书籍块编辑器" data-test="book-block-editor">
    <header class="bbe-head">
      <div class="bbe-head-main">
        <span class="bbe-title">✎ 编辑《{{ title || '未命名' }}》</span>
        <span class="bbe-status" data-test="bbe-status">{{ saveHint }}</span>
      </div>
      <div class="bbe-tools" role="toolbar" aria-label="插入块">
        <button
          v-for="t in toolTypes"
          :key="t"
          type="button"
          class="bbe-tool"
          :data-test="`bbe-add-${t}`"
          :title="BLOCK_TYPE_META[t].hint"
          @click="addBlock(t)"
        >{{ BLOCK_TYPE_META[t].icon }} {{ BLOCK_TYPE_META[t].label }}</button>
      </div>
    </header>

    <div ref="scrollerRef" class="bbe-body" data-test="bbe-body">
      <div v-if="blocks.length === 0" class="bbe-empty" data-test="bbe-empty">
        这是空白正文。点上方工具插入第一段，或从旧正文迁移的内容会自动出现在这里。
      </div>

      <div
        v-for="(b, idx) in blocks"
        :key="b.id"
        class="bbe-block"
        :class="{ 'bbe-drag-over': dragOverId === b.id, 'bbe-focused': focusedId === b.id }"
        :data-test="`bbe-block-${idx}`"
        draggable="true"
        @dragstart="onDragStart(b.id, $event)"
        @dragover.prevent="dragOverId = b.id"
        @dragleave="dragOverId === b.id && (dragOverId = '')"
        @drop.prevent="onDrop(b.id)"
        @dragend="dragOverId = ''"
      >
        <div class="bbe-block-bar">
          <span class="bbe-handle" aria-hidden="true" title="拖动排序">⋮⋮</span>
          <span class="bbe-kind" :data-test="`bbe-kind-${idx}`">{{ BLOCK_TYPE_META[b.type].label }}</span>
          <span class="bbe-block-actions">
            <button type="button" class="bbe-mini" :title="'向上移动'" :data-test="`bbe-up-${idx}`" :disabled="idx === 0" @click="moveUp(b.id)"><UiIcon name="up" /></button>
            <button type="button" class="bbe-mini" :title="'向下移动'" :data-test="`bbe-down-${idx}`" :disabled="idx === blocks.length - 1" @click="moveDown(b.id)"><UiIcon name="down" /></button>
            <button type="button" class="bbe-mini" title="复制此块" :data-test="`bbe-dup-${idx}`" @click="dup(b.id)"><UiIcon name="copy" /></button>
            <button type="button" class="bbe-mini bbe-danger" title="删除此块" :data-test="`bbe-del-${idx}`" @click="del(b.id)"><UiIcon name="close" /></button>
          </span>
        </div>

        <!-- 文本类：段落 / 标题 / 引用 -->
        <template v-if="b.type === 'paragraph' || b.type === 'heading' || b.type === 'quote'">
          <textarea
            class="bbe-area"
            :class="`bbe-area-${b.type}`"
            rows="3"
            :placeholder="b.type === 'heading' ? '写一个小标题…' : b.type === 'quote' ? '写一段引文…' : '写正文…'"
            :data-test="`bbe-area-${idx}`"
            :value="b.text"
            @input="onTextInput(b.id, ($event.target as HTMLTextAreaElement).value)"
            @focus="onFocus(b.id, ($event.target as HTMLTextAreaElement).selectionStart)"
            @keyup="onCaret(b.id, ($event.target as HTMLTextAreaElement).selectionStart)"
            @click="onCaret(b.id, ($event.target as HTMLTextAreaElement).selectionStart)"
          ></textarea>
          <label v-if="b.type === 'heading'" class="bbe-sub-field">
            层级
            <select :value="b.level" :data-test="`bbe-level-${idx}`" @change="onLevel(b.id, ($event.target as HTMLSelectElement).value)">
              <option value="2">二级</option><option value="3">三级</option><option value="4">四级</option>
            </select>
          </label>
          <input v-if="b.type === 'quote'" class="bbe-input bbe-sub-input" placeholder="出处（可选）" :value="b.source || ''" :data-test="`bbe-source-${idx}`" @input="onSource(b.id, ($event.target as HTMLInputElement).value)" />
        </template>

        <!-- 列表 -->
        <template v-else-if="b.type === 'list'">
          <div v-for="(item, i) in b.items" :key="i" class="bbe-list-row">
            <span class="bbe-list-mark">{{ b.ordered ? `${i + 1}.` : '·' }}</span>
            <input class="bbe-input" placeholder="条目" :value="item" :data-test="`bbe-list-${idx}-${i}`" @input="onListItem(b.id, i, ($event.target as HTMLInputElement).value)" />
            <button aria-label="删除列表项" type="button" class="bbe-mini bbe-danger" :data-test="`bbe-list-del-${idx}-${i}`" @click="removeListItem(b.id, i)"><UiIcon name="close" /></button>
          </div>
          <button type="button" class="bbe-add-row" :data-test="`bbe-list-add-${idx}`" @click="addListItem(b.id)">+ 条目</button>
          <label class="bbe-toggle"><input type="checkbox" :checked="!!b.ordered" :data-test="`bbe-list-ordered-${idx}`" @change="onOrdered(b.id, ($event.target as HTMLInputElement).checked)" /> 有序</label>
        </template>

        <!-- 表格 -->
        <template v-else-if="b.type === 'table'">
          <div class="bbe-table-wrap">
            <table class="bbe-table">
              <thead>
                <tr>
                  <th v-for="(h, ci) in b.header" :key="ci">
                    <input class="bbe-cell-input" :value="h" :data-test="`bbe-th-${idx}-${ci}`" @input="onTableHeader(b.id, ci, ($event.target as HTMLInputElement).value)" />
                  </th>
                  <th class="bbe-table-ctrl"><button type="button" class="bbe-mini bbe-danger" :data-test="`bbe-col-del-${idx}`" :disabled="b.header.length <= 1" @click="removeCol(b.id)">−列</button></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, ri) in b.rows" :key="ri">
                  <td v-for="(cell, ci) in row" :key="ci">
                    <input class="bbe-cell-input" :value="cell" :data-test="`bbe-td-${idx}-${ri}-${ci}`" @input="onTableCell(b.id, ri, ci, ($event.target as HTMLInputElement).value)" />
                  </td>
                  <td class="bbe-table-ctrl"><button aria-label="删除行" type="button" class="bbe-mini bbe-danger" :data-test="`bbe-row-del-${idx}-${ri}`" @click="removeRow(b.id, ri)"><UiIcon name="close" /></button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="bbe-table-actions">
            <button type="button" class="bbe-add-row" :data-test="`bbe-col-add-${idx}`" @click="addCol(b.id)">+ 列</button>
            <button type="button" class="bbe-add-row" :data-test="`bbe-row-add-${idx}`" @click="addRow(b.id)">+ 行</button>
          </div>
        </template>

        <!-- 图片 -->
        <template v-else-if="b.type === 'image'">
          <div class="bbe-media">
            <img v-if="mediaSrc[b.id]" class="bbe-preview" :src="mediaSrc[b.id]!" :alt="b.alt || '图片预览'" :data-test="`bbe-img-${idx}`" />
            <div v-else class="bbe-media-empty" :data-test="`bbe-img-empty-${idx}`">还没有图片。选本地文件（存本地）或填外链地址。</div>
            <label class="bbe-file-label">
              选本地图片
              <input type="file" accept="image/*" hidden :data-test="`bbe-img-file-${idx}`" @change="onImageFile(b.id, $event)" />
            </label>
            <input class="bbe-input" placeholder="或外链图 URL" :value="b.url || ''" :data-test="`bbe-img-url-${idx}`" @input="onImageUrl(b.id, ($event.target as HTMLInputElement).value)" />
            <input class="bbe-input bbe-sub-input" placeholder="图注（可选）" :value="b.caption || ''" :data-test="`bbe-img-cap-${idx}`" @input="onCaption(b.id, ($event.target as HTMLInputElement).value)" />
          </div>
        </template>

        <!-- 链接 -->
        <template v-else-if="b.type === 'link'">
          <div class="bbe-media">
            <input class="bbe-input" placeholder="https://…" :value="b.url" :data-test="`bbe-link-url-${idx}`" @input="onLinkUrl(b.id, ($event.target as HTMLInputElement).value)" />
            <input class="bbe-input bbe-sub-input" placeholder="标题" :value="b.title" :data-test="`bbe-link-title-${idx}`" @input="onLinkTitle(b.id, ($event.target as HTMLInputElement).value)" />
            <input class="bbe-input bbe-sub-input" placeholder="备注（可选）" :value="b.note || ''" :data-test="`bbe-link-note-${idx}`" @input="onLinkNote(b.id, ($event.target as HTMLInputElement).value)" />
            <button type="button" class="bbe-link-btn" :disabled="!isSafeUrl(b.url)" :data-test="`bbe-link-open-${idx}`" @click="emit('open-link', b.url)">↗ 打开链接</button>
          </div>
        </template>

        <!-- 视频 -->
        <template v-else-if="b.type === 'video'">
          <div class="bbe-media">
            <label class="bbe-file-label">
              选本地视频
              <input type="file" accept="video/*" hidden :data-test="`bbe-video-file-${idx}`" @change="onVideoFile(b.id, $event)" />
            </label>
            <input class="bbe-input" placeholder="或外链视频 URL" :value="b.url || ''" :data-test="`bbe-video-url-${idx}`" @input="onVideoUrl(b.id, ($event.target as HTMLInputElement).value)" />
            <input class="bbe-input bbe-sub-input" placeholder="说明（可选）" :value="b.caption || ''" :data-test="`bbe-video-cap-${idx}`" @input="onCaption(b.id, ($event.target as HTMLInputElement).value)" />
            <button
              type="button"
              class="bbe-link-btn"
              :disabled="!mediaSrc[b.id] && !b.url"
              :data-test="`bbe-video-popout-${idx}`"
              @click="onPopout(b)"
            >▢ 小窗播放</button>
          </div>
        </template>
      </div>
    </div>

    <footer class="bbe-foot">
      <span class="bbe-hint">{{ blocks.length }} 块 · 自动保存在本地</span>
      <button type="button" class="bbe-foot-btn" :data-test="'bbe-read'" @click="emit('switch-to-read')">切回阅读</button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { onBeforeUnmount, ref, watch } from 'vue'
import {
  BLOCK_TYPE_META, deleteBlock, duplicateBlock, loadBlocks, loadEditPos,
  moveBlock, newBlock, saveBlocks, saveEditPos, updateBlock,
  type BlockType, type BookBlock, type TableBlock,
} from '../modules/reading/book-blocks'
import { putMediaBlob, resolveMediaSrc } from '../modules/settings/media-blob-store'

const props = withDefaults(defineProps<{
  bookId: string
  title?: string
  /** 外部触发一次滚动到底（追加块后） */
  scrollToBottomToken?: number
}>(), { title: '', scrollToBottomToken: 0 })

const emit = defineEmits<{
  (e: 'open-link', url: string): void
  (e: 'popout-video', block: BookBlock, src: string): void
  (e: 'switch-to-read'): void
  (e: 'change', blocks: BookBlock[]): void
}>()

const toolTypes: BlockType[] = ['paragraph', 'heading', 'quote', 'list', 'table', 'image', 'link', 'video']
const blocks = ref<BookBlock[]>([])
const scrollerRef = ref<HTMLElement | null>(null)
const focusedId = ref('')
const dragId = ref('')
const dragOverId = ref('')
const saveHint = ref('已同步')
const mediaSrc = ref<Record<string, string>>({})
let saveTimer: ReturnType<typeof setTimeout> | null = null
let firstPendingAt = 0
let restored = false

function isSafeUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch { return false }
}

function load(): void {
  blocks.value = loadBlocks(props.bookId)
  restored = false
  void resolveMedia()
}

function resolveMedia(): void {
  for (const b of blocks.value) {
    if (b.type === 'image' && (b.imageRef || b.url)) {
      void resolveMediaOne(b.id, (b.imageRef || b.url) as string)
    } else if (b.type === 'video' && (b.videoRef || b.url)) {
      void resolveMediaOne(b.id, (b.videoRef || b.url) as string)
    }
  }
}

async function resolveMediaOne(id: string, ref: string): Promise<void> {
  const src = await resolveMediaSrc(ref)
  if (src) mediaSrc.value = { ...mediaSrc.value, [id]: src }
}

/** 防抖 + maxWait：持续输入最多 1500ms 强制落盘，避免崩溃丢全部输入 */
function scheduleSave(): void {
  if (!firstPendingAt) firstPendingAt = Date.now()
  saveHint.value = '正在保存…'
  if (saveTimer) clearTimeout(saveTimer)
  const waited = Date.now() - firstPendingAt
  const delay = Math.min(300, Math.max(0, 1500 - waited))
  saveTimer = setTimeout(flush, delay)
}

function flush(): void {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  if (!props.bookId) return
  saveBlocks(props.bookId, blocks.value)
  firstPendingAt = 0
  saveHint.value = '已保存'
}

function apply(next: BookBlock[]): void {
  blocks.value = next
  scheduleSave()
  emit('change', next)
}

function addBlock(type: BlockType): void {
  const b = newBlock(type)
  apply([...blocks.value, b])
  focusedId.value = b.id
  void (async () => {
    await Promise.resolve()
    const el = scrollerRef.value?.querySelector(`[data-test="bbe-area-${blocks.value.length - 1}"]`) as HTMLTextAreaElement | null
    el?.focus()
    if (scrollerRef.value) scrollerRef.value.scrollTop = scrollerRef.value.scrollHeight
  })()
}

function onTextInput(id: string, text: string): void {
  apply(updateBlock(blocks.value, id, { text } as Partial<BookBlock>))
}
function onSource(id: string, source: string): void {
  apply(updateBlock(blocks.value, id, { source } as Partial<BookBlock>))
}
function onLevel(id: string, level: string): void {
  const lv = Number(level) === 3 ? 3 : Number(level) === 4 ? 4 : 2
  apply(updateBlock(blocks.value, id, { level: lv } as Partial<BookBlock>))
}
function onCaret(id: string, offset: number): void {
  focusedId.value = id
  if (props.bookId) saveEditPos(props.bookId, id, offset, scrollerRef.value?.scrollTop ?? 0)
}
function onFocus(id: string, offset: number): void {
  restored = true
  onCaret(id, offset)
}

function del(id: string): void { apply(deleteBlock(blocks.value, id)) }
function dup(id: string): void { apply(duplicateBlock(blocks.value, id)) }
function moveUp(id: string): void {
  const i = blocks.value.findIndex(b => b.id === id)
  if (i > 0) apply(moveBlock(blocks.value, id, blocks.value[i - 1].id))
}
function moveDown(id: string): void {
  const i = blocks.value.findIndex(b => b.id === id)
  if (i >= 0 && i < blocks.value.length - 1) {
    const next = moveBlockToAfter(blocks.value, id, blocks.value[i + 2]?.id || '')
    apply(next)
  }
}
/** moveBlock 只支持「移到某块之前」，向下移需先拿再插到后一块之前 */
function moveBlockToAfter(list: BookBlock[], id: string, afterId: string): BookBlock[] {
  const i = list.findIndex(b => b.id === id)
  if (i < 0) return list
  const next = list.slice()
  const [moved] = next.splice(i, 1)
  const at = afterId ? next.findIndex(b => b.id === afterId) : next.length
  next.splice(at < 0 ? next.length : at, 0, moved)
  return next
}
function onDragStart(id: string, e: DragEvent): void {
  dragId.value = id
  e.dataTransfer?.setData('text/plain', id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDrop(targetId: string): void {
  if (dragId.value && dragId.value !== targetId) apply(moveBlock(blocks.value, dragId.value, targetId))
  dragId.value = ''
  dragOverId.value = ''
}

// 列表
function onListItem(id: string, i: number, value: string): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'list') return
  const items = b.items.slice(); items[i] = value
  apply(updateBlock(blocks.value, id, { items } as Partial<BookBlock>))
}
function addListItem(id: string): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'list') return
  apply(updateBlock(blocks.value, id, { items: [...b.items, ''] } as Partial<BookBlock>))
}
function removeListItem(id: string, i: number): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'list' || b.items.length <= 1) return
  apply(updateBlock(blocks.value, id, { items: b.items.filter((_, k) => k !== i) } as Partial<BookBlock>))
}
function onOrdered(id: string, ordered: boolean): void {
  apply(updateBlock(blocks.value, id, { ordered } as Partial<BookBlock>))
}

// 表格
function onTableHeader(id: string, ci: number, value: string): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'table') return
  const header = b.header.slice(); header[ci] = value
  apply(updateBlock(blocks.value, id, { header } as Partial<BookBlock>))
}
function onTableCell(id: string, ri: number, ci: number, value: string): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'table') return
  const rows = b.rows.map((r, i) => i === ri ? r.map((c, j) => j === ci ? value : c) : r)
  apply(updateBlock(blocks.value, id, { rows } as Partial<BookBlock>))
}
function addRow(id: string): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'table') return
  const rows = [...b.rows, b.header.map(() => '')]
  apply(updateBlock(blocks.value, id, { rows } as Partial<BookBlock>))
}
function removeRow(id: string, ri: number): void {
  const b = blocks.value.find(x => x.id === id)
  if (!b || b.type !== 'table' || b.rows.length <= 1) return
  apply(updateBlock(blocks.value, id, { rows: b.rows.filter((_, i) => i !== ri) } as Partial<BookBlock>))
}
function addCol(id: string): void {
  const b = blocks.value.find(x => x.id === id) as TableBlock | undefined
  if (!b || b.type !== 'table') return
  apply(updateBlock(blocks.value, id, {
    header: [...b.header, `列${b.header.length + 1}`],
    rows: b.rows.map(r => [...r, '']),
  } as Partial<BookBlock>))
}
function removeCol(id: string): void {
  const b = blocks.value.find(x => x.id === id) as TableBlock | undefined
  if (!b || b.type !== 'table' || b.header.length <= 1) return
  const last = b.header.length - 1
  apply(updateBlock(blocks.value, id, {
    header: b.header.filter((_, i) => i !== last),
    rows: b.rows.map(r => r.filter((_, i) => i !== last)),
  } as Partial<BookBlock>))
}

// 媒体
async function onImageFile(id: string, e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const ref = await putMediaBlob(file)
  apply(updateBlock(blocks.value, id, { imageRef: ref, url: '' } as Partial<BookBlock>))
  await resolveMediaOne(id, ref)
  input.value = ''
}
function onImageUrl(id: string, url: string): void {
  apply(updateBlock(blocks.value, id, { url, imageRef: '' } as Partial<BookBlock>))
  if (url) void resolveMediaOne(id, url)
}
async function onVideoFile(id: string, e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const ref = await putMediaBlob(file)
  apply(updateBlock(blocks.value, id, { videoRef: ref, url: '' } as Partial<BookBlock>))
  await resolveMediaOne(id, ref)
  input.value = ''
}
function onVideoUrl(id: string, url: string): void {
  apply(updateBlock(blocks.value, id, { url, videoRef: '' } as Partial<BookBlock>))
  if (url) void resolveMediaOne(id, url)
}
function onCaption(id: string, caption: string): void {
  apply(updateBlock(blocks.value, id, { caption } as Partial<BookBlock>))
}
function onLinkUrl(id: string, url: string): void {
  apply(updateBlock(blocks.value, id, { url } as Partial<BookBlock>))
}
function onLinkTitle(id: string, title: string): void {
  apply(updateBlock(blocks.value, id, { title } as Partial<BookBlock>))
}
function onLinkNote(id: string, note: string): void {
  apply(updateBlock(blocks.value, id, { note } as Partial<BookBlock>))
}
async function onPopout(b: BookBlock): Promise<void> {
  if (b.type !== 'video') return
  const src = mediaSrc.value[b.id] || b.url || ''
  if (!src) return
  emit('popout-video', b, src)
}

function restoreEditPos(): void {
  if (restored || !props.bookId || !blocks.value.length) return
  const pos = loadEditPos(props.bookId)
  restored = true
  if (!pos) return
  const target = blocks.value.find(b => b.id === pos.blockId)
  if (!target) return
  const idx = blocks.value.indexOf(target)
  const el = scrollerRef.value?.querySelector(`[data-test="bbe-area-${idx}"]`) as HTMLTextAreaElement | null
  if (scrollerRef.value) scrollerRef.value.scrollTop = pos.scrollTop
  if (el) {
    el.focus()
    const at = Math.min(pos.caretOffset, el.value.length)
    el.setSelectionRange(at, at)
  }
}

watch(() => props.bookId, () => { flush(); load(); void Promise.resolve().then(restoreEditPos) })
watch(() => props.scrollToBottomToken, (n) => {
  if (n > 0 && scrollerRef.value) scrollerRef.value.scrollTop = scrollerRef.value.scrollHeight
})
onBeforeUnmount(() => { flush() })

load()
void Promise.resolve().then(restoreEditPos)

defineExpose({ flush })
</script>

<style scoped>
.bbe { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.bbe-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--hf-s-md); }
.bbe-head-main { display: flex; align-items: baseline; gap: 10px; }
.bbe-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); font-size: var(--hf-f-lg); font-weight: 500; }
.bbe-status { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
.bbe-tools { display: flex; flex-wrap: wrap; gap: 6px; }
.bbe-tool { border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: rgba(var(--hf-white-rgb), 0.06); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border-radius: var(--hf-r-pill); padding: 4px 10px; font-size: var(--hf-f-sm); cursor: pointer; }
.bbe-tool:hover { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.5); }
.bbe-body { display: flex; flex-direction: column; gap: 10px; max-height: 62vh; overflow-y: auto; padding: 4px; }
.bbe-empty { padding: 28px; text-align: center; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); border: 1px dashed rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md); }
.bbe-block { border: 1px solid rgba(var(--hf-white-rgb), 0.14); border-radius: var(--hf-r-md); background: var(--bg-surface); padding: 10px 12px; }
.bbe-focused { border-color: rgba(var(--accent-rgb), 0.55); }
.bbe-drag-over { border-color: rgba(var(--accent-rgb), 0.8); }
.bbe-block-bar { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.bbe-handle { cursor: grab; color: rgba(var(--hf-white-rgb), 0.5); }
.bbe-kind { color: rgba(var(--accent-rgb), 0.95); font-size: var(--hf-f-sm); }
.bbe-block-actions { margin-left: auto; display: flex; gap: 4px; }
.bbe-mini { border: 1px solid rgba(var(--hf-white-rgb), 0.16); background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); border-radius: 6px; min-width: 24px; height: 24px; cursor: pointer; }
.bbe-mini:hover:not(:disabled) { background: rgba(var(--hf-white-rgb), 0.1); }
.bbe-mini:disabled { opacity: 0.3; cursor: default; }
.bbe-danger { color: rgba(var(--hf-ink-azure-red-240-242-255-rgb, 255, 160, 160), 0.9); }
.bbe-area { width: 100%; box-sizing: border-box; resize: vertical; background: rgba(var(--hf-overlay-white-12), 1); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border: 1px solid rgba(var(--hf-white-rgb), 0.14); border-radius: 8px; padding: 8px 10px; font-size: var(--hf-f-md); line-height: 1.6; }
.bbe-area-heading { font-size: var(--hf-f-lg); font-weight: 500; }
.bbe-area-quote { border-left: 3px solid rgba(var(--accent-rgb), 0.7); }
.bbe-input { width: 100%; box-sizing: border-box; background: rgba(var(--hf-overlay-white-12), 1); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border: 1px solid rgba(var(--hf-white-rgb), 0.14); border-radius: 8px; padding: 6px 10px; font-size: var(--hf-f-sm); }
.bbe-sub-input, .bbe-sub-field { margin-top: 6px; }
.bbe-sub-field { display: flex; align-items: center; gap: 8px; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); }
.bbe-sub-field select { background: rgba(var(--hf-overlay-white-12), 1); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border: 1px solid rgba(var(--hf-white-rgb), 0.14); border-radius: 6px; padding: 3px 6px; }
.bbe-list-row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.bbe-list-mark { color: rgba(var(--accent-rgb), 0.9); min-width: 20px; }
.bbe-add-row { border: 1px dashed rgba(var(--hf-white-rgb), 0.24); background: transparent; color: rgba(var(--accent-rgb), 0.95); border-radius: 6px; padding: 3px 10px; font-size: var(--hf-f-sm); cursor: pointer; }
.bbe-toggle { margin-left: 10px; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); }
.bbe-table-wrap { overflow-x: auto; }
.bbe-table { border-collapse: collapse; width: 100%; }
.bbe-table th, .bbe-table td { border: 1px solid rgba(var(--hf-white-rgb), 0.14); padding: 2px; }
.bbe-cell-input { width: 100%; box-sizing: border-box; background: transparent; color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border: 0; padding: 4px; font-size: var(--hf-f-sm); }
.bbe-table-ctrl { width: 40px; }
.bbe-table-actions { display: flex; gap: 8px; margin-top: 6px; }
.bbe-media { display: flex; flex-direction: column; gap: 6px; }
.bbe-preview { max-width: 100%; max-height: 260px; border-radius: 8px; }
.bbe-media-empty { padding: 16px; border: 1px dashed rgba(var(--hf-white-rgb), 0.2); border-radius: 8px; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
.bbe-file-label { align-self: flex-start; border: 1px solid rgba(var(--accent-rgb), 0.5); color: rgba(var(--accent-rgb), 0.95); border-radius: var(--hf-r-pill); padding: 4px 10px; font-size: var(--hf-f-sm); cursor: pointer; }
.bbe-link-btn { align-self: flex-start; border: 1px solid rgba(var(--accent-rgb), 0.6); background: rgba(var(--accent-rgb), 0.12); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border-radius: var(--hf-r-pill); padding: 5px 12px; font-size: var(--hf-f-sm); cursor: pointer; }
.bbe-link-btn:disabled { opacity: 0.35; cursor: default; }
.bbe-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.bbe-hint { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
.bbe-foot-btn { border: 1px solid rgba(var(--accent-rgb), 0.55); background: rgba(var(--accent-rgb), 0.12); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); border-radius: var(--hf-r-pill); padding: 5px 14px; font-size: var(--hf-f-sm); cursor: pointer; }
</style>
