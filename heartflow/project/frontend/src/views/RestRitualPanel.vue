<template>
  <div class="ritual-panel">
    <!-- ===== 仪式分类 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">休息仪式</h3>
      <div class="ritual-categories">
        <button
          v-for="(meta, key) in RITUAL_CATEGORY_META"
          :key="key"
          class="ritual-cat-btn"
          :class="{ 'ritual-cat-btn--active': activeCategory === key }"
          @click="activeCategory = key as RitualCategory"
        >
          <span class="rcb-icon">{{ meta.icon }}</span>
          <span class="rcb-label">{{ meta.label }}</span>
        </button>
      </div>
    </section>

    <!-- ===== 当前分类仪式列表 ===== -->
    <section data-enter class="rest-section">
      <div class="ritual-list">
        <div
          v-for="ritual in filteredRituals"
          :key="ritual.id"
          class="ritual-card"
          :class="{ 'ritual-card--active': activeRitual?.id === ritual.id }"
          role="button"
          tabindex="0"
          :aria-pressed="activeRitual?.id === ritual.id"
          :aria-label="'选择仪式 ' + ritual.name"
          @click="selectRitual(ritual)"
          @keydown.enter.prevent="selectRitual(ritual)"
          @keydown.space.prevent="selectRitual(ritual)"
        >
          <div class="rc-header">
            <span class="rc-name">{{ ritual.name }}</span>
            <span class="rc-count" v-if="ritual.executionCount > 0">{{ ritual.executionCount }}次</span>
          </div>
          <p class="rc-desc">{{ ritual.description }}</p>
          <div class="rc-meta">
            <span class="rc-duration">{{ ritual.totalDuration }}分钟</span>
            <span class="rc-recovery">恢复 {{ ritual.expectedRecovery }}%</span>
          </div>
          <div class="rc-tags">
            <span v-for="tag in ritual.tags" :key="tag" class="rc-tag">{{ tag }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 仪式步骤可视化 ===== -->
    <section v-if="activeRitual" data-enter class="rest-section">
      <h3 class="section-label">
        {{ activeRitual.name }} · 步骤
        <button class="ritual-execute-btn" @click="executeRitual">
          ▶ 开始执行
        </button>
      </h3>
      <div class="ritual-steps">
        <div
          v-for="(step, idx) in activeRitual.steps"
          :key="idx"
          class="ritual-step"
          :class="{
            'ritual-step--active': executingStep === idx,
            'ritual-step--done': executingStep > idx,
          }"
        >
          <div class="rs-connector">
            <div class="rs-dot"></div>
            <div v-if="idx < activeRitual.steps.length - 1" class="rs-line"></div>
          </div>
          <div class="rs-content">
            <div class="rs-header">
              <span class="rs-order">步骤 {{ step.order }}</span>
              <span class="rs-duration">{{ step.durationMinutes }}分钟</span>
            </div>
            <span class="rs-action">{{ step.action }}</span>
            <p class="rs-desc">{{ step.description }}</p>
            <span v-if="step.soundscape" class="rs-soundscape">
              🎵 {{ soundscapeLabel(step.soundscape) }}
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 植物生长可视化 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">植被花园</h3>
      <div class="ritual-garden">
        <div
          v-for="plant in plants"
          :key="plant.plantId"
          class="garden-plant"
          :class="{ 'garden-plant--blooming': plant.isBlooming }"
        >
          <div class="gp-visual">
            <span class="gp-emoji">{{ getPlantEmoji(plant) }}</span>
            <div class="gp-progress-track">
              <div
                class="gp-progress-fill"
                :style="{ width: plant.health + '%', background: getPlantColor(plant) }"
              ></div>
            </div>
          </div>
          <div class="gp-info">
            <span class="gp-name">{{ plant.plantId }}</span>
            <span class="gp-phase">{{ getPhaseLabel(plant.phase) }}</span>
          </div>
        </div>
        <EmptyState v-if="plants.length === 0" icon="🌱" title="开始休憩，种下你的第一株植物" :glow="false" cta-label="" />
      </div>
    </section>

    <!-- ===== 休息日历 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">
        休息日历
        <span class="cal-month">{{ calendar.year }}年{{ calendar.month }}月</span>
      </h3>
      <div class="ritual-calendar" v-if="calendar.days.length > 0">
        <div class="cal-weekdays">
          <span v-for="d in weekDays" :key="d" class="cal-weekday">{{ d }}</span>
        </div>
        <div class="cal-grid">
          <div
            v-for="(day, idx) in calendar.days"
            :key="idx"
            class="cal-day"
            :class="{
              'cal-day--rest': day.isRestDay,
              'cal-day--streak': day.isStreakDay,
              'cal-day--today': day.date === today,
            }"
          >
            <span class="cal-day-num">{{ new Date(day.date).getDate() }}</span>
            <span v-if="day.isRestDay" class="cal-day-dot"></span>
          </div>
        </div>
        <div class="cal-legend">
          <span class="cal-legend-item"><span class="cal-legend-dot cal-legend-dot--rest"></span> 休息日</span>
          <span class="cal-legend-item"><span class="cal-legend-dot cal-legend-dot--streak"></span> 连续休息</span>
        </div>
      </div>
      <EmptyState v-else icon="" title="暂无休息记录" :glow="false" cta-label="" />
    </section>

    <!-- ===== 疲劳处方 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">疲劳评估</h3>
      <div class="ritual-fatigue">
        <div class="rf-levels">
          <button
            v-for="(meta, level) in FATIGUE_LEVEL_META"
            :key="level"
            class="rf-level-btn"
            :class="{ 'rf-level-btn--active': currentFatigue === level }"
            :style="{ '--fatigue-color': meta.color }"
            @click="currentFatigue = level as FatigueLevel"
          >
            <span class="rfl-icon">{{ meta.icon }}</span>
            <span class="rfl-label">{{ meta.label }}</span>
          </button>
        </div>
        <div v-if="prescription" class="rf-prescription">
          <div class="rfp-header">
            <span class="rfp-icon">💊</span>
            <span class="rfp-title">休息处方</span>
          </div>
          <div class="rfp-body">
            <div class="rfp-item">
              <span class="rfp-item-label">建议总时长</span>
              <span class="rfp-item-value">{{ prescription.suggestedDuration }}分钟</span>
            </div>
            <div class="rfp-item">
              <span class="rfp-item-label">建议频率</span>
              <span class="rfp-item-value">{{ prescription.suggestedFrequency }}</span>
            </div>
            <div class="rfp-item" v-if="prescription.recommendedRituals.length > 0">
              <span class="rfp-item-label">推荐仪式</span>
              <span class="rfp-item-value">{{ prescription.recommendedRituals.join('、') }}</span>
            </div>
            <div v-if="prescription.cautions.length > 0" class="rfp-cautions">
              <span class="rfp-cautions-label">⚠️ 注意事项</span>
              <ul class="rfp-cautions-list">
                <li v-for="(c, i) in prescription.cautions" :key="i">{{ c }}</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { storage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import type { BreakRecord, RestPractice } from '../modules/rest/types'
import { DEFAULT_PRACTICES } from '../modules/rest/types'
import {
  useRestRituals,
  usePlantGrowth,
  useRestCalendar,
  useRestPrescription,
  RITUAL_CATEGORY_META,
  GROWTH_PHASE_META,
  FATIGUE_LEVEL_META,
  PRESET_RITUALS,
  type RitualCategory,
  type RestRitual,
  type FatigueLevel,
} from '../modules/rest/rest-rituals'
import EmptyState from '../components/EmptyState.vue'

const rituals = useRestRituals()
const plantGrowth = usePlantGrowth()
const restCalendar = useRestCalendar()
const restPrescription = useRestPrescription()

// 加载休憩记录
function loadBreakRecords(): BreakRecord[] {
  try {
    const saved = storage.getKV<string>('rest:break_records', '[]')
    return JSON.parse(saved)
  } catch { return [] }
}

onMounted(() => {
  rituals.loadRituals()
})

// ---- 分类导航 ----
const activeCategory = ref<RitualCategory>('work-break')
const activeRitual = ref<RestRitual | null>(null)
const executingStep = ref(-1)

const filteredRituals = computed(() => {
  return rituals.getRitualsByCategory(activeCategory.value)
})

function selectRitual(ritual: RestRitual) {
  activeRitual.value = ritual
  executingStep.value = -1
}

async function executeRitual() {
  if (!activeRitual.value) return
  rituals.executeRitual(activeRitual.value.id)

  // 动画模拟步骤执行
  const steps = activeRitual.value.steps
  for (let i = 0; i < steps.length; i++) {
    executingStep.value = i
    await new Promise(r => setTimeout(r, 800))
  }
  executingStep.value = steps.length
}

// ---- 植物花园 ----
const plants = computed(() => plantGrowth.plantOverview.value)

function getPlantEmoji(plant: { emoji: string }): string {
  return plant.emoji || '🌱'
}

function getPlantColor(plant: { phase: string }): string {
  return GROWTH_PHASE_META[plant.phase as keyof typeof GROWTH_PHASE_META]?.color || '#90EE90'
}

function getPhaseLabel(phase: string): string {
  return GROWTH_PHASE_META[phase as keyof typeof GROWTH_PHASE_META]?.label || phase
}

// ---- 日历 ----
// ⚠️ 日历「今天」按本地日历日（与 rest-rituals 落库日键同基）
const today = getLocalDateKey()
const weekDays = ['日', '一', '二', '三', '四', '五', '六']

const calendar = computed(() => {
  const now = new Date()
  const records = loadBreakRecords()
  return restCalendar.generateCalendar(now.getFullYear(), now.getMonth() + 1, records)
})

// ---- 疲劳评估 ----
const currentFatigue = ref<FatigueLevel>('normal')
const prescription = computed(() => {
  return restPrescription.generatePrescription(
    currentFatigue.value,
    PRESET_RITUALS,
    DEFAULT_PRACTICES as RestPractice[],
  )
})

// ---- 工具函数 ----
function soundscapeLabel(soundscape: string): string {
  const map: Record<string, string> = {
    birds: '鸟鸣', rain: '雨声', night: '夜晚', silence: '静默',
    nature: '自然', music: '音乐',
  }
  return map[soundscape] || soundscape
}
</script>

<style scoped>
/* ---- 仪式分类 ---- */
.ritual-categories {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.ritual-cat-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  letter-spacing: 0.5px;
}

.ritual-cat-btn:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  color: var(--text-primary);
}

