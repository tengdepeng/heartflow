<template>
  <div class="bathroom" :style="ambientStyle">
    <!-- 氛围背景 -->
    <div class="bathroom-atmos">
      <div class="atmos-water-glow"></div>
      <div class="atmos-steam-layer"></div>
    </div>

    <div class="bathroom-content">
      <!-- 头部 -->
      <header class="bathroom-header">
        <div class="header-ornament">
          <span class="orn-line"></span>
          <span class="orn-wave">&#8767;</span>
          <span class="orn-line"></span>
        </div>
        <h1 class="bathroom-title">浴室</h1>
        <p class="bathroom-subtitle">水汽氤氲 · 身心涤荡</p>
      </header>

      <!-- 镜面雾气交互 -->
      <section class="mirror-section">
        <div
          class="mirror"
          @mouseenter="mirrorFogged = true"
          @mouseleave="mirrorFogged = false"
        >
          <div class="mirror-frame"></div>
          <div class="mirror-surface">
            <!-- 雾气层 -->
            <div class="mirror-fog" :class="{ 'mirror-fog--clear': !mirrorFogged }">
              <div class="fog-particles">
                <span v-for="i in 12" :key="i" class="fog-particle" :style="fogParticleStyle(i)"></span>
              </div>
            </div>
            <!-- 镜面后文字 -->
            <div class="mirror-notes" :class="{ 'mirror-notes--visible': !mirrorFogged }">
              <div class="mirror-notes-inner">
                <p
                  v-for="(note, idx) in hiddenNotes"
                  :key="idx"
                  class="mirror-note"
                >{{ note }}</p>
              </div>
              <div class="mirror-notes-hint">— 鼠标划过镜面可见 —</div>
            </div>
          </div>
        </div>
      </section>

      <!-- 放松记录 -->
      <section class="relax-panel">
        <h2 class="panel-title">放松记录</h2>
        <div class="relax-list">
          <div
            v-for="(record, idx) in relaxRecords"
            :key="idx"
            class="relax-item"
          >
            <span class="relax-icon">{{ record.icon }}</span>
            <div class="relax-info">
              <span class="relax-type">{{ record.type }}</span>
              <span class="relax-time">{{ record.time }}</span>
            </div>
            <span class="relax-duration">{{ record.duration }}</span>
            <button
              class="relax-remove"
              title="删除该记录"
              @click="removeRelax(idx)"
            >×</button>
          </div>
          <div v-if="relaxRecords.length === 0" class="relax-empty">
            暂无放松记录，让热水冲刷疲惫吧
          </div>
        </div>

        <!-- 新增放松记录 -->
        <div class="relax-add">
          <div class="relax-add-presets">
            <button
              v-for="preset in relaxPresets"
              :key="preset"
              class="relax-preset"
              :class="{ 'relax-preset--active': newRelaxType === preset }"
              @click="newRelaxType = preset"
            >{{ preset }}</button>
          </div>
          <div class="relax-add-row">
            <div class="relax-add-field">
              <label class="relax-add-label">时长</label>
              <input
                v-model.number="newRelaxDuration"
                class="relax-add-input"
                type="number"
                min="1"
                max="180"
              />
              <span class="relax-add-unit">分钟</span>
            </div>
            <button class="relax-add-btn" @click="addRelax">
              记录一次放松
            </button>
          </div>
        </div>

        <p class="relax-total">累计放松 <b>{{ totalRelaxMinutes }}</b> 分钟 · 让水汽带走疲惫</p>
      </section>

      <!-- 身体护理习惯追踪 -->
      <section class="care-panel">
        <h2 class="panel-title">身体护理习惯</h2>
        <div class="care-grid">
          <div
            v-for="(habit, idx) in careHabits"
            :key="idx"
            class="care-card"
            :class="{ 'care-card--done': habit.done }"
            role="checkbox"
            :aria-checked="habit.done"
            tabindex="0"
            @click="toggleHabit(idx)"
            @keydown.enter.self.prevent="toggleHabit(idx)"
            @keydown.space.self.prevent="toggleHabit(idx)"
          >
            <span class="care-icon">{{ habit.icon }}</span>
            <span class="care-label">{{ habit.label }}</span>
            <span class="care-check">{{ habit.done ? '&#10003;' : '&#9675;' }}</span>
          </div>
        </div>
        <div class="care-progress">
          <div class="care-progress-track">
            <div
              class="care-progress-fill"
              :style="{ width: careProgressPercent + '%' }"
            ></div>
          </div>
          <span class="care-progress-text">{{ doneCount }} / {{ careHabits.length }}</span>
        </div>
      </section>

      <!-- 导航按钮 -->
      <section class="navigation-panel">
        <button class="nav-btn" @click="emit('navigate', 'bedroom')">
          <span class="nav-btn-icon">&#x1F6AA;</span>
          <span class="nav-btn-label">回到卧室</span>
        </button>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { storage } from '../../engine/storage'

