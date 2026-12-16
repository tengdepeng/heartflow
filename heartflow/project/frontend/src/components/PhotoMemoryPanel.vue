<template>
  <div class="pm" data-test="mem-panel">
    <label class="pm-toggle">
      <input type="checkbox" data-test="mem-toggle" :checked="settings.enabled" @change="onToggle" />
      回忆频率与排除项（默认关）
    </label>

    <p v-if="!settings.enabled" class="pm-hint" data-test="mem-hint">
      默认关闭。开启前不改变任何回忆派生结果，也不写入本功能的配置。
    </p>

    <template v-else>
      <p class="pm-hint" data-test="mem-hint">
        只影响「那年今日 / 每日一瞬」的展示过滤；不修改日记、不碰原图。提醒仅在本页显示，不申请系统通知权限、无后台轮询。
      </p>

      <!-- 页面内提醒卡片：仅在 shouldRemind 时渲染，关闭即写 lastReminderKey -->
      <div v-if="showReminder" class="pm-reminder" data-test="mem-reminder">
        <span>今天有值得回看的回忆，去看看「那年今日 / 每日一瞬」吧。</span>
        <button class="pd-btn pd-ghost" data-test="mem-reminder-dismiss" @click="onDismiss">知道了</button>
      </div>

      <div class="pm-section">
        <span class="pm-label">触发频率</span>
        <div class="pm-freqs">
          <button v-for="f in freqDefs" :key="f.id" class="pm-filter"
            :class="{ active: settings.frequency === f.id }" :data-test="`mem-freq-${f.id}`"
            @click="onFrequency(f.id)">{{ f.label }}</button>
        </div>
        <p class="pm-hint">按自然周（周一为起点）过滤；off 时回忆区不渲染，也不提醒。</p>
      </div>

      <div class="pm-section">
        <span class="pm-label">不展示的标签 / 地点 / 事件 / 说明（文本包含匹配）</span>
        <div class="pm-add-row">
          <input type="text" class="pm-input" data-test="mem-exclude-input" placeholder="输入排除关键词"
            :value="excludeText" @input="excludeText = ($event.target as HTMLInputElement).value"
            @keyup.enter="onAddExclude" />
          <button class="pd-btn" data-test="mem-exclude-add" @click="onAddExclude">＋添加</button>
        </div>
        <p v-if="excludeError" class="pm-error" data-test="mem-exclude-error">{{ excludeError }}</p>
        <div class="pm-list" data-test="mem-exclude-list">
          <div v-if="!settings.excludes.length" class="pm-hint" data-test="mem-exclude-empty">暂无排除项</div>
          <div v-for="(word, i) in settings.excludes" :key="`${word}-${i}`" class="pm-item">
            <span>{{ word }}</span>
            <button class="pm-del" :data-test="`mem-exclude-del-${i}`"
              @click="onRemoveExclude(i)" aria-label="删除排除项">×</button>
          </div>
        </div>
        <button class="pd-btn pd-ghost" data-test="mem-exclude-clear"
          :disabled="!settings.excludes.length" @click="onClearExcludes">清空排除项</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { trackStorage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import {
  MEMORY_FREQUENCIES,
  type MemoryFrequency,
} from '../modules/anchor/photo-memory'
import {
  loadPhotoMemory,
  setMemoryEnabled,
  setMemoryFrequency,
  addMemoryExclude,
  removeMemoryExclude,
  clearMemoryExcludes,
  memoryShouldRemind,
  markMemoryReminded,
} from '../modules/anchor/photo-memory-store'

// 必须在 computed getter 内部建立 storageVersion 依赖边，否则 KV 写入后界面不刷新
const settings = computed(() => { trackStorage(); return loadPhotoMemory() })
const today = computed(() => getLocalDateKey())
const showReminder = computed(() => {
  trackStorage()
  return memoryShouldRemind(today.value)
})

const freqDefs: Array<{ id: MemoryFrequency; label: string }> = [
  { id: 'daily', label: '每天' },
  { id: 'weekly', label: '每周' },
  { id: 'off', label: '关闭回忆' },
]

const excludeText = ref('')
const excludeError = ref('')

function onToggle(e: Event): void {
  setMemoryEnabled((e.target as HTMLInputElement).checked)
}

function onFrequency(f: MemoryFrequency): void {
  if ((MEMORY_FREQUENCIES as readonly string[]).indexOf(f) < 0) return
  setMemoryFrequency(f)
}

function onAddExclude(): void {
  excludeError.value = ''
  const text = excludeText.value
  if (!text.trim()) {
    excludeError.value = '请输入排除关键词'
    return
  }
  const next = addMemoryExclude(text)
  if (next.excludes.length === settings.value.excludes.length) {
    excludeError.value = '该关键词已存在或已达上限'
    return
  }
  excludeText.value = ''
}

function onRemoveExclude(index: number): void {
  removeMemoryExclude(index)
}

function onClearExcludes(): void {
  clearMemoryExcludes()
}

/** 关闭提醒：只写当天日期键，不弹系统通知、不设定时器 */
function onDismiss(): void {
  markMemoryReminded(today.value)
}
</script>

<style scoped>
.pm { margin-bottom: var(--hf-s-md); }
.pm-toggle { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); cursor: pointer; }
.pm-hint { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); margin: 4px 0; }
.pm-section { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: 4px; }
.pm-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.pm-freqs { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.pm-filter {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pm-filter.active { background: rgba(120, 150, 200, 0.22); border-color: rgba(140, 170, 220, 0.5); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.pm-add-row { display: flex; gap: var(--hf-s-xs); align-items: center; }
.pm-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(8, 10, 14, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-xs);
}
.pm-error { font-size: var(--hf-f-xs); color: #e08a8a; margin: 0; }
.pm-list { display: flex; flex-direction: column; gap: 2px; max-height: 140px; overflow-y: auto; }
.pm-item { display: flex; align-items: center; justify-content: space-between; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.pm-del { border: none; background: transparent; color: rgb(var(--hf-ink-azure-138-151-173-rgb)); font-size: var(--hf-f-base); cursor: pointer; line-height: 1; }
.pm-reminder {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 170, 220, 0.5);
  background: rgba(120, 150, 200, 0.16);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-xs);
  margin: var(--hf-s-sm) 0;
}
</style>
