<template>
  <div class="pa" data-test="attr-panel">
    <label class="pa-toggle">
      <input type="checkbox" data-test="at-toggle" :checked="settings.enabled" @change="onToggle" />
      属性检索（颜色 / 主体 / 场景）
    </label>
    <p v-if="!settings.enabled" class="pa-hint">
      默认关闭。属性只存本机检索索引；自动分类仅给「倾向」供确认，端侧计算、不联网。
    </p>

    <div v-else class="pa-body">
      <div class="pa-form">
        <label>
          日期
          <select v-model="selectedDate" data-test="at-date">
            <option value="">选择有照片的日期</option>
            <option v-for="d in dates" :key="d" :value="d">{{ d }}</option>
          </select>
        </label>
        <label>
          图序（从 0 开始）
          <input v-model.number="selectedIndex" type="number" min="0" step="1" data-test="at-index" />
        </label>
        <button type="button" class="pd-btn pd-mini" data-test="at-save" @click="onSave">保存属性</button>
      </div>

      <div class="pa-chips">
        <div v-for="g in attrGroups" :key="g.key" class="pa-group">
          <span class="pa-group-label">{{ attrLabels[g.key] }}</span>
          <label v-for="value in g.values" :key="value" class="pa-chip">
            <input
              type="checkbox"
              :data-test="`at-chip-${value}`"
              :checked="selectedAttrs.includes(value)"
              @change="toggleAttr(value)"
            />
            {{ value }}
          </label>
        </div>
      </div>

      <label class="pa-auto">
        <input type="checkbox" data-test="at-auto" :checked="settings.autoClassify" @change="onAuto" />
        自动分类（端侧启发式，仅给倾向）
      </label>
      <div v-if="settings.autoClassify" class="pa-suggest" data-test="at-suggest">
        <span>候选：{{ suggestions.length ? suggestions.join('、') : '暂无（点击图片重新分析）' }}</span>
        <button
          type="button"
          class="pd-btn pd-mini"
          data-test="at-apply-suggest"
          :disabled="!suggestions.length"
          @click="onApplySuggest"
        >采纳候选（仍需保存）</button>
      </div>

      <div class="pa-assigned" data-test="at-assigned">
        <strong>已指派属性</strong>
        <p v-if="!assigned.length" class="pa-hint" data-test="at-empty">还没有照片带属性。</p>
        <div v-for="item in assigned" :key="item.key" class="pa-assigned-row">
          <span>{{ item.key }}</span>
          <span>{{ item.attrs.join('、') }}</span>
        </div>
      </div>

      <p v-if="error" class="pa-hint pa-error" data-test="at-error">{{ error }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { sampleRgb } from '../modules/anchor/photo-attrs-canvas'
import {
  ATTR_GROUPS,
  ATTR_GROUP_LABELS,
  classifyFromRgb,
  loadPhotoAttrs,
  normalizeAttrs,
  setPhotoAttrsEnabled,
  setPhotoAutoClassify,
  syncAttrsToIndex,
  type AttrGroup,
  type PhotoAttrsData,
} from '../modules/anchor/photo-attributes'
import { loadPhotoSearch } from '../modules/anchor/photo-search-index'

const props = defineProps<{
  entries: PhotoEntry[]
}>()

const settings = ref<PhotoAttrsData>(loadPhotoAttrs())
const dates = computed(() => props.entries.map(e => e.date).sort((a, b) => b.localeCompare(a)))
const selectedDate = ref(dates.value[0] ?? '')
const selectedIndex = ref(0)
const selectedAttrs = ref<string[]>([])
const suggestions = ref<string[]>([])
const assigned = ref<Array<{ key: string; attrs: string[] }>>([])
const error = ref('')
const attrGroups = (Object.keys(ATTR_GROUPS) as AttrGroup[]).map(key => ({
  key,
  values: ATTR_GROUPS[key],
}))
const attrLabels = ATTR_GROUP_LABELS

function refreshAssigned(): void {
  assigned.value = loadPhotoSearch()
    .docs.filter(d => d.attrs.length > 0)
    .map(d => ({ key: d.key, attrs: [...d.attrs] }))
}

function loadCurrentAttrs(): void {
  const doc = loadPhotoSearch().docs.find(d => d.key === `${selectedDate.value}#${selectedIndex.value}`)
  selectedAttrs.value = doc ? [...doc.attrs] : []
  suggestions.value = []
}

watch([selectedDate, selectedIndex], loadCurrentAttrs)
loadCurrentAttrs()
refreshAssigned()

function onToggle(e: Event): void {
  settings.value = setPhotoAttrsEnabled((e.target as HTMLInputElement).checked)
}

function toggleAttr(value: string): void {
  selectedAttrs.value = selectedAttrs.value.includes(value)
    ? selectedAttrs.value.filter(a => a !== value)
    : [...selectedAttrs.value, value]
}

function currentEntry(): PhotoEntry | undefined {
  return props.entries.find(e => e.date === selectedDate.value)
}

function onSave(): void {
  error.value = ''
  const entry = currentEntry()
  if (!entry || selectedIndex.value < 0 || selectedIndex.value >= entry.images.length) {
    error.value = '请先选择存在的日期与图序。'
    return
  }
  syncAttrsToIndex({ date: entry.date, images: entry.images }, selectedAttrs.value)
  refreshAssigned()
}

async function onAuto(e: Event): Promise<void> {
  const checked = (e.target as HTMLInputElement).checked
  settings.value = setPhotoAutoClassify(checked)
  error.value = ''
  if (!checked) {
    suggestions.value = []
    return
  }
  const entry = currentEntry()
  const image = entry?.images[selectedIndex.value]
  if (!image) {
    error.value = '请先选择存在的日期与图序，再进行自动分类。'
    return
  }
  const pixels = await sampleRgb(image, 8)
  suggestions.value = classifyFromRgb(pixels)
  if (!suggestions.value.length) error.value = '未能从这张图提取可靠倾向，可手工勾选属性。'
}

function onApplySuggest(): void {
  selectedAttrs.value = normalizeAttrs([...selectedAttrs.value, ...suggestions.value])
}
</script>

<style scoped>
.pa { margin-top: 14px; }
.pa-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.pa-toggle input { accent-color: var(--accent, #7dd3c0); }
.pa-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.pa-error { color: var(--danger, #ff8f8f); }
.pa-body { margin-top: 10px; }
.pa-form { display: inline-flex; align-items: end; gap: 8px; flex-wrap: wrap; }
.pa-form label { display: inline-flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); }
.pa-form select, .pa-form input {
  min-width: 120px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, inherit);
  font-size: 0.76rem;
}
.pa-chips { display: grid; gap: 6px; margin-top: 10px; }
.pa-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pa-group-label { font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); min-width: 30px; }
.pa-chip { display: inline-flex; align-items: center; gap: 3px; font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); }
.pa-chip input { accent-color: var(--accent, #7dd3c0); }
.pa-auto { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; font-size: 0.76rem; cursor: pointer; }
.pa-auto input { accent-color: var(--accent, #7dd3c0); }
.pa-suggest { display: inline-flex; align-items: center; gap: 8px; margin-left: 12px; font-size: 0.72rem; }
.pa-assigned { margin-top: 12px; }
.pa-assigned strong { font-size: 0.78rem; }
.pa-assigned-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
  font-size: 0.7rem;
  color: var(--text-secondary, #8b8d9a);
}
</style>