const emit = defineEmits<{
  (e: 'navigate', roomId: string): void
}>()

// ---- KV 前缀 ----
const KV_PREFIX = 'hf:home:bath'

// ---- 镜面雾气交互 ----
const mirrorFogged = ref(true)

const hiddenNotes = ref<string[]>([
  '今天也要好好对待自己',
  '水知道答案，心知道方向',
  '每一次呼吸都是重生',
])

function fogParticleStyle(i: number) {
  const left = ((i * 37 + 13) % 100)
  const top = ((i * 23 + 7) % 100)
  const delay = (i * 0.7) % 3
  const size = 4 + (i % 6)
  return {
    left: `${left}%`,
    top: `${top}%`,
    animationDelay: `${delay}s`,
    width: `${size}px`,
    height: `${size}px`,
  }
}

// ---- 放松记录 ----
interface RelaxRecord {
  icon: string
  type: string
  time: string
  duration: string
}

const relaxRecords = ref<RelaxRecord[]>([])

const newRelaxType = ref('泡澡')
const newRelaxDuration = ref(20)
const relaxPresets = ['泡澡', '淋浴', '冥想', '拉伸', '蒸汽']

function addRelax() {
  const record: RelaxRecord = {
    icon: '🛁',
    type: newRelaxType.value.trim() || '放松',
    time: new Date().toISOString().slice(11, 16),
    duration: `${newRelaxDuration.value} 分钟`,
  }
  relaxRecords.value = [record, ...relaxRecords.value].slice(0, 20)
  storage.setKV(`${KV_PREFIX}:relaxRecords`, relaxRecords.value)
}

function removeRelax(index: number) {
  relaxRecords.value.splice(index, 1)
  storage.setKV(`${KV_PREFIX}:relaxRecords`, relaxRecords.value)
}

function loadRelaxRecords() {
  const saved = storage.getKV<RelaxRecord[] | null>(`${KV_PREFIX}:relaxRecords`, null)
  if (saved && Array.isArray(saved)) {
    relaxRecords.value = saved
  }
}

// ---- 身体护理习惯 ----
interface CareHabit {
  icon: string
  label: string
  done: boolean
}

const careHabits = ref<CareHabit[]>([
  { icon: '&#x1F9F6;', label: '面部清洁', done: false },
  { icon: '&#x1F9F4;', label: '牙齿护理', done: false },
  { icon: '&#x1F9F5;', label: '头发护理', done: false },
  { icon: '&#x1F9D6;', label: '身体保湿', done: false },
  { icon: '&#x1F9DC;', label: '泡脚放松', done: false },
  { icon: '&#x1F9CA;', label: '肩颈拉伸', done: false },
])

const doneCount = computed(() => careHabits.value.filter((h) => h.done).length)

const careProgressPercent = computed(() => {
  if (careHabits.value.length === 0) return 0
  return Math.round((doneCount.value / careHabits.value.length) * 100)
})

function toggleHabit(index: number) {
  careHabits.value[index].done = !careHabits.value[index].done
  saveCareHabits()
}

