<template>
  <section data-enter class="medication-panel">
    <header class="hf-panel-head mp-head">
      <span class="hf-panel-title mp-title">💊 用药与补剂</span>
      <span class="mp-hint">记录 · 时点 · 只呈现不评判</span>
    </header>
    <p class="mp-note">{{ disclaimer }} 记录仅存本机，可随时删除。</p>

    <!-- 新增条目 -->
    <div class="mp-form">
      <div class="mp-form-row">
        <input v-model="nameInput" class="mp-input mp-input-name" placeholder="药品 / 补剂名称…" aria-label="名称" />
        <BaseSelect
          v-model="kind"
          class="mp-select-wrap"
          :options="kindOptions"
          aria-label="类型"
        />
      </div>
      <div class="mp-form-row">
        <input v-model.number="amountInput" type="number" min="0" step="0.5" class="mp-input mp-input-num" placeholder="单次剂量" aria-label="剂量" />
        <input v-model="unitInput" class="mp-input mp-input-unit" placeholder="单位(片/粒/ml)" aria-label="单位" />
        <BaseSelect
          v-model="frequency"
          class="mp-select-wrap"
          :options="freqOptions"
          aria-label="频率"
        />
      </div>
      <div class="mp-form-row" v-if="frequency !== 'asNeeded'">
        <input v-model="timesText" class="mp-input mp-input-times" placeholder="服药时点，如 08:00, 20:00" aria-label="服药时点" />
      </div>
      <div class="mp-form-row mp-weekdays" v-if="frequency === 'weekly'">
        <span class="mp-weekday-label">服药日</span>
        <button
          v-for="(label, i) in WEEKDAY_LABELS"
          :key="i"
          class="mp-weekday"
          :class="{ 'is-on': weekdays.includes(i) }"
          type="button"
          @click="toggleWeekday(i)"
        >{{ label }}</button>
      </div>
      <div class="mp-form-row">
        <label class="mp-date-field">开始<input v-model="startDate" type="date" class="mp-input mp-input-date" aria-label="开始日期" /></label>
        <label class="mp-date-field">结束<input v-model="endDate" type="date" class="mp-input mp-input-date" aria-label="结束日期" /></label>
        <button class="mp-submit" type="button" :disabled="!canAddItem" @click="submitItem">添加</button>
      </div>
      <p class="mp-form-hint">结束日期留空表示长期；时点与剂量均可留空，仅作记录。</p>
    </div>

    <!-- 今日待办 -->
    <div class="mp-today" v-if="todaySlots.length">
      <div class="mp-block-head">
        <span class="mp-block-title">今日时点</span>
        <span class="mp-block-sub">{{ pendingSlots.length }} 项待记录</span>
      </div>
      <div class="mp-slot-list">
        <div v-for="s in todaySlots" :key="s.itemId + '_' + s.slot" class="mp-slot" :class="{ 'is-done': s.taken || s.skipped }">
          <span class="mp-slot-time">{{ s.slot || '—' }}</span>
          <span class="mp-slot-name">{{ KIND_META[s.kind].icon }} {{ s.name }}</span>
          <span class="mp-slot-state" v-if="s.taken">已记录</span>
          <span class="mp-slot-state mp-slot-skip" v-else-if="s.skipped">已跳过</span>
          <template v-else>
            <button class="mp-slot-btn" type="button" @click="markTaken(s)">已服</button>
            <button class="mp-slot-btn mp-slot-btn-ghost" type="button" @click="markSkipped(s)">跳过</button>
          </template>
        </div>
      </div>
      <button class="mp-sync" type="button" :disabled="pendingSlots.length === 0" @click="syncReminders">
        🔔 同步今日提醒到殿堂触角
      </button>
    </div>

    <!-- 条目列表 -->
    <div class="mp-items" v-if="itemsList.length">
      <div class="mp-block-head">
        <span class="mp-block-title">我的清单</span>
        <span class="mp-block-sub">{{ itemsList.length }} 项</span>
      </div>
      <div class="mp-item" v-for="it in itemsList" :key="it.id" :class="{ off: !it.enabled }">
        <div class="mp-item-main">
          <span class="mp-item-icon">{{ KIND_META[it.kind].icon }}</span>
          <div class="mp-item-info">
            <span class="mp-item-name">{{ it.name }}</span>
            <span class="mp-item-meta">
              {{ KIND_META[it.kind].label }} ·
              {{ doseText(it) }} ·
              {{ FREQ_META[it.frequency].label }}<template v-if="it.times.length"> · {{ it.times.join('/') }}</template><template v-if="it.weekdays && it.weekdays.length"> · {{ weekdayText(it.weekdays) }}</template>
            </span>
          </div>
          <span class="mp-item-rate" v-if="rateOf(it.id) !== null">{{ rateOf(it.id) }}%</span>
          <span class="mp-item-rate mp-item-rate-na" v-else>按需</span>
        </div>
        <div class="mp-item-actions">
          <button class="mp-item-toggle" :class="{ on: it.enabled }" type="button" @click="emit('toggle-item', it.id)">{{ it.enabled ? '启用' : '停用' }}</button>
          <button class="mp-item-remove" type="button" @click="emit('remove-item', it.id)">删除</button>
        </div>
      </div>
      <p class="mp-adherence-insight">{{ adherenceInsight }}</p>
    </div>
    <p class="mp-empty" v-else>还没有用药或补剂条目，先在上方添加一条。</p>

    <!-- 逐日服药 -->
    <div class="mp-days">
      <div class="mp-block-head">
        <span class="mp-block-title">近 {{ seriesWindow }} 日</span>
        <span class="mp-block-sub">记录 {{ recordedDays }} 天</span>
      </div>
      <div class="mp-bars" v-if="recordedDays > 0">
        <div
          v-for="d in days"
          :key="d.date"
          class="mp-bar-col"
          :title="d.date + (d.hasData ? ' 已服 ' + d.taken + ' 跳过 ' + d.skipped : ' 无记录')"
        >
          <span v-if="!d.hasData" class="mp-bar-none"></span>
          <span v-else class="mp-bar" :style="{ height: barHeight(d.taken + d.skipped) }"></span>
        </div>
      </div>
      <p class="mp-empty" v-else>近 {{ seriesWindow }} 日还没有服药记录，记录后这里会出现逐日柱。</p>
    </div>

    <!-- 副作用记录 -->
    <div class="mp-se">
      <div class="mp-block-head">
        <span class="mp-block-title">副作用记录</span>
        <span class="mp-block-sub">与症状分开记录</span>
      </div>
      <div class="mp-chips">
        <button
          v-for="p in SE_PRESETS"
          :key="p"
          class="mp-chip"
          :class="{ 'is-on': seSelected.includes(p) }"
          type="button"
          @click="toggleSe(p)"
        >{{ p }}</button>
      </div>
      <div class="mp-custom-row">
        <input v-model="seCustom" class="mp-input" placeholder="自定义副作用…" aria-label="自定义副作用" @keydown.enter.prevent="addSeCustom" />
        <button class="mp-add-btn" type="button" @click="addSeCustom">加入</button>
      </div>
      <div class="mp-form-row">
        <span class="mp-sev-label">程度</span>
        <div class="mp-sev-group" role="group" aria-label="严重度 0-3">
          <button
            v-for="s in SEVERITY_KEYS"
            :key="s"
            class="mp-sev"
            :class="{ 'is-on': seSeverity === s }"
            :style="seSeverity === s ? { borderColor: SEV_META[s].color, '--sev-src': SEV_META[s].color } : undefined"
            type="button"
            @click="seSeverity = s"
          >{{ SEV_META[s].label }}</button>
        </div>
        <BaseSelect
          v-model="seItemId"
          class="mp-select-wrap"
          :options="seItemOptions"
          placeholder="不关联条目"
          aria-label="关联条目"
        />
        <button class="mp-submit" type="button" :disabled="!canSubmitSe" @click="submitSideEffect">记录</button>
      </div>

      <div class="mp-se-stats" v-if="seStats.length">
        <div v-for="s in seStats.slice(0, 6)" :key="s.name" class="mp-se-stat">
          <span class="mp-stat-dot" :style="{ background: SEV_META[s.maxSeverity].color }"></span>
          <span class="mp-stat-name">{{ s.name }}</span>
          <span class="mp-stat-count">{{ s.count }} 次</span>
          <span class="mp-stat-avg">均 {{ s.avgSeverity }}</span>
        </div>
      </div>
      <div class="mp-se-by-item" v-if="seByItem.length">
        <span v-for="s in seByItem" :key="s.itemId || 'none'" class="mp-se-tag">{{ s.name }} {{ s.count }}</span>
      </div>
      <p class="mp-se-hint">仅为自我记录的事实汇总，不代表因果，也不构成任何医疗判断。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseSelect from './ui/BaseSelect.vue'
