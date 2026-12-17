<template>
  <section data-enter class="ex-panel">
    <header class="ex-head">
      <span class="ex-title">🏃 身体数据接入 · 运动手记</span>
      <span class="ex-hint">手动录入，聚合回望</span>
    </header>

    <!-- 统计速览 -->
    <div class="ex-stats">
      <div class="ex-stat">
        <span class="ex-stat-n">{{ stats.totalWorkouts }}</span>
        <span class="ex-stat-l">累计运动</span>
      </div>
      <div class="ex-stat">
        <span class="ex-stat-n">{{ fmtMin(stats.totalDuration) }}</span>
        <span class="ex-stat-l">总时长</span>
      </div>
      <div class="ex-stat">
        <span class="ex-stat-n">{{ stats.totalCalories }}</span>
        <span class="ex-stat-l">消耗(千卡)</span>
      </div>
      <div class="ex-stat">
        <span class="ex-stat-n">{{ stats.streak }}</span>
        <span class="ex-stat-l">连续天数</span>
      </div>
    </div>

    <!-- 录入表单 -->
    <div class="ex-form">
      <input v-model="form.name" class="ex-input ex-name" type="text" placeholder="运动名称，如 晨跑 / 瑜伽" />
      <select v-model="form.type" class="ex-input ex-select">
        <option v-for="(m, t) in TYPE_META" :key="t" :value="t">{{ m.icon }} {{ m.label }}</option>
      </select>
      <input v-model.number="form.duration" class="ex-input ex-min" type="number" min="1" placeholder="分钟" />
      <select v-model="form.intensity" class="ex-input ex-select">
        <option value="light">轻度</option>
        <option value="moderate">中等</option>
        <option value="vigorous">高强</option>
        <option value="extreme">极限</option>
      </select>
      <button class="ex-submit" :disabled="!form.name.trim() || !form.duration" @click="submit">记录</button>
    </div>

    <!-- 心率区间（可选录入） -->
    <div class="ex-zones">
      <button class="ex-zones-toggle" @click="toggleZones">
        {{ zonesOpen ? '收起心率区间' : '录入心率区间（可选）' }}
      </button>
      <div v-if="zonesOpen" class="ex-zones-body">
        <div v-for="z in ZONE_FIELDS" :key="z.key" class="ex-zone-row">
          <span class="ex-zone-label">{{ z.label }}</span>
          <input
            v-model.number="zoneInput[z.key]"
            :class="['ex-input', 'ex-zone-' + z.key]"
            type="number"
            min="0"
            placeholder="分钟"
          />
          <span class="ex-zone-bpm">{{ zoneBpmHint(z) }}</span>
        </div>
        <div class="ex-zone-row">
          <span class="ex-zone-label">最大心率</span>
          <input v-model.number="maxHrInput" class="ex-input ex-max-hr" type="number" min="0" placeholder="bpm（可选）" />
          <span class="ex-zone-bpm">用于换算各区间 bpm 参考</span>
        </div>
        <p class="ex-zone-note">区间时长为本地记录，有值时训练负荷按区间加权；仅作负荷对照参考。</p>
      </div>
    </div>

    <!-- 训练负荷（近 4 周逐日留痕） -->
    <div class="ex-load">
      <div class="ex-load-head">
        <span class="ex-load-title">训练负荷</span>
        <span class="ex-load-today">今日 <b class="ex-load-num">{{ todayStrainText }}</b> / {{ STRAIN_MAX }}</span>
      </div>
      <div class="ex-load-bar">
        <div class="ex-load-fill" :style="{ width: strainPct + '%' }"></div>
      </div>
      <div class="ex-load-status">
        <span class="ex-band-chip" :class="'ex-band-' + status.key">{{ status.label }}</span>
        <span class="ex-load-detail">{{ status.detail }}</span>
      </div>
      <div class="ex-load-meta">
        <span>近 7 日 <b>{{ status.acuteLoad }}</b></span>
        <span>近 4 周每周均量 <b>{{ status.chronicWeeklyLoad }}</b></span>
        <span>前后对照 <b>{{ ratioText }}</b></span>
      </div>
      <div class="ex-load-days">
        <div v-for="d in loadDays" :key="d.date" class="ex-load-day" :title="d.date + ' · ' + d.strain">
          <div class="ex-load-day-bar" :style="{ height: dayBarHeight(d) + '%' }"></div>
        </div>
      </div>
      <p class="ex-load-note">{{ TRAINING_LOAD_DISCLAIMER }}</p>
    </div>

    <!-- 本周小结 -->
    <div v-if="summary.totalWorkouts > 0" class="ex-summary">
      <p class="ex-summary-text">{{ summary.summary }}</p>
      <div class="ex-summary-meta">
        <span>最佳日 <b>{{ summary.bestDay ? shortDate(summary.bestDay.date) : '—' }}</b></span>
        <span>休息 <b>{{ summary.restDays }}</b> 天</span>
        <span>情绪 <b>{{ moodLabel(summary.moodTrend) }}</b></span>
      </div>
      <ul class="ex-tips" v-if="summary.nextWeekTips.length">
        <li v-for="(tip, i) in summary.nextWeekTips" :key="i">{{ tip }}</li>
      </ul>
    </div>
    <p v-else-if="records.length === 0" class="ex-empty">从记录一次运动开始，聚合你的身体数据。</p>

    <!-- 近期记录 -->
    <ul class="ex-list" v-if="records.length">
      <li v-for="r in records" :key="r.id" class="ex-item">
        <span class="ex-item-icon">{{ TYPE_META[r.type]?.icon ?? '·' }}</span>
        <div class="ex-item-info">
          <span class="ex-item-name">{{ r.name }}</span>
          <span class="ex-item-meta">{{ r.duration }} 分钟 · {{ intensityLabel(r.intensity) }} · {{ r.date }}</span>
        </div>
        <button class="ex-del" title="删除" @click="remove(r.id)"><UiIcon name="close" /></button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { reactive, ref, computed } from 'vue'