function loadCareHabits() {
  const saved = storage.getKV<CareHabit[] | null>(`${KV_PREFIX}:careHabits`, null)
  if (saved && Array.isArray(saved)) {
    careHabits.value = saved
  }
}

function saveCareHabits() {
  storage.setKV(`${KV_PREFIX}:careHabits`, careHabits.value)
}

// ---- 累计放松时长（真实数据联动）----
const totalRelaxMinutes = computed(() => {
  return relaxRecords.value.reduce((acc, r) => {
    const m = /(\d+)/.exec(r.duration)
    return acc + (m ? Number(m[1]) : 0)
  }, 0)
})

// ---- 氛围光色 ----
const ambientStyle = computed(() => ({
  '--ambient-color': '#c8e8f0',
  '--ambient-opacity': 0.15,
}))

// ---- 初始化 ----
onMounted(() => {
  loadRelaxRecords()
  loadCareHabits()
})
</script>

<style scoped>
/* ============================================================
   浴室 · 深夜食堂暖琥珀主题
   深色背景 + 水雾蓝 5000K (#c8e8f0) 氛围光
   ============================================================ */

.bathroom {
  position: relative;
  min-height: 100%;
  background: transparent;
  color: var(--text-disabled);
  overflow: hidden;
  font-family: var(--font-body-zh);
}

/* ---- 氛围背景 ---- */
.bathroom-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.atmos-water-glow {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(
      ellipse 60% 40% at 50% 60%,
      rgba(200, 232, 240, 0.10) 0%,
      transparent 65%
    ),
    radial-gradient(
      ellipse 40% 30% at 30% 40%,
      rgba(200, 232, 240, 0.06) 0%,
      transparent 55%
    ),
    radial-gradient(
      ellipse 40% 30% at 70% 40%,
      rgba(200, 232, 240, 0.04) 0%,
      transparent 55%
    );
  animation: water-breathe 6s var(--hf-ease-in-out) infinite;
}

.atmos-steam-layer {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 180px;
  background: linear-gradient(
    180deg,
    rgba(200, 232, 240, 0.03) 0%,
    transparent 100%
  );
}

@keyframes water-breathe {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
}

/* ---- 主内容区 ---- */
.bathroom-content {
  position: relative;
  z-index: var(--hf-z-raised);
  max-width: 640px;
  margin: 0 auto;
  padding: var(--hf-s-5xl) var(--hf-s-2xl) 100px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-3xl);
}

/* ---- 内部区块入场错位动画 ---- */
.bathroom-content > * {
  animation: bathroom-rise calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) both;
}
.bathroom-content > *:nth-child(1) { animation-delay: calc(var(--hf-motion-xs) - 60ms); }
.bathroom-content > *:nth-child(2) { animation-delay: var(--hf-motion-xs); }
.bathroom-content > *:nth-child(3) { animation-delay: calc(var(--hf-motion-sm) + 10ms); }
.bathroom-content > *:nth-child(4) { animation-delay: calc(var(--hf-motion-lg) - 30ms); }
.bathroom-content > *:nth-child(5) { animation-delay: calc(var(--hf-motion-xl) - 20ms); }

@keyframes bathroom-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .bathroom-content > * { animation: none; }
}

/* ---- 头部 ---- */
.bathroom-header {
  text-align: center;
}

.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.orn-line {
  display: block;
  width: 48px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(200, 232, 240, 0.2),
    transparent
  );
}

.orn-wave {
  font-size: var(--hf-f-md);
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.4);
  letter-spacing: 2px;
}

.bathroom-title {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
  font-family: var(--font-heading-zh);
  letter-spacing: 3px;
  color: var(--text-disabled);
  margin: 0 0 var(--hf-s-sm);
}

.bathroom-subtitle {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.52);
  margin: 0;
  letter-spacing: 1px;
}

/* ---- 通用面板标题 ---- */
.panel-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.55);
  margin: 0 0 var(--hf-s-md);
  letter-spacing: 1.5px;
  text-transform: uppercase;
}

/* ---- 镜面雾气交互 ---- */
.mirror-section {
  display: flex;
  justify-content: center;
  padding: var(--hf-s-xl) 0;
}