import type { MedicationItem, MedicationDose, SideEffectLog, MedicationItemInput } from '../modules/body'
import {
  MEDICATION_KIND_META,
  MEDICATION_FREQUENCY_META,
  SIDE_EFFECT_PRESETS,
  MEDICATION_DISCLAIMER,
  MEDICATION_SERIES_WINDOW_DAYS,
  SYMPTOM_SEVERITY_META,
  normalizeTimeSlot,
  medicationsFromItems,
  medicationTodaySlots,
  medicationAdherence,
  medicationDailySeries,
  sideEffectStats,
  sideEffectByMedication,
  medicationAdherenceInsight,
} from '../modules/body'
import { getLocalDateKey } from '../utils/time'

const props = withDefaults(defineProps<{
  items?: ReadonlyArray<MedicationItem>
  doses?: ReadonlyArray<MedicationDose>
  sideEffects?: ReadonlyArray<SideEffectLog>
}>(), {
  items: () => [],
  doses: () => [],
  sideEffects: () => [],
})

const emit = defineEmits<{
  (e: 'add-item', payload: MedicationItemInput): void
  (e: 'remove-item', id: string): void
  (e: 'toggle-item', id: string): void
  (e: 'log-dose', payload: { itemId: string; slot: string; skipped: boolean }): void
  (e: 'add-side-effect', payload: { names: string[]; severity: number; itemId?: string }): void
  (e: 'sync-reminders', payload: { itemId: string; name: string; slot: string }[]): void
}>()

