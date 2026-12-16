<template>
  <div class="pe" data-test="enh-panel">
    <label class="pe-toggle">
      <input type="checkbox" data-test="enh-toggle" :checked="settings.enabled" @change="onToggle" />
      端侧增强（锐化 / 去噪 / 去模糊）
    </label>
    <p v-if="!settings.enabled" class="pe-hint" data-test="pe-hint">默认关闭。关闭时不产生任何增强副本，日记与原图完全不变。</p>
    <template v-else>
      <p class="pe-hint" data-test="pe-hint">增强副本另存、不碰原图与编辑参数；放弃即删副本，原图始终在。</p>

      <!-- 源图选择：复用日记里的图 -->
      <div class="pe-section">
        <span class="pe-label">选择源图</span>
        <div class="pe-sources">
          <button v-for="s in sources" :key="s.key" class="pe-filter"
            :class="{ active: selectedKey === s.key }" :data-test="`enh-source-${s.flatIndex}`"
            @click="selectSource(s.key)">{{ s.date }} #{{ s.index + 1 }}</button>
          <span v-if="!sources.length" class="pe-hint">日记暂无照片</span>
        </div>
      </div>

      <!-- 算法切换 -->
      <div class="pe-section">
        <span class="pe-label">算法</span>
        <div class="pe-sources">
          <button v-for="a in algoDefs" :key="a.id" class="pe-filter"
            :class="{ active: algo === a.id }" :data-test="`enh-algo-${a.id}`"
            @click="algo = a.id">{{ a.label }}</button>
        </div>
      </div>

      <!-- 强度滑杆：0=原图（默认），1=最强 -->
      <div class="pe-section pe-strength-row">
        <span class="pe-label">强度</span>
        <input type="range" min="0" max="1" step="0.02" data-test="enh-strength"
          :value="strength" @change="onStrength(($event.target as HTMLInputElement).value)" />
        <b>{{ strength.toFixed(2) }}</b>
      </div>

      <div class="pe-section">
        <button class="hf-btn hf-btn--primary" data-test="enh-apply" :disabled="!selectedSource || strength <= 0"
          @click="onApply">生成增强副本</button>
      </div>

      <!-- 对比预览：原图 / 副本并排 -->
      <div v-if="currentCopy" class="pe-compare" data-test="enh-preview">
        <div class="pe-compare-col">
          <span class="pe-label">原图</span>
          <img class="pe-img" :src="selectedSource?.src ?? ''" alt="原图" />
        </div>
        <div class="pe-compare-col">
          <span class="pe-label">增强副本</span>
          <img class="pe-img" :src="currentCopy.dataUrl" alt="增强副本" />
        </div>
      </div>

      <!-- 副本列表：导出 / 放弃 / 清空 -->
      <div v-if="copies.length" class="pe-section">
        <span class="pe-label">已生成副本（{{ copies.length }}）</span>
        <div v-for="c in copies" :key="c.id" class="pe-copy-row">
          <span class="pe-copy-meta">{{ algoLabel(c.algo) }} · {{ c.strength.toFixed(2) }}</span>
          <button class="hf-btn" :data-test="`enh-export-${c.id}`" @click="onExport(c.dataUrl, c.id)">导出</button>
          <button class="hf-btn pd-ghost" :data-test="`enh-discard-${c.id}`" @click="onDiscard(c.id)">放弃</button>
        </div>
        <button class="hf-btn pd-ghost" data-test="enh-clear" @click="onClear">清空</button>
      </div>
      <p v-else class="pe-hint" data-test="enh-empty">暂无增强副本</p>

      <p class="pe-offline" data-test="enh-offline-note">{{ aiModelNote }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { downloadBlob } from '../modules/anchor/photo-diary-export'
import {
  buildEnhancePlan,
  normalizeEnhanceStrength,
  type EnhanceAlgo,
} from '../modules/anchor/photo-enhance'
import { enhanceDataUrl } from '../modules/anchor/photo-enhance-canvas'
import { stateMessage } from '../modules/anchor/ai-enhance-manifest'
import {
  loadPhotoEnhance,
  setPhotoEnhanceEnabled,
  addEnhanceCopy,
  deleteEnhanceCopy,
  clearEnhanceCopies,
  findCopiesBySourceKey,
  type EnhanceCopy,
} from '../modules/anchor/photo-enhance-store'

const props = defineProps<{ entries: PhotoEntry[] }>()

const settings = ref(loadPhotoEnhance())
const algo = ref<EnhanceAlgo>('sharpen')
const strength = ref(0)
const selectedKey = ref('')
const copies = ref<EnhanceCopy[]>([])
const busy = ref(false)
// P0 契约：生成类能力默认未安装（模型包由用户自备放 public/models/，应用不联网下载）。
// 状态机与校验在 ai-enhance-manifest.ts（纯函数、可单测）；推理层 P1+ 接入后再切换就绪态。
const aiModelNote = stateMessage('not-installed')

const algoDefs: Array<{ id: EnhanceAlgo; label: string }> = [
  { id: 'sharpen', label: '锐化' },
  { id: 'denoise', label: '去噪' },
  { id: 'deblur', label: '去模糊' },
]

interface SourceItem {
  key: string
  date: string
  index: number
  flatIndex: number
  src: string
}

/** 从 diary.entries 展平出可选源图（date#index 即 sourceKey，与 D1-D4 一致） */
const sources = computed<SourceItem[]>(() => {
  const out: SourceItem[] = []
  let flat = 0
  for (const entry of props.entries ?? []) {
    entry.images.forEach((src, index) => {
      if (!src) { flat += 1; return }
      out.push({ key: `${entry.date}#${index}`, date: entry.date, index, flatIndex: flat, src })
      flat += 1
    })
  }
  return out
})

const selectedSource = computed(() => sources.value.find(s => s.key === selectedKey.value) ?? null)

/** 当前源图下的第一份副本（用于对比预览） */
const currentCopy = computed(() => copies.value.find(c => c.sourceKey === selectedKey.value) ?? null)

function algoLabel(a: EnhanceAlgo): string {
  return algoDefs.find(x => x.id === a)?.label ?? a
}

function onToggle(e: Event): void {
  settings.value = setPhotoEnhanceEnabled((e.target as HTMLInputElement).checked)
  if (!settings.value.enabled) {
    copies.value = []
    selectedKey.value = ''
  }
}

function selectSource(key: string): void {
  selectedKey.value = key
  refreshCopies()
}

function refreshCopies(): void {
  copies.value = selectedKey.value ? findCopiesBySourceKey(selectedKey.value) : []
}

function onStrength(raw: string): void {
  strength.value = normalizeEnhanceStrength(Number(raw))
}

async function onApply(): Promise<void> {
  const src = selectedSource.value
  if (!src || strength.value <= 0 || busy.value) return
  busy.value = true
  try {
    const plan = buildEnhancePlan(algo.value, strength.value)
    const out = await enhanceDataUrl(src.src, plan)
    if (out !== src.src) {
      addEnhanceCopy(src.key, algo.value, strength.value, out)
      refreshCopies()
    }
  } finally {
    busy.value = false
  }
}

function onDiscard(id: string): void {
  deleteEnhanceCopy(id)
  refreshCopies()
}

function onClear(): void {
  clearEnhanceCopies()
  refreshCopies()
}

/** dataURL → Blob → 现有 downloadBlob 下载通道（纯本地，不触网） */
function onExport(dataUrl: string, id: string): void {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/.exec(dataUrl)
  if (!m) return
  try {
    const bin = atob(m[2])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    downloadBlob(new Blob([bytes], { type: m[1] }), `heartflow-enhance-${id}.jpg`)
  } catch {
    // 非法 dataURL 静默跳过，不抛
  }
}
</script>

<style scoped>
.pe { margin-top: 14px; }
.pe-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.pe-toggle input { accent-color: var(--accent, #7dd3c0); }
.pe-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.pe-section { margin: 8px 0; }
.pe-label { display: block; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); margin-bottom: 4px; }
.pe-sources { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs, 4px); }
.pe-filter {
  padding: 3px 8px; border-radius: var(--hf-r-sm, 6px);
  border: 1px solid rgba(140, 160, 190, 0.25); background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb)); font-size: 0.74rem; cursor: pointer;
}
.pe-filter.active { background: rgba(120, 150, 200, 0.22); border-color: rgba(140, 170, 220, 0.5); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.pe-strength-row { display: grid; grid-template-columns: 48px 1fr 40px; align-items: center; gap: 8px; }
.pe-strength-row .pe-label { margin: 0; }
.pe-strength-row b { text-align: right; font-weight: normal; font-size: 0.74rem; }
.pe-compare { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; }
.pe-compare-col { display: flex; flex-direction: column; gap: 4px; }
.pe-img { width: 100%; max-height: 160px; object-fit: contain; background: var(--hf-overlay-black-10, rgba(0,0,0,0.1)); border-radius: var(--hf-r-sm, 6px); }
.pe-copy-row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.pe-copy-meta { flex: 1; font-size: 0.72rem; color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.pe-copy-row .pd-btn { font-size: 0.72rem; padding: 3px 8px; cursor: pointer; }
.pe-offline { margin-top: 10px; font-size: 0.72rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); border-top: 1px solid rgba(140, 160, 190, 0.18); padding-top: 8px; }
</style>
