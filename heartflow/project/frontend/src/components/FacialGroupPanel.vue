<template>
  <div class="fg-panel" data-test="fg-panel">
    <div class="fg-head">
      <span class="pd-block-label">相似照片分组</span>
      <label class="fg-toggle">
        <input type="checkbox" data-test="fg-toggle" :checked="data.enabled" @change="onToggle" />
        启用端侧分组
      </label>
    </div>
    <p class="fg-note">仅在本地按画面特征聚类，不识别身份、不联网；原照片不会被修改。</p>

    <template v-if="data.enabled">
      <div class="fg-controls">
        <label class="fg-hint">相似度
          <input type="range" min="0.5" max="0.99" step="0.01" data-test="fg-threshold"
            :value="data.threshold" @change="onThreshold" />
          <b>{{ data.threshold.toFixed(2) }}</b>
        </label>
        <button class="pd-btn pd-mini" data-test="fg-scan" :disabled="scanning" @click="onScan">
          {{ scanning ? `扫描中 ${done}/${total}` : '扫描本地照片' }}
        </button>
      </div>

      <p v-if="!data.groups.length" class="fg-empty" data-test="fg-empty">尚无分组。扫描后，画面相近的照片会归到一组。</p>

      <div v-for="g in data.groups" :key="g.id" class="fg-group" data-test="fg-group">
        <div class="fg-group-head">
          <label class="fg-hint">
            <input type="checkbox" :checked="selected.includes(g.id)" @change="onSelect(g.id)" />
            选中
          </label>
          <input class="pd-input pd-caption" data-test="fg-name" :value="g.name" placeholder="未命名（如：家人）"
            @change="onRename(g.id, ($event.target as HTMLInputElement).value)" />
          <span class="fg-count">{{ g.members.length }} 张</span>
          <button class="pd-btn pd-mini" data-test="fg-remove" @click="onRemoveGroup(g)">移除全部</button>
        </div>
        <div class="fg-thumbs">
          <span v-for="m in g.members" :key="m.key" class="fg-thumb" data-test="fg-member">
            <img :src="photoOf(m.key)?.thumb" :alt="m.key" />
            <button type="button" class="fg-thumb-x" :aria-label="`从分组移除 ${m.key}`" @click="onRemoveMember(m.key)"><UiIcon name="close" /></button>
          </span>
        </div>
      </div>

      <button class="pd-btn pd-mini" data-test="fg-merge" :disabled="selected.length < 2" @click="onMerge">合并选中组</button>
      <p v-if="report" class="fg-report" data-test="fg-report">{{ report }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import {
  loadPhotoFaces,
  setFacesEnabled,
  setFaceThreshold,
  renameFaceGroup,
  mergeFaceGroups,
  removeFaceMember,
  scanIntoFaces,
  sampleFaceVectorAsync,
  type PhotoFaceData,
  type PhotoFaceGroup,
  type FaceSample,
} from '../modules/anchor/photo-faces'

const props = defineProps<{
  photos: Array<{ date: string; index: number; thumb: string; image: string }>
}>()

const data = ref<PhotoFaceData>(loadPhotoFaces())
const selected = ref<string[]>([])
const scanning = ref(false)
const done = ref(0)
const total = ref(0)
const report = ref('')

const byKey = computed(() => new Map(props.photos.map(p => [`${p.date}#${p.index}`, p])))
function photoOf(key: string) { return byKey.value.get(key) }

function refresh(d: PhotoFaceData) { data.value = d }

function onToggle(e: Event) {
  refresh(setFacesEnabled((e.target as HTMLInputElement).checked))
}

function onThreshold(e: Event) {
  refresh(setFaceThreshold(Number((e.target as HTMLInputElement).value)))
}

function onRename(id: string, name: string) { refresh(renameFaceGroup(id, name)) }

function onSelect(id: string) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter(x => x !== id)
    : [...selected.value, id]
}

function onMerge() {
  refresh(mergeFaceGroups(selected.value))
  selected.value = []
  report.value = '已合并选中分组。'
}

function onRemoveMember(key: string) { refresh(removeFaceMember(key)) }

function onRemoveGroup(g: PhotoFaceGroup) {
  for (const m of g.members) refresh(removeFaceMember(m.key))
  report.value = `已移除「${g.name || '未命名组'}」的全部引用。`
}

async function onScan() {
  scanning.value = true
  done.value = 0
  total.value = props.photos.filter(p => !data.value.scannedKeys.includes(`${p.date}#${p.index}`)).length
  report.value = ''
  const samples: FaceSample[] = []
  for (const p of props.photos) {
    const key = `${p.date}#${p.index}`
    if (data.value.scannedKeys.includes(key)) continue
    const vector = await sampleFaceVectorAsync(p.thumb || p.image)
    if (vector) samples.push({ key, vector })
    done.value += 1
  }
  if (samples.length) refresh(scanIntoFaces(data.value, samples))
  report.value = `扫描完成：新增 ${samples.length} 张，当前 ${data.value.groups.length} 组。`
  scanning.value = false
}
</script>

<style scoped>
.fg-panel { margin-top: 12px; padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid var(--hf-border, rgba(255,255,255,0.12)); border-radius: var(--hf-r-md); }
.fg-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.fg-toggle, .fg-hint { font-size: 0.78rem; color: var(--hf-text-muted, #9a9a9a); display: inline-flex; align-items: center; gap: 6px; }
.fg-note { margin: 6px 0 0; font-size: 0.72rem; color: var(--hf-text-muted, #9a9a9a); line-height: 1.5; }
.fg-controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 10px; }
.fg-empty { font-size: 0.76rem; color: var(--hf-text-muted, #9a9a9a); margin: 12px 0; }
.fg-group { margin-top: 10px; padding: 8px; border: 1px solid var(--hf-border, rgba(255,255,255,0.1)); border-radius: 8px; }
.fg-group-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fg-count { font-size: 0.72rem; color: var(--hf-text-muted, #9a9a9a); }
.fg-thumbs { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.fg-thumb { position: relative; width: 52px; height: 52px; }
.fg-thumb img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
.fg-thumb-x { position: absolute; top: -4px; right: -4px; width: 18px; height: 18px; line-height: 16px; border-radius: 50%; border: 1px solid var(--hf-border, #444); background: var(--bg-surface, #1a1a1a); color: var(--text-primary, #eee); font-size: 12px; cursor: pointer; }
.fg-report { font-size: 0.72rem; color: var(--hf-text-muted, #9a9a9a); margin: 10px 0 0; }
</style>