.ritual-cat-btn--active {
  background: rgba(var(--success-rgb), .1);
  border-color: rgba(var(--success-rgb), .25);
  color: var(--accent-text);
}

.rcb-icon {
  font-size: var(--hf-icon-sm);
  line-height: 1;
}

.rcb-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
}

/* ---- 仪式列表 ---- */
.ritual-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ritual-card {
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.ritual-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.ritual-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-color: var(--card-hover-border);
}

.ritual-card--active {
  border-color: rgba(122, 184, 122, 0.25);
  background: rgba(122, 184, 122, 0.06);
}

.rc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}

.rc-name {
  font-size: var(--hf-f-base);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.rc-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: rgba(122, 184, 122, 0.08);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
}

.rc-desc {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.4;
}

.rc-meta {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-xs);
}

.rc-duration {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.rc-recovery {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

.rc-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.rc-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  background: rgba(122, 184, 122, 0.06);
  border: 1px solid rgba(122, 184, 122, 0.1);
  border-radius: var(--hf-r-hair);
  color: var(--text-secondary);
}

/* ---- 仪式步骤可视化 ---- */
.ritual-execute-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  margin-left: var(--hf-s-md);
  padding: var(--hf-s-xs) var(--hf-s-md);
  background: rgba(var(--success-rgb), .15);
  border: 1px solid rgba(var(--success-rgb), .25);
  border-radius: var(--hf-r-xs);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  letter-spacing: 0.5px;

  min-height: var(--hf-ctrl-mini);
}