.mirror {
  position: relative;
  width: 320px;
  height: 220px;
  cursor: pointer;
}

.mirror-frame {
  position: absolute;
  inset: 0;
  border-radius: var(--hf-r-lg);
  border: 2px solid rgba(200, 232, 240, 0.15);
  background: var(--hf-overlay-black-9);
  box-shadow:
    0 0 30px rgba(200, 232, 240, 0.04),
    inset 0 0 40px rgba(200, 232, 240, 0.02);
}

.mirror-surface {
  position: absolute;
  inset: 6px;
  border-radius: var(--hf-r-md);
  overflow: hidden;
  background: linear-gradient(
    135deg,
    rgba(200, 232, 240, 0.04) 0%,
    rgba(200, 232, 240, 0.01) 100%
  );
}

/* 雾气层 */
.mirror-fog {
  position: absolute;
  inset: 0;
  z-index: calc(var(--hf-z-raised) + 1);
  transition: opacity calc(var(--hf-motion-3xl) + 200ms) var(--hf-ease-base);
}

.mirror-fog--clear {
  opacity: 0;
}

.fog-particles {
  position: absolute;
  inset: 0;
}

.fog-particle {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(200, 232, 240, 0.15) 0%,
    transparent 70%
  );
  animation: fog-drift 4s var(--hf-ease-in-out) infinite;
}

@keyframes fog-drift {
  0%, 100% {
    transform: translate(0, 0) scale(1);
    opacity: 0.3;
  }
  25% {
    transform: translate(4px, -3px) scale(1.15);
    opacity: 0.5;
  }
  50% {
    transform: translate(-2px, -6px) scale(0.9);
    opacity: 0.4;
  }
  75% {
    transform: translate(3px, -2px) scale(1.1);
    opacity: 0.5;
  }
}

/* 镜面后文字 */
.mirror-notes {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl);
  opacity: 0;
  transition: opacity calc(var(--hf-motion-3xl) + 200ms) var(--hf-ease-base);
}

.mirror-notes--visible {
  opacity: 1;
}

.mirror-notes-inner {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.mirror-note {
  margin: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.7);
  text-align: center;
  letter-spacing: 0.5px;
  font-style: italic;
}

.mirror-notes-hint {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.4);
  letter-spacing: 1px;
  margin-top: var(--hf-s-xs);
}

/* ---- 放松记录面板 ---- */
.relax-panel {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid rgba(var(--accent-rgb), .06);
  backdrop-filter: blur(8px);
}

.relax-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.relax-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(200, 232, 240, 0.04);
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.relax-item:hover {
  background: var(--hf-overlay-black-9);
  border-color: rgba(200, 232, 240, 0.08);
}

.relax-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  flex-shrink: 0;
}

.relax-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
}

.relax-type {
  font-size: var(--hf-f-sm);
  color: #c8e8f0;
  letter-spacing: 0.3px;
}

.relax-time {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.5);
  letter-spacing: 0.3px;
}

.relax-duration {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.5);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.relax-empty {
  padding: var(--hf-s-2xl) 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.4);
  letter-spacing: 0.5px;
}

.relax-remove {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid rgba(200, 232, 240, 0.12);
  background: var(--hf-overlay-black-8);
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.4);
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  display: flex;
  align-items: center;
  justify-content: center;

  min-height: 24px;
  min-width: 24px;
}

.relax-remove:hover {
  color: #c8e8f0;
  border-color: rgba(200, 232, 240, 0.3);
  background: rgba(200, 232, 240, 0.06);
}

/* 新增放松记录 */
.relax-add {
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px solid rgba(200, 232, 240, 0.06);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.relax-add-presets {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.relax-preset {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(200, 232, 240, 0.1);
  background: var(--hf-overlay-black-7);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.5);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
}

.relax-preset:hover {
  color: #c8e8f0;
  border-color: rgba(200, 232, 240, 0.2);
}

.relax-preset--active {
  color: #0f0e0d;
  background: #c8e8f0;
  border-color: #c8e8f0;
}

.relax-add-row {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-md);
}

