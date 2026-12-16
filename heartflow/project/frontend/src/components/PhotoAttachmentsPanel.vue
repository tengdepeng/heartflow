<template>
  <div class="at" data-test="attach-panel">
    <label class="at-toggle">
      <input type="checkbox" data-test="at-toggle" :checked="settings.enabled" @change="onToggle" />
      视频 / GIF / PDF / 手绘附件
    </label>
    <p v-if="!settings.enabled" class="at-hint">
      默认关闭。开启后附件本体存本地 IndexedDB，日记只保留轻量引用；零联网，删除日记不立即销毁附件。
    </p>

    <div v-else class="at-body">
      <div class="at-form">
        <label class="at-file-label">
          添加附件
          <input
            type="file"
            multiple
            data-test="at-file"
            accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,video/ogg,image/gif,application/pdf,image/svg+xml,image/png,image/jpeg,image/webp"
            @change="onFiles"
          />
        </label>
        <label class="at-budget-label">
          附件预算 {{ settings.budgetMB }} MB
          <input
            type="range"
            min="1"
            max="2048"
            step="1"
            data-test="at-budget"
            :value="settings.budgetMB"
            @change="onBudget"
          />
        </label>
      </div>

      <div class="at-usage" data-test="at-usage" :class="`is-${usageLevel}`">
        <span>已用 {{ usageText }} / {{ settings.budgetMB }} MB</span>
        <span class="at-level">{{ usageLevel }}</span>
      </div>
      <p v-if="error" class="at-hint at-error-text" data-test="at-error">{{ error }}</p>

      <div v-if="items.length" class="at-items">
        <div v-for="item in items" :key="item.id" class="at-item" data-test="at-item">
          <span class="at-kind">{{ kindLabel(item.kind) }}</span>
          <span class="at-name">{{ item.name }}</span>
          <span class="at-size">{{ formatBytes(item.size) }}</span>
          <button
            type="button"
            class="pd-btn pd-mini"
            :data-test="`at-preview-${item.id}`"
            @click="previewId = previewId === item.id ? '' : item.id"
          >预览</button>
          <button
            type="button"
            class="pd-btn pd-mini pd-danger"
            :data-test="`at-remove-${item.id}`"
            @click="onRemove(item.id)"
          >删除</button>
        </div>
      </div>
      <p v-else class="at-hint" data-test="at-empty">这一天还没有附件。</p>

      <div v-if="previewItem" class="at-preview">
        <strong class="at-preview-title">{{ previewItem.name }}</strong>
        <p v-if="!previewSrc" class="at-hint">附件缺失（IndexedDB 引用已失效）</p>
        <video v-else-if="previewItem.kind === 'video'" controls class="at-video" :src="previewSrc" />
        <a v-else-if="previewItem.kind === 'pdf'" :href="previewSrc" target="_blank" rel="noopener">打开 PDF</a>
        <img v-else class="at-image" :src="previewSrc" :alt="previewItem.name" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import {
  budgetLevel,
  estimateAttachmentUsage,
  loadPhotoAttachments,
  normalizeAttachmentRefs,
  setPhotoAttachmentBudget,
  setPhotoAttachmentsEnabled,
  type PhotoAttachmentKind,
  type PhotoAttachmentsData,
} from '../modules/anchor/photo-attachments'
import { listMediaBlobs, resolveMediaSrc, formatBytes as formatSize } from '../modules/settings/media-blob-store'

const props = defineProps<{
  entries: PhotoEntry[]
  date: string
}>()

const diary = usePhotoDiary()
const settings = ref<PhotoAttachmentsData>(loadPhotoAttachments())
const srcById = ref<Record<string, string | null>>({})
const usageBytes = ref(0)
const previewId = ref('')
const error = ref('')

const items = computed(() =>
  normalizeAttachmentRefs(props.entries.find(e => e.date === props.date)?.attachments),
)
const previewItem = computed(() => items.value.find(i => i.id === previewId.value) ?? null)
const previewSrc = computed(() => (previewId.value ? srcById.value[previewId.value] ?? null : null))
const usageLevel = computed(() => budgetLevel(usageBytes.value / (1024 * 1024), settings.value.budgetMB))
const usageText = computed(() => formatSize(usageBytes.value))

function formatBytes(n: number): string {
  return formatSize(n)
}

function kindLabel(kind: PhotoAttachmentKind): string {
  if (kind === 'video') return '视频'
  if (kind === 'gif') return 'GIF'
  if (kind === 'pdf') return 'PDF'
  return '手绘'
}

function onToggle(e: Event): void {
  settings.value = setPhotoAttachmentsEnabled((e.target as HTMLInputElement).checked)
}

function onBudget(e: Event): void {
  settings.value = setPhotoAttachmentBudget(Number((e.target as HTMLInputElement).value))
}

async function refresh(): Promise<void> {
  const sources: Record<string, string | null> = {}
  await Promise.all(items.value.map(async (item) => {
    try {
      sources[item.id] = await resolveMediaSrc(item.id)
    } catch {
      sources[item.id] = null
    }
  }))
  srcById.value = sources

  try {
    const list = await listMediaBlobs()
    const allRefs = props.entries.flatMap(e => normalizeAttachmentRefs(e.attachments))
    usageBytes.value = estimateAttachmentUsage(allRefs, list)
  } catch {
    usageBytes.value = 0
  }
}

watch([() => props.date, () => props.entries], () => { void refresh() }, { immediate: true })

async function onFiles(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  error.value = ''
  const result = await diary.addAttachments(props.date, files)
  if (result.failed.length) {
    error.value = result.failed.map(f => `${f.name}：${f.reason}`).join('；')
  }
  await refresh()
}

async function onRemove(id: string): Promise<void> {
  error.value = ''
  if (!await diary.removeAttachment(props.date, id)) error.value = '删除失败，附件引用不存在。'
  if (previewId.value === id) previewId.value = ''
  await refresh()
}
</script>

<style scoped>
.at { margin-top: 14px; }
.at-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.at-toggle input { accent-color: var(--accent, #7dd3c0); }
.at-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.at-error-text { color: var(--danger, #ff8f8f); }
.at-body { margin-top: 10px; }
.at-form { display: inline-flex; align-items: end; gap: 12px; flex-wrap: wrap; }
.at-file-label, .at-budget-label {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.72rem;
  color: var(--text-secondary, #8b8d9a);
}
.at-file-label input { max-width: 260px; font-size: 0.7rem; }
.at-budget-label input { width: 180px; accent-color: var(--accent, #7dd3c0); }
.at-usage {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding: 4px 8px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 8px;
  font-size: 0.72rem;
}
.at-usage.is-warning, .at-usage.is-critical { color: var(--danger, #ff8f8f); }
.at-level { color: var(--accent-text, var(--accent, #7dd3c0)); }
.at-items { display: grid; gap: 6px; margin-top: 10px; }
.at-item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 8px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 8px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.05));
}
.at-kind { font-size: 0.7rem; color: var(--accent-text, var(--accent, #7dd3c0)); }
.at-name { flex: 1; min-width: 120px; font-size: 0.76rem; }
.at-size { font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); }
.at-preview { margin-top: 10px; }
.at-preview-title { font-size: 0.78rem; }
.at-video, .at-image { display: block; max-width: 100%; max-height: 360px; margin-top: 8px; border-radius: 8px; }
</style>