.ritual-execute-btn:hover {
  background: rgba(var(--success-rgb), .25);
  border-color: rgba(var(--success-rgb), .4);
}

.ritual-steps {
  display: flex;
  flex-direction: column;
}

.ritual-step {
  display: flex;
  gap: var(--hf-s-md);
  padding: var(--hf-s-xs) 0;
}

.rs-connector {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 14px;
  flex-shrink: 0;
}

.rs-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--card-border);
  border: 2px solid var(--card-border);
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  margin-top: var(--hf-s-xs);
}

.ritual-step--active .rs-dot {
  background: var(--accent);
  border-color: var(--accent);
  box-shadow: 0 0 8px rgba(122, 184, 122, 0.3);
}

.ritual-step--done .rs-dot {
  background: var(--accent);
  border-color: var(--accent);
}

.rs-line {
  flex: 1;
  width: 2px;
  min-height: 28px;
  background: var(--card-border);
  transition: background var(--hf-motion-xl) var(--hf-ease-base);
}

.ritual-step--done .rs-line {
  background: rgba(122, 184, 122, 0.3);
}

.rs-content {
  flex: 1;
  padding: var(--hf-s-xs) 0 var(--hf-s-md);
}

.rs-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}

.rs-order {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  background: var(--card-bg);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
}

