<!--
  动机图谱 · 视图呈现设置面板（宪法第 2 条 · 超级自定义）
  纯 UI：接收 prefs、发出 update；不碰 storage、不改 query 语义。
  四视图顺序/显隐/默认视图/密度/强调色可自定；内容仍只读（守 neutral）。
-->
<template>
  <section class="mvp" aria-label="视图设置">
    <button
      type="button"
      class="mvp-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >{{ expanded ? '收起视图设置' : '视图设置' }}</button>

    <div v-if="expanded" class="mvp-body">
      <p class="mvp-hint">调整视图顺序、显隐与呈现方式；内容保持只读。设置仅保存在本机。</p>

      <!-- 顺序 + 显隐 -->
      <div class="mvp-group">
        <p class="mvp-group-title">视图顺序与显隐</p>
        <div v-for="(id, idx) in prefs.order" :key="id" class="mvp-row">
          <span class="mvp-order-no">{{ idx + 1 }}</span>
          <span class="mvp-view-name">{{ VIEW_LABEL[id] }}</span>
          <span v-if="id === prefs.defaultView" class="mvp-badge">默认</span>
          <div class="mvp-row-actions">
            <button
              type="button"
              class="mvp-mini"
              :disabled="idx === 0"
              :aria-label="`上移${VIEW_LABEL[id]}`"
              @click="move(id, -1)"
            >↑</button>
            <button
              type="button"
              class="mvp-mini"
              :disabled="idx === prefs.order.length - 1"
              :aria-label="`下移${VIEW_LABEL[id]}`"
              @click="move(id, 1)"
            >↓</button>
            <button
              type="button"
              class="mvp-eye"
              :class="{ 'mvp-eye--off': prefs.hidden.includes(id) }"
              :disabled="id === prefs.defaultView"
              :aria-pressed="!prefs.hidden.includes(id)"
              :title="id === prefs.defaultView ? '默认视图不可隐藏' : (prefs.hidden.includes(id) ? '显示' : '隐藏')"
              @click="toggleHidden(id)"
            >{{ prefs.hidden.includes(id) ? '隐藏' : '显示' }}</button>
          </div>
        </div>
      </div>

      <!-- 默认视图 -->
      <label class="mvp-group mvp-field">
        <span class="mvp-group-title">默认视图</span>
        <select class="mvp-select" :value="prefs.defaultView" @change="onDefaultChange">
          <option v-for="id in visibleViews" :key="id" :value="id">{{ VIEW_LABEL[id] }}</option>
        </select>
      </label>

      <!-- 密度 -->
      <div class="mvp-group">
        <p class="mvp-group-title">卡片密度</p>
        <div class="mvp-seg" role="group" aria-label="卡片密度">
          <button
            v-for="d in DENSITIES"
            :key="d.value"
            type="button"
            class="mvp-seg-btn"
            :class="{ 'mvp-seg-btn--on': prefs.density === d.value }"
            :aria-pressed="prefs.density === d.value"
            @click="emitUpdate({ density: d.value })"
          >{{ d.label }}</button>
        </div>
      </div>

      <!-- 强调色 -->
      <div class="mvp-group">
        <p class="mvp-group-title">强调色</p>
        <div class="mvp-seg" role="group" aria-label="强调色">
          <button
            v-for="a in ACCENTS"
            :key="a.value"
            type="button"
            class="mvp-seg-btn mvp-swatch"
            :class="{ 'mvp-seg-btn--on': prefs.accent === a.value }"
            :style="{ '--swatch': a.rgb }"
            :aria-pressed="prefs.accent === a.value"
            :aria-label="a.label"
            :title="a.label"
            @click="emitUpdate({ accent: a.value })"
          ><span class="mvp-swatch-dot" /></button>
        </div>
      </div>

      <button type="button" class="mvp-reset" @click="emitUpdate(null)">恢复默认</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  visibleMotivationViews,
  type MotivationViewId,
  type MotivationViewPrefsState,
  type ViewAccent,
  type ViewDensity,
} from '../modules/motivation/view-prefs'

const props = defineProps<{ prefs: MotivationViewPrefsState }>()
const emit = defineEmits<{ update: [patch: Partial<MotivationViewPrefsState> | null] }>()