const KIND_META = MEDICATION_KIND_META
const FREQ_META = MEDICATION_FREQUENCY_META
const SE_PRESETS = SIDE_EFFECT_PRESETS
const SEV_META = SYMPTOM_SEVERITY_META
const SEVERITY_KEYS = [0, 1, 2, 3] as const
const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']
const disclaimer = MEDICATION_DISCLAIMER
const seriesWindow = MEDICATION_SERIES_WINDOW_DAYS

// ---- 新增条目表单 ----
const nameInput = ref('')
const kind = ref<'medication' | 'supplement'>('medication')
const amountInput = ref(0)
const unitInput = ref('')
const frequency = ref<'daily' | 'weekly' | 'asNeeded'>('daily')
const timesText = ref('')
const weekdays = ref<number[]>([])
const startDate = ref(getLocalDateKey())
const endDate = ref('')

const canAddItem = computed(() => nameInput.value.trim().length > 0)

// BaseSelect options（从 MEDICATION_KIND_META / MEDICATION_FREQUENCY_META 取标签）
const kindOptions = computed(() => [
  { value: 'medication', label: '药品' },
  { value: 'supplement', label: '补剂' },
])
const freqOptions = computed(() => [
  { value: 'daily', label: '每日' },
  { value: 'weekly', label: '每周' },
  { value: 'asNeeded', label: '按需' },
])
// 副作用关联条目下拉：空选项 + itemsList 映射
const seItemOptions = computed(() => [
  { value: '', label: '不关联条目' },
  ...itemsList.value.map((it) => ({ value: it.id, label: it.name })),
])

function toggleWeekday(i: number) {
  const idx = weekdays.value.indexOf(i)
  if (idx >= 0) weekdays.value.splice(idx, 1)
  else weekdays.value.push(i)
}

function submitItem() {
  if (!canAddItem.value) return
  const times = timesText.value.split(',').map(normalizeTimeSlot).filter(Boolean)
  emit('add-item', {
    name: nameInput.value.trim(),
    kind: kind.value,
    amount: amountInput.value > 0 ? amountInput.value : undefined,
    unit: unitInput.value.trim() || undefined,
    frequency: frequency.value,
    times,
    weekdays: frequency.value === 'weekly' ? [...weekdays.value] : undefined,
    startDate: startDate.value || undefined,
    endDate: endDate.value || undefined,
  })
  nameInput.value = ''
  amountInput.value = 0
  unitInput.value = ''
  timesText.value = ''
  weekdays.value = []
}

// ---- 副作用表单 ----
const seSelected = ref<string[]>([])
const seCustom = ref('')
const seSeverity = ref<number>(1)
const seItemId = ref('')

