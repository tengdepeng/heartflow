<template>
  <div class="ds" data-test="scan-panel">
    <label class="ds-toggle">
      <input type="checkbox" data-test="scan-toggle" :checked="settings.enabled" @change="onToggle" />
      文档扫描（边缘检测 + 透视校正，默认关）
    </label>
    <p v-if="!settings.enabled" class="ds-hint" data-test="scan-hint">默认关闭。开启后仅对选中的日记照片在本地生成校正副本，原图与日记零改动。</p>
    <template v-else>
      <p class="ds-hint" data-test="scan-hint">灰度 → Sobel 边缘 → 最大四边形 → 透视拉正 → 增强 / 本地 OCR → 照片索引；全程本地 Canvas，不上传。</p>

      <div class="ds-section">
        <span class="ds-label">选择源图</span>
        <div class="ds-sources">
          <button v-for="s in sources" :key="s.key" class="ds-filter"
            :class="{ active: selectedKey === s.key }" :data-test="`scan-source-${s.flatIndex}`"
            @click="selectSource(s.key)">{{ s.date }} #{{ s.index + 1 }}</button>
          <span v-if="!sources.length" class="ds-hint">日记暂无照片</span>
        </div>
      </div>

      <div class="ds-section ds-actions">
        <button class="ds-btn" data-test="scan-detect" :disabled="!selectedSource || busy"
          @click="onDetect">{{ busy ? '处理中…' : '检测并校正' }}</button>
        <button class="ds-btn ds-btn-primary" data-test="scan-archive" :disabled="!selectedSource || busy"
          @click="onArchive">校正 + 增强 + 归档</button>
      </div>

      <p v-if="message" class="ds-msg" :class="{ warn: isWarn }" data-test="scan-message">{{ message }}</p>

      <div v-if="preview" class="ds-compare" data-test="scan-preview">
        <div class="ds-compare-col">
          <span class="ds-label">原图</span>
          <img class="ds-img" :src="selectedSource?.src ?? ''" alt="原图" />
        </div>
        <div class="ds-compare-col">
          <span class="ds-label">{{ preview.keptOriginal ? '原图（未校正）' : '透视校正图' }}</span>
          <img class="ds-img" :src="preview.dataUrl" alt="校正图" />
        </div>
      </div>

      <div v-if="copies.length" class="ds-section">
        <span class="ds-label">扫描副本（{{ copies.length }}）</span>
        <div v-for="c in copies" :key="c.id" class="ds-copy-row">
          <span class="ds-copy-meta">{{ c.sourceKey }} · {{ c.quad.length }} 角</span>
          <button class="ds-btn" :data-test="`scan-export-${c.id}`" @click="onExport(c.dataUrl, c.id)">导出</button>
          <button class="ds-btn" :data-test="`scan-ocr-${c.id}`" @click="onOcr(c.id)">OCR 入库</button>
          <button class="ds-btn ds-ghost" :data-test="`scan-discard-${c.id}`" @click="onDiscard(c.id)">放弃</button>
        </div>
        <button class="ds-btn ds-ghost" data-test="scan-clear" @click="onClear">清空副本</button>
      </div>
      <p v-else class="ds-hint" data-test="scan-empty">暂无扫描副本</p>
      <p class="ds-offline" data-test="scan-offline-note">纯本地处理 · 无清晰文档边缘时保留原图并提示 · OCR 沿用既有开关</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { downloadBlob } from '../modules/anchor/photo-diary-export'
import { buildEnhancePlan } from '../modules/anchor/photo-enhance'
import { enhanceDataUrl } from '../modules/anchor/photo-enhance-canvas'
import { scanDocumentDataUrl, type IScanDocumentResult } from '../modules/anchor/document-scan'
import {
  addDocumentScanCopy,
  clearDocumentScanCopies,
  deleteDocumentScanCopy,
  findDocumentScansBySourceKey,
  loadDocumentScan,
  ocrDocumentCopyIntoIndex,
  setDocumentScanEnabled,
  type IDocumentScanCopy,
} from '../modules/anchor/document-scan-store'

const props = defineProps<{ entries: PhotoEntry[] }>()

const settings = ref(loadDocumentScan())
const selectedKey = ref('')
const copies = ref<IDocumentScanCopy[]>([])
const preview = ref<IScanDocumentResult | null>(null)
const message = ref('')
const isWarn = ref(false)
const busy = ref(false)

interface ISourceItem {
  key: string
  date: string
  index: number
  flatIndex: number
  src: string
}

/** 与 D1-D4 / D5 同源的 sourceKey：date#index */
const sources = computed<ISourceItem[]>(() => {
  const out: ISourceItem[] = []
  let flat = 0
  for (const entry of props.entries ?? []) {
    entry.images.forEach((src, index) => {
      if (src) out.push({ key: `${entry.date}#${index}`, date: entry.date, index, flatIndex: flat, src })
      flat += 1
    })
  }
  return out
})
const selectedSource = computed(() => sources.value.find(s => s.key === selectedKey.value) ?? null)