const expanded = ref(false)

const VIEW_LABEL: Record<MotivationViewId, string> = {
  value: '价值',
  plan: '计划',
  growth: '成长',
  conflict: '冲突',
}
const DENSITIES: Array<{ value: ViewDensity; label: string }> = [
  { value: 'comfortable', label: '舒适' },
  { value: 'compact', label: '紧凑' },
]
/** 复用主题现成色板，不自造颜色；accent = 跟随全局主题（不覆盖）。 */
const ACCENTS: Array<{ value: ViewAccent; label: string; rgb: string }> = [
  { value: 'accent', label: '跟随主题', rgb: '212, 165, 116' },
  { value: 'mint', label: '薄荷绿', rgb: '52, 211, 153' },
  { value: 'rose', label: '玫瑰粉', rgb: '244, 114, 182' },
  { value: 'violet', label: '紫罗兰', rgb: '167, 139, 250' },
]

const visibleViews = computed(() => visibleMotivationViews(props.prefs))

/** 局部 patch 合并后发回父组件；null = 恢复默认。 */
function emitUpdate(patch: Partial<MotivationViewPrefsState> | null): void {
  emit('update', patch)
}

function move(id: MotivationViewId, delta: number): void {
  const order = [...props.prefs.order]
  const from = order.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= order.length) return
  ;[order[from], order[to]] = [order[to], order[from]]
  emit('update', { order })
}

function toggleHidden(id: MotivationViewId): void {
  if (id === props.prefs.defaultView) return // 兜底：默认视图不可隐藏（双保险）
  const hidden = props.prefs.hidden.includes(id)
    ? props.prefs.hidden.filter((v) => v !== id)
    : [...props.prefs.hidden, id]
  emit('update', { hidden })
}

function onDefaultChange(e: Event): void {
  const value = (e.target as HTMLSelectElement).value as MotivationViewId
  if (!visibleViews.value.includes(value)) return
  // 切换默认视图时，把它从 hidden 移除（它可能原被隐藏，但 select 只列可见，这里仍防御）
  emit('update', { defaultView: value, hidden: props.prefs.hidden.filter((v) => v !== value) })
}
</script>

<style scoped>
.mvp {
  margin-bottom: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  padding: var(--hf-s-sm) var(--hf-s-md);
}
.mvp-toggle {
  border: none;
  background: transparent;
  color: var(--accent-text, var(--text-primary));
  font-family: inherit;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  cursor: pointer;
  padding: var(--hf-s-xs) 0;
}
.mvp-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding-top: var(--hf-s-sm);
}
.mvp-hint {
  margin: 0;
  font-size: var(--hf-f-micro, var(--hf-f-xs));
  color: rgba(var(--accent-text-rgb), 0.75);
  line-height: 1.6;
}
.mvp-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mvp-group-title {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.9);
}
.mvp-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.mvp-order-no {
  width: 1.4em;
  color: rgba(var(--text-primary), 0.5);
  font-variant-numeric: tabular-nums;
}
.mvp-view-name {
  flex: 1;
}
.mvp-badge {
  font-size: var(--hf-f-micro, var(--hf-f-xs));
  color: var(--accent-text, var(--text-primary));
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  padding: 0 var(--hf-s-xs);
}
.mvp-row-actions {
  display: flex;
  gap: var(--hf-s-xs);
}
.mvp-mini,
.mvp-eye,
.mvp-reset {
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: 2px var(--hf-s-sm);
  cursor: pointer;
}
.mvp-mini:disabled,
.mvp-eye:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.mvp-eye--off {
  color: rgba(var(--text-primary), 0.45);
}
.mvp-select {
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--text-primary);
}
.mvp-seg {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.mvp-seg-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
}
.mvp-seg-btn--on {
  border-color: var(--accent, rgba(var(--accent-rgb), 1));
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text, var(--text-primary));
}
.mvp-swatch {
  padding: var(--hf-s-xs);
  width: 2.4em;
}
.mvp-swatch-dot {
  display: inline-block;
  width: 1.2em;
  height: 1.2em;
  border-radius: 50%;
  background: rgb(var(--swatch));
  vertical-align: middle;
}
.mvp-reset {
  align-self: flex-start;
}
</style>