const canSubmitSe = computed(() => seSelected.value.length > 0)

function toggleSe(name: string) {
  const i = seSelected.value.indexOf(name)
  if (i >= 0) seSelected.value.splice(i, 1)
  else seSelected.value.push(name)
}

function addSeCustom() {
  const v = seCustom.value.trim()
  if (!v) return
  if (!seSelected.value.includes(v)) seSelected.value.push(v)
  seCustom.value = ''
}

function submitSideEffect() {
  if (!canSubmitSe.value) return
  emit('add-side-effect', {
    names: [...seSelected.value],
    severity: seSeverity.value,
    itemId: seItemId.value || undefined,
  })
  seSelected.value = []
}

// ---- 计算 ----
const itemsList = computed(() => medicationsFromItems(props.items))
const todaySlots = computed(() => medicationTodaySlots(props.items, props.doses))
const pendingSlots = computed(() => todaySlots.value.filter(s => !s.taken && !s.skipped))
const adherence = computed(() => medicationAdherence(props.items, props.doses))
const adherenceInsight = computed(() => medicationAdherenceInsight(adherence.value))
const days = computed(() => medicationDailySeries(props.doses))
const recordedDays = computed(() => days.value.filter(d => d.hasData).length)
const seStats = computed(() => sideEffectStats(props.sideEffects))
const seByItem = computed(() => sideEffectByMedication(props.sideEffects, props.items))
const maxDayCount = computed(() => days.value.reduce((m, d) => Math.max(m, d.taken + d.skipped), 1))

function rateOf(itemId: string): number | null {
  const a = adherence.value.find(x => x.itemId === itemId)
  return a ? a.rate : null
}

function doseText(it: MedicationItem): string {
  if (!it.amount) return '未记剂量'
  return `${it.amount}${it.unit ?? ''}`
}

function weekdayText(list: number[]): string {
  return list.map(d => WEEKDAY_LABELS[d]).join('·')
}

function barHeight(count: number): string {
  const pct = Math.min(100, (count / maxDayCount.value) * 100)
  return `${Math.max(6, pct)}%`
}

function markTaken(s: { itemId: string; slot: string }) {
  emit('log-dose', { itemId: s.itemId, slot: s.slot, skipped: false })
}

function markSkipped(s: { itemId: string; slot: string }) {
  emit('log-dose', { itemId: s.itemId, slot: s.slot, skipped: true })
}

function syncReminders() {
  emit('sync-reminders', pendingSlots.value.map(s => ({ itemId: s.itemId, name: s.name, slot: s.slot })))
}
</script>

