<template>
  <section data-enter class="fast-panel">
    <header class="fast-head">
      <span class="fast-title">⏳ 禁食追踪</span>
      <span class="fast-hint">进食窗口计时 · 非医疗</span>
    </header>
    <p class="fast-note">{{ disclaimer }}计时在后台安静进行，不会弹窗或推送提醒；记录仅存本机。</p>

    <!-- 进行中：当前计时 + 分区 + 进度 -->
    <div class="fast-active" v-if="active">
      <div class="fast-clock">{{ activeElapsedText }}</div>
      <div class="fast-zone">
        <span class="fast-zone-label">{{ active.zone.label }}</span>
        <span class="fast-zone-desc">{{ active.zone.description }}</span>
      </div>
      <div class="fast-progress" role="img" :aria-label="`禁食进度 ${active.progress}%`">
        <span class="fast-progress-fill" :style="{ width: active.progress + '%' }"></span>
      </div>
      <div class="fast-meta">
        <span>计划 {{ active.plannedHours }} 小时</span>
        <span v-if="active.remainingMs > 0">距计划结束 {{ activeRemainText }}</span>
        <span v-else>已达到计划时长</span>
      </div>
      <textarea
        class="fast-reflect"
        v-model="reflectDraft"
        :maxlength="reflectMax"
        placeholder="结束时可记一句感受（可选）"
      ></textarea>
      <button class="fast-end" @click="onEnd">结束这次禁食</button>
    </div>

    <!-- 未进行中：选择预设并开始 -->
    <div class="fast-start" v-else>
      <div class="fast-presets">
        <button
          v-for="p in presets"
          :key="p.key"
          class="fast-preset"
          :class="{ 'fast-preset-on': p.key === presetKey }"
          @click="presetKey = p.key"
        >{{ p.label }}</button>
      </div>
      <p class="fast-preset-desc">{{ selectedPreset.description }}</p>
      <label class="fast-custom" v-if="presetKey === 'custom'">
        禁食时长（小时）
        <input type="number" min="1" max="72" v-model.number="customHours" />
      </label>
      <button class="fast-start-btn" @click="onStart">开始禁食</button>
    </div>

    <!-- Journal 记录 -->
    <div class="fast-journal" v-if="journal.length">
      <div class="fast-block-head">
        <span class="fast-block-title">Journal 记录</span>
        <span class="fast-block-sub">共 {{ journal.length }} 次 · {{ statsText }}</span>
      </div>
      <div class="fast-entry" v-for="e in journal" :key="e.id">
        <div class="fast-entry-head">
          <span class="fast-entry-preset">{{ e.presetLabel }}</span>
          <span class="fast-entry-date">{{ e.date }}</span>
          <span class="fast-entry-hours">{{ e.actualText }} / 计划 {{ e.plannedHours }}h</span>
          <button class="fast-entry-del" @click="$emit('remove', e.id)" aria-label="删除这条记录"><UiIcon name="close" /></button>
        </div>
        <template v-if="editingId === e.id">
          <textarea class="fast-reflect" v-model="editDraft" :maxlength="reflectMax" placeholder="记一句感受"></textarea>
          <div class="fast-entry-actions">
            <button class="fast-save" @click="saveEdit(e.id)">保存</button>
            <button class="fast-cancel" @click="cancelEdit">取消</button>
          </div>
        </template>
        <template v-else>
          <p class="fast-entry-reflect" v-if="e.reflection">{{ e.reflection }}</p>
          <button class="fast-entry-add" @click="beginEdit(e.id, e.reflection)">补充反思</button>
        </template>
      </div>
    </div>
    <p class="fast-empty" v-else>还没有禁食记录，选一个窗口开始第一次计时。</p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { FastingPresetKey, FastingSession } from '../modules/body'
import {
  FASTING_PRESETS,
  FASTING_DISCLAIMER,
  FASTING_REFLECTION_MAX,
  computeFastingProgress,
  findFastingPreset,
  fastingJournal,
  fastingStats,
  formatFastingDuration,
} from '../modules/body'

const props = withDefaults(defineProps<{
  /** 禁食会话（含进行中与已结束，由视图经桥接取数后传入） */
  sessions?: ReadonlyArray<FastingSession>
  /** 固定当前时间戳（毫秒）；缺省则每秒自更新时间 */
  now?: number
}>(), {
  sessions: () => [],
})

const emit = defineEmits<{
  (e: 'start', payload: { presetKey: FastingPresetKey; plannedHours: number }): void
  (e: 'end', payload: { id: string; reflection?: string }): void
  (e: 'update-reflection', payload: { id: string; reflection: string }): void
  (e: 'remove', id: string): void
}>()

const disclaimer = FASTING_DISCLAIMER
const reflectMax = FASTING_REFLECTION_MAX
const presets = FASTING_PRESETS

// ---- 自适应时钟：仅在存在进行中会话时每秒刷新，避免无谓定时器 ----
const tick = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null

const sessions = computed(() => props.sessions ?? [])
const activeSession = computed(() => sessions.value.find(s => !s.endedAt) ?? null)

watch(
  [() => !!activeSession.value, () => typeof props.now === 'number'],
  ([has, fixed]) => {
    const shouldTick = has && !fixed
    if (shouldTick && !timer) timer = setInterval(() => { tick.value = Date.now() }, 1000)
    else if (!shouldTick && timer) { clearInterval(timer); timer = null }
  },
  { immediate: true },
)
onBeforeUnmount(() => { if (timer) { clearInterval(timer); timer = null } })