.rs-duration {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.rs-action {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  letter-spacing: 0.5px;
  display: block;
  margin-bottom: var(--hf-s-xxs);
}

.ritual-step--active .rs-action {
  color: var(--accent-text);
}

.rs-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.4;
}

.rs-soundscape {
  display: inline-block;
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  opacity: 0.7;
}

/* ---- 植物花园 ---- */
.ritual-garden {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.garden-plant {
  padding: var(--hf-s-lg) var(--hf-s-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  text-align: center;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.garden-plant:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.garden-plant--blooming {
  border-color: rgba(255, 105, 180, 0.2);
  background: rgba(255, 105, 180, 0.03);
}

.gp-visual {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.gp-emoji {
  font-size: var(--hf-icon-xl);
  line-height: 1;
}

.gp-progress-track {
  width: 100%;
  height: 4px;
  background: rgba(122, 184, 122, 0.1);
  border-radius: var(--hf-r-hair);
  overflow: hidden;
}

.gp-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.gp-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.gp-name {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.gp-phase {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}


/* ---- 日历 ---- */
.cal-month {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-left: var(--hf-s-sm);
  font-weight: var(--hf-fw-light);
}

.ritual-calendar {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-lg);
}

.cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  margin-bottom: var(--hf-s-sm);
}

.cal-weekday {
  text-align: center;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  padding: var(--hf-s-xs) 0;
}

.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xxs);
}

.cal-day {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.cal-day--rest {
  background: rgba(122, 184, 122, 0.08);
}

.cal-day--streak {
  background: rgba(122, 184, 122, 0.15);
  border: 1px solid rgba(122, 184, 122, 0.2);
}

.cal-day--today {
  color: var(--accent-text);
  font-weight: var(--hf-fw-medium);
}

.cal-day-num {
  font-size: var(--hf-f-xs);
}

.cal-day-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
}

.cal-legend {
  display: flex;
  gap: var(--hf-s-lg);
  margin-top: var(--hf-s-md);
  justify-content: center;
}

.cal-legend-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.cal-legend-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--hf-r-hair);
}

.cal-legend-dot--rest {
  background: rgba(122, 184, 122, 0.3);
}

.cal-legend-dot--streak {
  background: rgba(122, 184, 122, 0.5);
  border: 1px solid rgba(122, 184, 122, 0.4);
}


/* ---- 疲劳评估 ---- */
.ritual-fatigue {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.rf-levels {
  display: flex;
  gap: var(--hf-s-xs);
}

.rf-level-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.rf-level-btn:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.rf-level-btn--active {
  background: color-mix(in srgb, var(--fatigue-color) 10%, transparent);
  border-color: color-mix(in srgb, var(--fatigue-color) 30%, transparent);
  color: var(--fatigue-color);
}

.rfl-icon {
  font-size: var(--hf-icon-sm);
  line-height: 1;
}

.rfl-label {
  font-size: var(--hf-f-micro);
  letter-spacing: 0.5px;
}

.rf-prescription {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-lg);
}

.rfp-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.rfp-icon {
  font-size: var(--hf-icon-sm);
}

.rfp-title {
  font-size: var(--hf-f-base);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.rfp-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rfp-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px solid var(--card-border);
}

.rfp-item:last-child {
  border-bottom: none;
}

.rfp-item-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.rfp-item-value {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.rfp-cautions {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  background: rgba(232, 160, 64, 0.06);
  border: 1px solid rgba(232, 160, 64, 0.12);
  border-radius: var(--hf-r-xs);
}

.rfp-cautions-label {
  font-size: var(--hf-f-xs);
  color: #e8a040;
  display: block;
  margin-bottom: var(--hf-s-xs);
}

.rfp-cautions-list {
  margin: 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .ritual-garden {
    grid-template-columns: repeat(2, 1fr);
  }

  .rf-levels {
    flex-wrap: wrap;
  }

  .rf-level-btn {
    flex: 0 0 auto;
    min-width: 60px;
}
}
</style>