.relax-add-field {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.relax-add-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.55);
  letter-spacing: 0.5px;
}

.relax-add-input {
  width: 60px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(200, 232, 240, 0.12);
  background: var(--hf-overlay-black-8);
  color: #c8e8f0;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.relax-add-input:focus {
  outline: none;
  border-color: rgba(200, 232, 240, 0.3);
}

.relax-add-unit {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.55);
}

.relax-add-btn {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), .15);
  background: rgba(var(--accent-rgb), .06);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
}

.relax-add-btn:hover {
  background: rgba(var(--accent-rgb), .12);
  border-color: rgba(var(--accent-rgb), .28);
}

.relax-add-btn:active {
  transform: translateY(1px);
}

/* ---- 累计放松提示 ---- */
.relax-total {
  margin: var(--hf-s-md) 0 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.5);
}

.relax-total b {
  color: #c8e8f0;
  font-weight: var(--hf-fw-semibold);
  font-variant-numeric: tabular-nums;
}

/* ---- 身体护理习惯追踪 ---- */
.care-panel {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid rgba(var(--accent-rgb), .06);
  backdrop-filter: blur(8px);
}

.care-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.care-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), .04);
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
  color: var(--text-disabled);
}

.care-card:hover {
  background: var(--hf-overlay-black-9);
  border-color: rgba(var(--accent-rgb), .1);
  transform: translateY(-1px);
}

.care-card--done {
  border-color: rgba(200, 232, 240, 0.15);
  background: rgba(200, 232, 240, 0.04);
}

.care-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.care-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.5);
  letter-spacing: 0.3px;
  text-align: center;
}

.care-card--done .care-label {
  color: #c8e8f0;
}

.care-check {
  font-size: var(--hf-f-base);
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.15);
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.care-card--done .care-check {
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.6);
}

/* 进度条 */
.care-progress {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.care-progress-track {
  flex: 1;
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: rgba(200, 232, 240, 0.06);
  overflow: hidden;
}

.care-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(
    90deg,
    rgba(200, 232, 240, 0.3) 0%,
    #c8e8f0 100%
  );
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.care-progress-text {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-200-232-240-rgb), 0.55);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

/* ---- 导航面板 ---- */
.navigation-panel {
  display: flex;
  justify-content: center;
  padding: var(--hf-s-sm) 0;
}

.nav-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-3xl);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), .1);
  background: var(--hf-overlay-black-7);
  color: var(--text-disabled);
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
  backdrop-filter: blur(8px);
}

.nav-btn:hover {
  background: rgba(var(--accent-rgb), .06);
  border-color: rgba(var(--accent-rgb), .2);
  transform: translateY(-2px);
  box-shadow: 0 4px 20px rgba(200, 232, 240, 0.03);
}

.nav-btn:active {
  transform: translateY(0);
}

.nav-btn-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.nav-btn-label {
  font-size: var(--hf-f-base);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-gray-224-224-224-rgb), 0.6);
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.nav-btn:hover .nav-btn-label {
  color: var(--accent-text);
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .bathroom-content {
    padding: var(--hf-s-3xl) var(--hf-s-lg) 80px;
    gap: var(--hf-s-2xl);
  }

  .bathroom-title {
    font-size: var(--hf-f-xl);
  }

  .mirror {
    width: 260px;
    height: 180px;
  }

  .mirror-note {
    font-size: var(--hf-f-xs);
  }

  .care-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: var(--hf-s-sm);
  }

  .care-card {
    padding: var(--hf-s-md) var(--hf-s-sm);
  }

  .care-icon {
    font-size: var(--hf-icon-sm);
  }

  .care-label {
    font-size: var(--hf-f-micro);
  }

  .relax-item {
    padding: var(--hf-s-sm) var(--hf-s-md);
  }

  .nav-btn {
    padding: var(--hf-s-md) var(--hf-s-2xl);
  }
}

@media (max-width: 400px) {
  .care-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .mirror {
    width: 100%;
    max-width: 240px;
    height: 160px;
  }
}
</style>