const liveNow = computed(() => (typeof props.now === 'number' ? props.now : tick.value))
const active = computed(() =>
  activeSession.value ? computeFastingProgress(activeSession.value, liveNow.value) : null,
)
const activeElapsedText = computed(() => (active.value ? formatFastingDuration(active.value.elapsedMs) : ''))
const activeRemainText = computed(() => (active.value ? formatFastingDuration(active.value.remainingMs) : ''))

// ---- 开始区状态 ----
const presetKey = ref<FastingPresetKey>('16:8')
const customHours = ref(16)
const selectedPreset = computed(() => findFastingPreset(presetKey.value) ?? FASTING_PRESETS[0])

function onStart() {
  const p = selectedPreset.value
  const plannedHours = p.key === 'custom' ? Math.max(1, Math.round(customHours.value)) : p.fastingHours
  if (!(plannedHours > 0)) return
  emit('start', { presetKey: p.key, plannedHours })
}

// ---- 结束与反思 ----
const reflectDraft = ref('')
function onEnd() {
  const s = activeSession.value
  if (!s) return
  const text = reflectDraft.value.trim()
  emit('end', { id: s.id, reflection: text || undefined })
  reflectDraft.value = ''
}

const editingId = ref('')
const editDraft = ref('')
function beginEdit(id: string, current: string) {
  editingId.value = id
  editDraft.value = current
}
function cancelEdit() {
  editingId.value = ''
  editDraft.value = ''
}
function saveEdit(id: string) {
  emit('update-reflection', { id, reflection: editDraft.value.trim() })
  cancelEdit()
}

// ---- 历史与统计 ----
const journal = computed(() =>
  fastingJournal(sessions.value).map(e => ({
    ...e,
    actualText: e.actualHours === null ? '—' : `${e.actualHours}h`,
  })),
)
const stats = computed(() => fastingStats(sessions.value))
const statsText = computed(() => `累计 ${stats.value.totalHours}h · 最长 ${stats.value.longestHours}h`)
</script>

<style scoped>
.fast-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.fast-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.fast-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.fast-hint { font-size: var(--hf-f-xs); color: var(--w2-fast-hint-fg, #c8a24a); }
.fast-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

.fast-active,
.fast-start {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.fast-clock {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.5px;
}
.fast-zone {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
}
.fast-zone-label { font-size: var(--hf-f-sm); color: #7cb68e; }
.fast-zone-desc { font-size: var(--hf-f-xs); opacity: 0.55; }

.fast-progress {
  position: relative;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-5);
  overflow: hidden;
}
.fast-progress-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  border-radius: var(--hf-r-xs);
  background: rgba(124, 182, 142, 0.55);
}
.fast-meta {
  display: flex;
  justify-content: space-between;
  margin: var(--hf-s-sm) 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.fast-reflect {
  display: block;
  width: 100%;
  box-sizing: border-box;
  min-height: 52px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-black-4);
  color: inherit;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  resize: vertical;
}

.fast-presets { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.fast-preset {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-2);
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.fast-preset-on {
  border-color: rgba(124, 182, 142, 0.6);
  background: rgba(124, 182, 142, 0.18);
}
.fast-preset-desc { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); opacity: 0.55; }
.fast-custom {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  font-size: var(--hf-f-xs);
}
.fast-custom input {
  width: 72px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-4);
  color: inherit;
  font-size: var(--hf-f-xs);
}

.fast-start-btn,
.fast-end,
.fast-save,
.fast-cancel,
.fast-entry-add {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--success-rgb), .5);
  background: rgba(var(--success-rgb), .16);
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.fast-end { border-color: rgba(201, 117, 95, 0.5); background: rgba(201, 117, 95, 0.14); }
.fast-cancel { border-color: var(--hf-overlay-white-9); background: var(--hf-overlay-white-3); }
.fast-entry-add { border-color: var(--hf-overlay-white-9); background: transparent; font-size: var(--hf-f-xs); }

.fast-journal { margin-top: var(--hf-s-md); }
.fast-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.fast-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.fast-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

.fast-entry {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px solid var(--hf-overlay-white-3);
}
.fast-entry:last-of-type { border-bottom: none; }
.fast-entry-head {
  display: grid;
  grid-template-columns: 56px 1fr auto 24px;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.fast-entry-preset { font-weight: var(--hf-fw-semibold); opacity: 0.9; }
.fast-entry-date { opacity: 0.6; font-size: var(--hf-f-xs); }
.fast-entry-hours { opacity: 0.7; font-size: var(--hf-f-xs); white-space: nowrap; }
.fast-entry-del {
  border: none;
  background: transparent;
  color: inherit;
  opacity: 0.4;
  font-size: var(--hf-f-base);
  cursor: pointer;
}
.fast-entry-reflect {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.78;
}
.fast-entry-add { margin-top: var(--hf-s-xs); }
.fast-entry-actions { display: flex; gap: var(--hf-s-sm); }

.fast-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 移动端适配 */
@media (max-width: 560px) {
  .fast-entry-head { grid-template-columns: 56px 1fr 24px; row-gap: var(--hf-s-xs); }
  .fast-entry-hours { grid-column: 2 / 4; }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .fast-hint { --w2-fast-hint-fg: #806527; }
[data-bg="light"] .fast-preset-desc { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.55 稀释 3.18→6.45 */
[data-bg="light"] .fast-empty { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.55 稀释 3.15→6.23 */
</style>