function onToggle(e: Event): void {
  settings.value = setDocumentScanEnabled((e.target as HTMLInputElement).checked)
  if (!settings.value.enabled) {
    copies.value = []
    preview.value = null
    selectedKey.value = ''
    message.value = ''
  }
}

function selectSource(key: string): void {
  selectedKey.value = key
  preview.value = null
  message.value = ''
  copies.value = findDocumentScansBySourceKey(key)
}

function onDetect(): void {
  const src = selectedSource.value
  if (!src || busy.value) return
  busy.value = true
  message.value = ''
  scanDocumentDataUrl(src.src)
    .then((r) => {
      preview.value = r
      isWarn.value = !r.ok
      message.value = r.ok ? '已检测到文档四角并完成透视校正' : (r.reason ?? '未检测到文档边缘，已保留原图')
    })
    .finally(() => { busy.value = false })
}

function onArchive(): void {
  const src = selectedSource.value
  if (!src || busy.value) return
  busy.value = true
  message.value = ''
  const task = preview.value && preview.value.ok
    ? Promise.resolve(preview.value)
    : scanDocumentDataUrl(src.src)
  task
    .then(async (r) => {
      preview.value = r
      if (!r.ok || !r.quad) {
        isWarn.value = true
        message.value = r.reason ?? '未检测到文档边缘，已保留原图，未生成副本'
        return
      }
      const enhanced = await enhanceDataUrl(r.dataUrl, buildEnhancePlan('sharpen', 0.4))
      const copy = addDocumentScanCopy(src.key, r.quad, enhanced)
      if (!copy) {
        isWarn.value = true
        message.value = '副本数量已达上限（20），未归档'
        return
      }
      copies.value = findDocumentScansBySourceKey(src.key)
      const ocr = await ocrDocumentCopyIntoIndex(copy)
      isWarn.value = false
      message.value = ocr.ok
        ? '已归档校正副本，并写入本地照片检索索引'
        : '已归档校正副本（OCR 未写入：' + (ocr.error ?? '未开启') + '）'
    })
    .catch(() => {
      isWarn.value = true
      message.value = '处理失败，原图未改动'
    })
    .finally(() => { busy.value = false })
}

async function onOcr(id: string): Promise<void> {
  const copy = copies.value.find(c => c.id === id)
  if (!copy) return
  const r = await ocrDocumentCopyIntoIndex(copy)
  isWarn.value = !r.ok
  message.value = r.ok ? 'OCR 文本已写入照片检索索引' : (r.error ?? 'OCR 未开启或未识别到文字')
}

function onDiscard(id: string): void {
  deleteDocumentScanCopy(id)
  copies.value = selectedKey.value ? findDocumentScansBySourceKey(selectedKey.value) : []
}

function onClear(): void {
  clearDocumentScanCopies()
  copies.value = []
}

function onExport(dataUrl: string, id: string): void {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/.exec(dataUrl)
  if (!m) return
  try {
    const bin = atob(m[2])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    downloadBlob(new Blob([bytes], { type: m[1] }), `heartflow-scan-${id}.jpg`)
  } catch {
    // 非法 dataURL 静默跳过
  }
}
</script>

<style scoped>
.ds { margin-top: 14px; }
.ds-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.ds-toggle input { accent-color: var(--accent, #7dd3c0); }
.ds-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.ds-section { margin: 8px 0; }
.ds-label { display: block; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); margin-bottom: 4px; }
.ds-sources { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs, 4px); }
.ds-filter {
  padding: 3px 8px; border-radius: var(--hf-r-sm, 6px);
  border: 1px solid rgba(140, 160, 190, 0.25); background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb)); font-size: 0.74rem; cursor: pointer;
}
.ds-filter.active { background: rgba(120, 150, 200, 0.22); border-color: rgba(140, 170, 220, 0.5); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.ds-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.ds-btn {
  padding: 4px 10px; border-radius: var(--hf-r-sm, 6px);
  border: 1px solid rgba(140, 160, 190, 0.28); background: rgba(120, 150, 200, 0.12);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb)); font-size: 0.74rem; cursor: pointer;
}
.ds-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ds-btn-primary { background: rgba(120, 180, 160, 0.24); border-color: rgba(120, 180, 160, 0.5); }
.ds-ghost { background: transparent; }
.ds-msg { margin: 6px 0; font-size: 0.74rem; line-height: 1.5; color: #8aca70; }
.ds-msg.warn { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ds-compare { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; }
.ds-compare-col { display: flex; flex-direction: column; gap: 4px; }
.ds-img { width: 100%; max-height: 160px; object-fit: contain; background: var(--hf-overlay-black-10, rgba(0,0,0,0.1)); border-radius: var(--hf-r-sm, 6px); }
.ds-copy-row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; flex-wrap: wrap; }
.ds-copy-meta { flex: 1; font-size: 0.72rem; color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.ds-copy-row .ds-btn { font-size: 0.72rem; }
.ds-offline { margin-top: 10px; font-size: 0.72rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); border-top: 1px solid rgba(140, 160, 190, 0.18); padding-top: 8px; }
</style>
