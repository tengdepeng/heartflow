<template>
  <div class="pl" data-test="pl-panel">
    <label class="pl-toggle">
      <input type="checkbox" data-test="pl-toggle" :checked="enabled" @change="onToggle" />
      多图一页排版导出（默认关）
    </label>

    <p v-if="!enabled" class="pl-hint" data-test="pl-hint">
      默认关闭。开启前不产生任何导出文件、不写配置；选图与调序仅为本次面板会话状态。
    </p>

    <template v-else>
      <p class="pl-hint" data-test="pl-hint">
        打印 HTML 与 PNG 拼版共用同一套排版参数；照片不离开设备，零外链、零网络。
      </p>

      <div class="pl-section">
        <span class="pl-label">尺寸模板</span>
        <div class="pl-row">
          <button v-for="s in sizes" :key="s.id" class="pl-filter"
            :class="{ active: size === s.id }" :data-test="`pl-size-${s.id}`"
            @click="size = s.id">{{ s.label }}</button>
        </div>
        <p class="pl-hint">{{ template.pxWidth }}×{{ template.pxHeight }}px · {{ template.columns }}×{{ template.rows }}/页</p>
      </div>

      <div class="pl-section">
        <label class="pl-toggle">
          <input type="checkbox" data-test="pl-book-cover" v-model="bookCover" />
          书册封面页（打印 / PDF 生效）
        </label>
        <input v-if="bookCover" v-model="bookTitle" class="pl-cover-title" data-test="pl-book-title"
          placeholder="书册标题，留空为「心流相册」" maxlength="60" />
        <p v-if="bookCover" class="pl-hint">封面只在打印 HTML 前插入，不改变 PNG 拼版；照片与文字均不离开设备。</p>
      </div>

      <div class="pl-section">
        <span class="pl-label">按日期批量</span>
        <div class="pl-row">
          <button v-for="d in dates" :key="d" class="pl-filter" :data-test="`pl-date-${d}`"
            @click="addKeys(flat.filter(x => x.date === d).map(x => x.key))">{{ d }}</button>
          <span v-if="!dates.length" class="pl-hint">暂无照片</span>
        </div>
      </div>

      <div v-if="albums.length" class="pl-section">
        <span class="pl-label">按相册批量</span>
        <div class="pl-row">
          <button v-for="a in albums" :key="a.id" class="pl-filter" :data-test="`pl-album-${a.id}`"
            @click="addKeys(flat.filter(x => x.albumId === a.id).map(x => x.key))">{{ a.name }}</button>
        </div>
      </div>

      <div class="pl-section">
        <span class="pl-label">手动勾选</span>
        <label v-for="x in flat" :key="x.key" class="pl-pick-row">
          <input type="checkbox" :data-test="`pl-pick-${x.key}`"
            :checked="selectedKeys.indexOf(x.key) >= 0" @change="togglePick(x.key)" />
          <span>{{ x.date }} #{{ x.index + 1 }}{{ x.caption ? ` · ${x.caption}` : '' }}</span>
        </label>
      </div>

      <div class="pl-section">
        <span class="pl-label">已选（{{ selectedKeys.length }} 张，拖动可调序）</span>
        <div class="pl-list" data-test="pl-selected">
          <div v-if="!selectedKeys.length" class="pl-hint" data-test="pl-empty">尚未选择照片</div>
          <div v-for="(key, i) in selectedKeys" :key="key" class="pl-item" draggable="true"
            @dragstart="onDragStart(i)" @dragover.prevent @drop="onDrop(i)">
            <span class="pl-order">{{ i + 1 }}</span>
            <span class="pl-item-name">{{ key }}</span>
            <button class="pl-del" :data-test="`pl-remove-${i}`" @click="removeAt(i)" aria-label="移除"><UiIcon name="close" /></button>
          </div>
        </div>
      </div>

      <div class="pl-section pl-actions">
        <button class="pd-btn" data-test="pl-print" :disabled="!pages.length" @click="onPrint">打印 / 另存 PDF</button>
        <button class="pd-btn" data-test="pl-export-png" :disabled="!pages.length || busy" @click="onExportPng">导出 PNG 拼版</button>
      </div>
      <p v-if="busy" class="pl-hint" data-test="pl-status">正在生成 PNG…</p>
      <p v-if="error" class="pl-error" data-test="pl-error">{{ error }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import type { PhotoEntry, PhotoAlbum } from '../modules/anchor/photo-diary'
import {
  PRINT_TEMPLATES,
  buildPrintLayoutHtml,
  layoutPages,
  normalizePrintLayout,
  type PrintSize,
} from '../modules/anchor/photo-print-layout'
import { composePrintPage, printDataUrlToBlob } from '../modules/anchor/photo-print-canvas'
import { downloadBlob, openPrintWindow } from '../modules/anchor/photo-diary-export'

const props = defineProps<{ entries: PhotoEntry[]; albums: PhotoAlbum[] }>()

// 选图/调序是面板会话态，刻意不持久化（不写 KV，默认关零变化）
const enabled = ref(false)
const size = ref<PrintSize>('a4')
const selectedKeys = ref<string[]>([])
const busy = ref(false)
const error = ref('')
// I3 · 书册封面页：仅打印/PDF 生效，默认关闭、不写 KV
const bookCover = ref(false)
const bookTitle = ref('')
let dragIndex = -1

const sizes: Array<{ id: PrintSize; label: string }> = [
  { id: 'a4', label: 'A4 竖版' },
  { id: '6inch', label: '6 寸照片' },
  { id: 'album', label: '相册册横版' },
]
const template = computed(() => PRINT_TEMPLATES[size.value])
const layout = computed(() => normalizePrintLayout({ size: size.value }))

const flat = computed(() => {
  const out: Array<{ key: string; date: string; index: number; image: string; caption: string; albumId: string }> = []
  for (const e of props.entries ?? []) {
    e.images.forEach((image, index) => {
      out.push({
        key: `${e.date}#${index}`, date: e.date, index, image,
        caption: e.captions?.[index] ?? '', albumId: e.albumId ?? '',
      })
    })
  }
  return out
})
const dates = computed(() => [...new Set(flat.value.map(x => x.date))].sort((a, b) => b.localeCompare(a)))
const selectedImages = computed(() => {
  const byKey = new Map(flat.value.map(x => [x.key, x]))
  return selectedKeys.value.map(k => byKey.get(k)).filter((x): x is NonNullable<typeof x> => !!x)
})
const pages = computed(() => layoutPages(selectedImages.value.map(x => x.image), layout.value))
const captions = computed(() => selectedImages.value.map(x => x.caption))

function onToggle(e: Event): void {
  enabled.value = (e.target as HTMLInputElement).checked
  error.value = ''
}
function addKeys(keys: readonly string[]): void {
  const next = [...selectedKeys.value]
  for (const k of keys) if (next.indexOf(k) < 0) next.push(k)
  selectedKeys.value = next
  error.value = ''
}
function togglePick(key: string): void {
  const i = selectedKeys.value.indexOf(key)
  if (i >= 0) selectedKeys.value = selectedKeys.value.filter(k => k !== key)
  else selectedKeys.value = [...selectedKeys.value, key]
  error.value = ''
}
function removeAt(index: number): void {
  selectedKeys.value = selectedKeys.value.filter((_, i) => i !== index)
}
function onDragStart(index: number): void {
  dragIndex = index
}
function onDrop(index: number): void {
  if (dragIndex < 0 || dragIndex === index) return
  const next = [...selectedKeys.value]
  const [moved] = next.splice(dragIndex, 1)
  next.splice(index, 0, moved)
  selectedKeys.value = next
  dragIndex = -1
}
function onPrint(): void {
  error.value = ''
  const selectedDates = selectedImages.value.map(x => x.date).filter(Boolean).sort()
  const html = buildPrintLayoutHtml(pages.value, layout.value, captions.value, bookCover.value
    ? {
        title: bookTitle.value.trim() || '心流相册',
        subtitle: '逐日心锚 · 本地生成',
        dateRange: selectedDates.length ? `${selectedDates[0]} — ${selectedDates[selectedDates.length - 1]}` : '',
      }
    : undefined)
  if (!html || !openPrintWindow(html)) error.value = '打印窗口被拦截或没有可打印的照片。'
}
async function onExportPng(): Promise<void> {
  if (busy.value || !pages.value.length) return
  busy.value = true
  error.value = ''
  try {
    for (let i = 0; i < pages.value.length; i++) {
      const dataUrl = await composePrintPage(pages.value[i], layout.value, captions.value, i)
      const blob = printDataUrlToBlob(dataUrl)
      if (blob) downloadBlob(blob, `heartflow-print-${size.value}-${i + 1}.png`)
    }
  } catch {
    error.value = 'PNG 生成失败，请改用打印导出。'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.pl { margin-bottom: var(--hf-s-md); }
.pl-toggle { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); cursor: pointer; }
.pl-hint { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); margin: 4px 0; }
.pl-cover-title {
  min-height: 36px; padding: 0 var(--hf-s-sm);
  border: 1px solid rgba(140, 160, 190, 0.25); border-radius: var(--hf-r-sm);
  background: var(--bg-input); color: var(--text-primary); font-size: var(--hf-f-sm);
}
.pl-section { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: 4px; }
.pl-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.pl-row { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.pl-filter {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent; color: rgb(var(--hf-ink-azure-170-182-201-rgb)); font-size: var(--hf-f-xs); cursor: pointer;
}
.pl-filter.active { background: rgba(120, 150, 200, 0.22); border-color: rgba(140, 170, 220, 0.5); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.pl-pick-row { display: flex; gap: 6px; align-items: center; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.pl-list { display: flex; flex-direction: column; gap: 2px; max-height: 160px; overflow-y: auto; }
.pl-item { display: flex; align-items: center; gap: 6px; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); padding: 2px 4px; border: 1px solid rgba(140,160,190,.18); border-radius: 4px; }
.pl-order { color: #8fd3a0; min-width: 18px; }
.pl-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.pl-del { border: none; background: transparent; color: rgb(var(--hf-ink-azure-138-151-173-rgb)); font-size: var(--hf-f-base); cursor: pointer; line-height: 1; }
.pl-actions { flex-direction: row; flex-wrap: wrap; gap: var(--hf-s-xs); }
.pl-error { font-size: var(--hf-f-xs); color: #e08a8a; margin: 4px 0; }
</style>
