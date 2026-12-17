<template>
  <div class="bp" data-test="bestpick-panel">
    <label class="bp-toggle">
      <input type="checkbox" data-test="bp-toggle" :checked="settings.enabled" @change="onToggle" />
      相似图聚类与最佳一张
    </label>
    <p v-if="!settings.enabled" class="bp-hint">
      默认关闭。开启后本地采样 9×9 灰度指纹，按感知差异聚类并挑出最佳一张；删除走既有回收站，可撤销，不联网。
    </p>

    <div v-else class="bp-body">
      <div class="bp-actions">
        <button type="button" class="pd-btn pd-mini" data-test="bp-scan" :disabled="scanning" @click="onScan">
          {{ scanning ? '扫描中…' : '扫描相似图' }}
        </button>
        <button type="button" class="pd-btn pd-mini" data-test="bp-apply" :disabled="!groups.length" @click="applyGroups(groups)">
          一键处理全部
        </button>
        <button type="button" class="pd-btn pd-mini pd-ghost" data-test="bp-undo" :disabled="!canUndo" @click="onUndo">
          撤销上次
        </button>
        <span class="bp-report">{{ report }}</span>
      </div>

      <div v-if="groups.length" class="bp-groups">
        <div v-for="group in groups" :key="group.key" class="bp-group" data-test="bp-group">
          <div class="bp-group-head">
            <strong>相似组 · {{ group.count }} 张</strong>
            <span class="bp-meta">最佳 {{ group.keep.score }} 分</span>
          </div>
          <div class="bp-thumbs">
            <div
              v-for="sample in group.members"
              :key="sample.key"
              class="bp-thumb"
              :class="{ 'is-keep': sample.key === group.keep.key }"
            >
              <button
                type="button"
                class="bp-open"
                :data-test="`bp-open-${sample.date}-${sample.index}`"
                :aria-label="`查看 ${sample.date} 第 ${sample.index + 1} 张`"
                @click="emit('open', { date: sample.date, index: sample.index })"
              >
                <img :src="thumbOf(sample)" alt="" />
              </button>
              <span class="bp-score">{{ sample.score }} 分</span>
              <span v-if="sample.key === group.keep.key" class="bp-keep-mark" data-test="bp-keep-mark">最佳</span>
            </div>
          </div>
          <button type="button" class="pd-btn pd-mini" data-test="bp-keep" @click="applyGroups([group])">
            保留最佳（清理 {{ group.dups.length }} 张）
          </button>
        </div>
      </div>
      <p v-else class="bp-hint" data-test="bp-empty">
        还没有相似图分组。点击「扫描相似图」开始本地分析；扫描前不会删除任何照片。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import { sampleDataUrl } from '../modules/anchor/photo-bestpick-canvas'
import {
  groupSimilar,
  loadBestPickUndo,
  loadPhotoBestPick,
  popBestPickUndo,
  pushBestPickUndo,
  qualityScoreOf,
  setPhotoBestPickEnabled,
  type BestPickGroup,
  type PhotoBestPickData,
  type ScoredImageSample,
} from '../modules/anchor/photo-bestpick'

const props = defineProps<{
  entries: PhotoEntry[]
}>()

const emit = defineEmits<{
  (e: 'open', payload: { date: string; index: number }): void
}>()

const SAMPLE_SIZE = 9
const BATCH_SIZE = 20
const SAMPLE_TIMEOUT_MS = 3000

const diary = usePhotoDiary()
const settings = ref<PhotoBestPickData>(loadPhotoBestPick())
const groups = ref<BestPickGroup[]>([])
const scanning = ref(false)
const report = ref('')
const undoIds = ref<string[]>(loadBestPickUndo().trashIds)
const canUndo = computed(() => undoIds.value.length > 0)

function onToggle(e: Event): void {
  settings.value = setPhotoBestPickEnabled((e.target as HTMLInputElement).checked)
}

/** 限时采样：解码卡住时返回 null，不阻断整批扫描 */
function sampleWithTimeout(image: string): Promise<number[] | null> {
  return new Promise<number[] | null>((resolve) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      resolve(null)
    }, SAMPLE_TIMEOUT_MS)
    sampleDataUrl(image).then(
      (gray) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(gray)
      },
      () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(null)
      },
    )
  })
}

function entryOf(sample: ScoredImageSample): PhotoEntry | undefined {
  return props.entries.find(e => e.date === sample.date)
}

function thumbOf(sample: ScoredImageSample): string {
  const e = entryOf(sample)
  return e?.thumbs?.[sample.index] || e?.images?.[sample.index] || ''
}