import { useExerciseTracker } from '../modules/body/exercise-tracker'
import type { ExerciseIntensity, ExerciseType } from '../modules/body/exercise-tracker'
import {
  CHRONIC_WINDOW_DAYS,
  HR_ZONE_KEYS,
  HR_ZONE_META,
  STRAIN_MAX,
  TRAINING_LOAD_DISCLAIMER,
  TRAINING_LOAD_WINDOW_DAYS,
  normalizeHrZones,
  trainingLoadSeries,
  trainingStatus,
} from '../modules/body/training-load'
import type { TrainingLoadDay } from '../modules/body/training-load'
import type { HrZoneKey } from '../modules/body/types'

const tracker = useExerciseTracker()
const TYPE_META = tracker.EXERCISE_TYPE_META
const records = tracker.records

const INTENSITY_LABEL: Record<ExerciseIntensity, string> = {
  light: '轻度', moderate: '中等', vigorous: '高强', extreme: '极限',
}
const MOOD_LABEL: Record<string, string> = {
  improving: '向好', declining: '走低', stable: '平稳',
}
const intensityLabel = (i: ExerciseIntensity) => INTENSITY_LABEL[i] ?? i
const moodLabel = (m: string) => MOOD_LABEL[m] ?? '平稳'

function fmtMin(min: number): string {
  if (min >= 60) return `${Math.round(min / 60 * 10) / 10}时`
  return `${min}分`
}
function shortDate(d: string): string {
  return d.slice(5)
}

const stats = computed(() => tracker.getExerciseStats('all'))
const summary = computed(() => tracker.getWeeklySummary())

const form = reactive({
  name: '',
  type: 'walking' as ExerciseType,
  duration: 30,
  intensity: 'moderate' as ExerciseIntensity,
})

// ---- 心率区间录入（可选） ----
const ZONE_FIELDS = HR_ZONE_KEYS.map(key => ({ key, ...HR_ZONE_META[key] }))
const zonesOpen = ref(false)
const zoneInput = reactive<Record<HrZoneKey, number>>({ z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 })
const maxHrInput = ref(0)

function toggleZones() {
  zonesOpen.value = !zonesOpen.value
}
function zoneBpmHint(z: { minPct: number; maxPct: number }): string {
  const max = maxHrInput.value
  if (!max || max <= 0) return ''
  return `${Math.round((max * z.minPct) / 100)}-${Math.round((max * z.maxPct) / 100)} bpm`
}
function resetZones() {
  for (const key of HR_ZONE_KEYS) zoneInput[key] = 0
}

// ---- 训练负荷（近 4 周逐日序列；今日 = 序列最后一天） ----
const load28 = computed(() => trainingLoadSeries(records.value, undefined, CHRONIC_WINDOW_DAYS))
const loadDays = computed(() => load28.value.slice(-TRAINING_LOAD_WINDOW_DAYS))
const todayLoad = computed(() => load28.value[load28.value.length - 1])
const todayStrainText = computed(() => (todayLoad.value?.strain ?? 0).toFixed(1))
const strainPct = computed(() => Math.round(((todayLoad.value?.strain ?? 0) / STRAIN_MAX) * 100))
const status = computed(() => trainingStatus(load28.value))
const ratioText = computed(() => (status.value.ratio === null ? '—' : status.value.ratio.toFixed(1)))
const maxDayLoad = computed(() => Math.max(...load28.value.map(d => d.loadUnits), 1))