<style scoped>
.medication-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
}
.mp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.mp-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.mp-hint { font-size: var(--hf-f-xs); color: #c8a24a; }
.mp-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

/* 表单 */
.mp-form {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  margin-bottom: var(--hf-s-md);
}
.mp-form-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.mp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.mp-input:focus { border-color: rgba(200, 162, 74, 0.45); }
.mp-input-name { flex: 1; min-width: 120px; }
.mp-input-num { width: 76px; }
.mp-input-unit { width: 96px; }
.mp-input-times { flex: 1; min-width: 140px; }
.mp-input-date { width: 130px; }
/* .mp-select 旧手写样式已迁移到 BaseSelect 组件；用 .mp-select-wrap 控制 flex 行为 */
.mp-select-wrap {
  flex: 0 0 auto;
  min-width: 90px;
}
.mp-date-field {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  opacity: 0.75;
}
.mp-weekdays { gap: var(--hf-s-xs); }
.mp-weekday-label { font-size: var(--hf-f-xs); opacity: 0.7; }
.mp-weekday {
  width: 26px;
  height: 26px;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-weekday.is-on {
  border-color: rgba(200, 162, 74, 0.6);
  background: rgba(200, 162, 74, 0.16);
  color: #e6c878;
}
.mp-submit {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(200, 162, 74, 0.45);
  background: rgba(200, 162, 74, 0.16);
  color: #e6c878;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-submit:disabled { opacity: 0.4; cursor: not-allowed; }
.mp-form-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.6;
}

/* 通用块头 */
.mp-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.mp-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.mp-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

/* 今日时点 */
.mp-today {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  margin-bottom: var(--hf-s-md);
}
.mp-slot-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.mp-slot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.mp-slot.is-done { opacity: 0.55; }
.mp-slot-time { min-width: 42px; opacity: 0.8; }
.mp-slot-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-slot-state { font-size: var(--hf-f-xs); opacity: 0.7; }
.mp-slot-skip { opacity: 0.5; }
.mp-slot-btn {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(200, 162, 74, 0.4);
  background: rgba(200, 162, 74, 0.12);
  color: #e6c878;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-slot-btn-ghost {
  border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: transparent;
  color: inherit;
  opacity: 0.7;
}
.mp-sync {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-sync:disabled { opacity: 0.4; cursor: not-allowed; }

/* 条目列表 */
.mp-items {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  margin-bottom: var(--hf-s-md);
}
.mp-item {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.mp-item:last-of-type { border-bottom: none; }
.mp-item.off { opacity: 0.5; }
.mp-item-main {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.mp-item-icon { font-size: var(--hf-icon-micro); }
.mp-item-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.mp-item-name { font-size: var(--hf-f-sm); }
.mp-item-meta { font-size: var(--hf-f-xs); opacity: 0.6; }
.mp-item-rate { font-size: var(--hf-f-xs); color: #e6c878; }
.mp-item-rate-na { opacity: 0.5; color: inherit; }
.mp-item-actions { display: flex; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); }
.mp-item-toggle {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-item-toggle.on { border-color: rgba(90, 184, 160, 0.5); color: var(--accent-cyan); }
.mp-item-remove {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(224, 108, 138, 0.3);
  background: transparent;
  color: #e06c8a;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-adherence-insight {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.6;
}
.mp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 逐日柱 */
.mp-days {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  margin-bottom: var(--hf-s-md);
}
.mp-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 56px;
}
.mp-bar-col {
  position: relative;
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.mp-bar {
  width: 62%;
  max-width: 18px;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: linear-gradient(180deg, rgba(200, 162, 74, 0.7), rgba(200, 162, 74, 0.3));
  transition: height var(--hf-motion-2xl);
}
.mp-bar-none {
  width: 62%;
  max-width: 18px;
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
}

/* 副作用 */
.mp-se {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.mp-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.mp-chip {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-chip.is-on {
  border-color: rgba(200, 162, 74, 0.6);
  background: rgba(200, 162, 74, 0.16);
  color: #e6c878;
}
.mp-custom-row { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.mp-custom-row .mp-input { flex: 1; min-width: 0; }
.mp-add-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-sev-label { font-size: var(--hf-f-xs); opacity: 0.7; }
.mp-sev-group { display: flex; gap: var(--hf-s-xs); }
.mp-sev {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: transparent;
  color: var(--w2-mp-sev-fg, var(--sev-src, inherit));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mp-sev.is-on { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); font-weight: var(--hf-fw-semibold); }
.mp-se-stats { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.mp-se-stat { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.mp-stat-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.mp-stat-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-stat-count { opacity: 0.7; }
.mp-stat-avg { opacity: 0.5; font-size: var(--hf-f-xs); }
.mp-se-by-item { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.mp-se-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  font-size: var(--hf-f-xs);
  opacity: 0.75;
}
.mp-se-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.6;
}

@media (max-width: 639px) {
  .mp-input-name { min-width: 100px; }
  .mp-bars { gap: var(--hf-s-xxs); }
}

/* W2 第41批：浅底金族文字收编（深底逐字节不变）。
   .mp-hint 深底 #c8a24a 实测 7.64 达标；浅底 2.18 不达标 ⇒
   沿用 RecoveryPanel 范式复用全局暖金通道，浅底自动翻 #5a4209。 */
[data-bg="light"] .mp-hint { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 2.18→7.88 */
/* W2 body 路由：opacity 稀释型（换色无效）提浅底 opacity→0.8；mp-sev 继承青色过亮改深青 */
[data-bg="light"] .mp-form-hint { opacity: 0.8; } /* 0.5 稀释 3.25→8.67 */
[data-bg="light"] .mp-se-hint { opacity: 0.8; } /* 0.5 稀释 3.25→8.67 */
[data-bg="light"] .mp-empty { opacity: 0.8; } /* 0.55 稀释 3.74→8.44 */
[data-bg="light"] .mp-block-sub { opacity: 0.8; } /* 0.55 稀释 3.77→8.67 */
[data-bg="light"] .mp-sev { color: #0e5c50; } /* 继承 rgb(90,184,160)=2.28 → 7.52 保青语义 */
</style>