async function onScan(): Promise<void> {
  if (scanning.value) return
  scanning.value = true
  report.value = ''
  const jobs: Array<{ date: string; index: number; image: string }> = []
  for (const entry of props.entries) {
    for (let i = 0; i < entry.images.length; i++) {
      if (entry.images[i]) jobs.push({ date: entry.date, index: i, image: entry.images[i] })
    }
  }

  const scored: ScoredImageSample[] = []
  for (let start = 0; start < jobs.length; start += BATCH_SIZE) {
    const batch = jobs.slice(start, start + BATCH_SIZE)
    const results = await Promise.all(batch.map(async (job) => {
      const gray = await sampleWithTimeout(job.image)
      if (!gray || gray.length !== SAMPLE_SIZE * SAMPLE_SIZE) return null
      return {
        key: `${job.date}#${job.index}`,
        date: job.date,
        index: job.index,
        gray,
        score: qualityScoreOf(gray).score,
      }
    }))
    for (const result of results) if (result) scored.push(result)
  }

  groups.value = groupSimilar(scored, 4)
  report.value = `采样 ${scored.length} 张，找到 ${groups.value.length} 组相似图。`
  scanning.value = false
}

/** 删除非 keep 项：同日必须按 index 降序，否则前面的删掉后后面的下标错位 */
function applyGroups(list: BestPickGroup[]): void {
  if (!list.length) return
  const before = new Set(diary.trash.value.map(t => t.id))
  const keepKeys = new Set(list.map(g => `${g.keep.date}#${g.keep.index}`))
  const byDate = new Map<string, Set<number>>()
  for (const group of list) {
    for (const sample of group.dups) {
      const coord = `${sample.date}#${sample.index}`
      if (keepKeys.has(coord)) continue
      let indices = byDate.get(sample.date)
      if (!indices) {
        indices = new Set<number>()
        byDate.set(sample.date, indices)
      }
      indices.add(sample.index)
    }
  }
  for (const [date, indices] of byDate) {
    for (const index of [...indices].sort((a, b) => b - a)) diary.trashImage(date, index)
  }

  const newIds = diary.trash.value.filter(t => !before.has(t.id)).map(t => t.id)
  if (newIds.length) {
    pushBestPickUndo(newIds)
    undoIds.value = newIds
  }
  const applied = new Set(list.map(g => g.key))
  groups.value = groups.value.filter(g => !applied.has(g.key))
  report.value = `已清理 ${newIds.length} 张，保留每组最佳一张${newIds.length ? '；可撤销' : ''}。`
}

/** 逆序还原最近一批；因单日上限未能还原的 id 留回撤销栈供重试 */
function onUndo(): void {
  const ids = popBestPickUndo()
  if (!ids.length) {
    undoIds.value = []
    report.value = '没有可撤销的操作。'
    return
  }
  const failed: string[] = []
  for (const id of ids) {
    if (!diary.restoreTrashItem(id)) failed.push(id)
  }
  const retry = [...failed].reverse()
  undoIds.value = retry
  if (retry.length) pushBestPickUndo(retry)
  report.value = `已撤销 ${ids.length - failed.length} 张${retry.length ? `；${retry.length} 张仍在回收站（可再试）` : ''}。`
}
</script>

<style scoped>
.bp { margin-top: 14px; }
.bp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.bp-toggle input { accent-color: var(--accent, #7dd3c0); }
.bp-hint { margin: 6px 0 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.bp-body { margin-top: 10px; }
.bp-actions { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.bp-report { font-size: 0.72rem; color: var(--accent-text, var(--accent, #7dd3c0)); }
.bp-groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; margin-top: 14px; }
.bp-group {
  padding: 10px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 10px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.05));
}
.bp-group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.bp-group-head strong { font-size: 0.82rem; }
.bp-meta { font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); }
.bp-thumbs { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
.bp-thumb {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 8px;
}
.bp-thumb.is-keep { border-color: var(--accent, #7dd3c0); }
.bp-open {
  width: 56px; height: 56px; padding: 0;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px; overflow: hidden; cursor: pointer; background: transparent;
}
.bp-open img { width: 100%; height: 100%; object-fit: cover; display: block; }
.bp-score { font-size: var(--hf-f-micro); color: var(--text-secondary, #8b8d9a); }
.bp-keep-mark { font-size: var(--hf-f-micro); color: var(--accent-text, var(--accent, #7dd3c0)); }
</style>