function dayBarHeight(day: TrainingLoadDay): number {
  if (day.loadUnits <= 0) return 0
  return Math.max(4, Math.round((day.loadUnits / maxDayLoad.value) * 100))
}

function submit() {
  tracker.logExercise({
    type: form.type,
    name: form.name.trim(),
    duration: form.duration,
    intensity: form.intensity,
    hrZones: normalizeHrZones(zoneInput) ?? undefined,
  })
  form.name = ''
  resetZones()
}
function remove(id: string) {
  tracker.removeRecord(id)
}
</script>

<style scoped>
.ex-panel {
  max-width: 640px;
  margin: var(--hf-s-lg) auto 0;
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--bg-card);
  color: var(--text-high);
}
.ex-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ex-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.ex-hint { font-size: var(--hf-f-xs); color: var(--text-secondary); }

.ex-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ex-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.16);
}
.ex-stat-n { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.ex-stat-l { font-size: var(--hf-f-micro); color: var(--text-secondary); }

.ex-form {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}
.ex-input {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.ex-name { flex: 1; min-width: 150px;
}
.ex-min { width: 72px; }
.ex-select { width: auto; }
.ex-submit {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ex-submit:disabled { opacity: 0.5; cursor: not-allowed; }

.ex-summary {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.16);
  margin-bottom: var(--hf-s-md);
}
.ex-summary-text { font-size: var(--hf-f-xs); color: var(--text-high); margin: 0 0 var(--hf-s-xs); }
.ex-summary-meta { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); margin-bottom: var(--hf-s-xs); }
.ex-summary-meta b { color: var(--accent); }
.ex-tips { margin: 0; padding-left: var(--hf-s-lg); }
.ex-tips li { font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; }

.ex-empty { font-size: var(--hf-f-xs); color: var(--text-secondary); text-align: center; padding: var(--hf-s-md) 0; }

.ex-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.ex-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.12);
}
.ex-item-icon { font-size: var(--hf-icon-sm); }
.ex-item-info { flex: 1; display: flex; flex-direction: column; }
.ex-item-name { font-size: var(--hf-f-xs); color: var(--text-high); }
.ex-item-meta { font-size: var(--hf-f-micro); color: var(--text-secondary); }
.ex-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 20px; height: 20px;
  border: none; border-radius: 50%;
  background: transparent; color: var(--text-faint);
  cursor: pointer; font-size: var(--hf-f-sm);

  min-height: 24px;
  min-width: 24px;
}
.ex-del:hover { color: var(--danger); background: rgba(255, 107, 107, 0.1); }

/* ---- 心率区间 ---- */
.ex-zones { margin-bottom: var(--hf-s-md); }
.ex-zones-toggle {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px dashed rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ex-zones-toggle:hover { color: var(--accent); border-color: rgba(var(--accent-rgb), 0.85); }
.ex-zones-body {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.16);
}
.ex-zone-row { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.ex-zone-label { width: 52px; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.ex-zone-row .ex-input { width: 72px; }
.ex-zone-bpm { font-size: var(--hf-f-micro); color: var(--text-faint); }
.ex-zone-note { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-micro); color: var(--text-faint); line-height: 1.5; }

/* ---- 训练负荷 ---- */
.ex-load {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.16);
  margin-bottom: var(--hf-s-md);
}
.ex-load-head { display: flex; justify-content: space-between; align-items: baseline; }
.ex-load-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); }
.ex-load-today { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.ex-load-num { color: var(--accent); }
.ex-load-bar {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(0, 0, 0, 0.3);
  margin: var(--hf-s-sm) 0;
  overflow: hidden;
}
.ex-load-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: var(--accent);
  transition: width var(--hf-motion-xl);
}
.ex-load-status { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.ex-band-chip {
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-device);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  color: var(--accent);
  font-size: var(--hf-f-micro);
}
.ex-band-insufficient { color: var(--text-secondary); border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14); }
.ex-band-lower { color: var(--accent-text); border-color: rgba(107, 159, 196, 0.4); }
.ex-band-higher { color: #c8a24a; border-color: rgba(200, 162, 74, 0.4); }
.ex-band-steady { color: var(--accent); }
.ex-load-detail { font-size: var(--hf-f-micro); color: var(--text-secondary); line-height: 1.5; }
.ex-load-meta { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); margin-bottom: var(--hf-s-sm); }
.ex-load-meta b { color: var(--accent); }
.ex-load-days { display: flex; align-items: flex-end; gap: var(--hf-s-xxs); height: 36px; }
.ex-load-day {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: rgba(0, 0, 0, 0.2);
}
.ex-load-day-bar {
  width: 100%;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: rgba(var(--accent-rgb), 0.55);
}
.ex-load-note { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-micro); color: var(--text-faint); line-height: 1.5; }
</style>