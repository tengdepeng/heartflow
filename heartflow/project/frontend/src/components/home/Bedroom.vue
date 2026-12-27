<template>
  <div class="bedroom" :style="nightLightStyle">
    <!-- 氛围背景 -->
    <div class="bedroom-atmos">
      <div class="atmos-ambient-glow" :style="{ opacity: brightness / 100 }"></div>
      <div class="atmos-ceiling-gradient"></div>
    </div>

    <!-- 主内容区 -->
    <div class="bedroom-content">
      <!-- 头部 -->
      <header class="bedroom-header">
        <div class="header-ornament">
          <span class="orn-line"></span>
          <span class="orn-moon">&#9790;</span>
          <span class="orn-line"></span>
        </div>
        <h1 class="bedroom-title">卧室</h1>
        <p class="bedroom-subtitle">安眠与休憩的私密空间</p>
      </header>

      <!-- 睡眠数据面板 -->
      <section class="sleep-panel">
        <h2 class="panel-title">睡眠概况 · 近 7 日</h2>
        <div v-if="sleepStats.hasData" class="sleep-grid">
          <div class="sleep-card">
            <span class="sleep-value">{{ sleepStats.duration }}</span>
            <span class="sleep-unit">小时</span>
            <span class="sleep-label">平均时长</span>
          </div>
          <div class="sleep-card">
            <span class="sleep-value">{{ sleepStats.quality }}</span>
            <span class="sleep-unit">/ 5</span>
            <span class="sleep-label">睡眠质量</span>
          </div>
          <div class="sleep-card">
            <span class="sleep-value">{{ sleepStats.deepSleep }}</span>
            <span class="sleep-unit">%</span>
            <span class="sleep-label">深睡占比</span>
          </div>
          <div class="sleep-card">
            <span class="sleep-value">{{ sleepStats.bedtime }}</span>
            <span class="sleep-unit"></span>
            <span class="sleep-label">最近就寝</span>
          </div>
        </div>
        <div v-else class="sleep-empty">
          <p>还没有睡眠记录。身体温室里的睡眠数据会在这里汇聚成你的安眠画像。</p>
        </div>
        <button class="sleep-record-btn" @click="showRecordForm = !showRecordForm">
          {{ showRecordForm ? '收起' : '记录昨夜睡眠' }}
        </button>

        <!-- 记录睡眠表单 -->
        <div v-if="showRecordForm" class="sleep-form">
          <div class="form-row">
            <label class="form-label">入睡</label>
            <input type="time" v-model="sleepTime" class="form-input" />
          </div>
          <div class="form-row">
            <label class="form-label">起床</label>
            <input type="time" v-model="wakeTime" class="form-input" />
          </div>
          <div class="form-row">
            <label class="form-label">质量 {{ sleepQuality }} / 5</label>
            <input
              type="range"
              min="1"
              max="5"
              step="1"
              v-model.number="sleepQuality"
              class="form-range"
            />
          </div>
          <div class="form-row">
            <label class="form-label">梦境</label>
            <input
              type="text"
              v-model="dreamNote"
              maxlength="60"
              placeholder="可选 · 记下今夜的梦"
              class="form-input"
            />
          </div>
          <button class="sleep-submit" @click="submitSleep">保存睡眠</button>
        </div>
      </section>

      <!-- 最近梦境（真实数据联动） -->
      <section v-if="latestDream" class="dream-section">
        <h2 class="panel-title">最近梦境</h2>
        <div class="dream-card">
          <span class="dream-quote">“</span>
          <p class="dream-text">{{ latestDream }}</p>
          <span class="dream-foot">— 来自昨夜的睡眠记录</span>
        </div>
      </section>

      <!-- 功能入口 -->
      <section class="action-panel">
        <!-- 梦乡小筑 -->
        <button class="action-btn dream-btn" @click="goDreamNook">
          <span class="action-icon">&#x1F319;</span>
          <span class="action-info">
            <span class="action-label">梦乡小筑</span>
            <span class="action-desc">进入梦境记录与探索</span>
          </span>
          <span class="action-arrow">&rarr;</span>
        </button>

        <!-- 夜灯控制 -->
        <div class="nightlight-control">
          <div class="nightlight-header">
            <span class="nightlight-icon">&#x1F4A1;</span>
            <span class="nightlight-label">夜灯</span>
            <span class="nightlight-value">{{ brightness }}%</span>
          </div>
          <div class="nightlight-slider-track">
            <input
              type="range"
              class="nightlight-slider"
              min="0"
              max="100"
              v-model.number="brightness"
              @input="onBrightnessChange"
              aria-label="夜灯亮度调节"
            />
            <div class="slider-fill" :style="{ width: brightness + '%' }"></div>
          </div>
          <div class="nightlight-footer">
            <span class="nightlight-temp">柔和琥珀 2200K</span>
            <span class="nightlight-color-swatch" :style="{ background: '#f0d6b0' }"></span>
          </div>
        </div>
      </section>

      <!-- 导航按钮 -->
      <section class="navigation-panel">
        <h2 class="panel-title">前往其他房间</h2>
        <div class="nav-buttons">
          <button
            class="nav-btn"
            @click="emit('navigate', 'bathroom')"
          >
            <span class="nav-btn-icon">&#x1F6C1;</span>
            <span class="nav-btn-label">走向浴室</span>
          </button>
          <button
            class="nav-btn"
            @click="emit('navigate', 'wardrobe')"
          >
            <span class="nav-btn-icon">&#x1F454;</span>
            <span class="nav-btn-label">走向衣帽间</span>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { storage } from '../../engine/storage'
import { useBodyGreenhouse } from '../../modules/body'

const emit = defineEmits<{
  (e: 'navigate', roomId: string): void
}>()

// ---- 夜灯亮度（房间本地偏好，保留）----
const brightness = ref(30)

// ---- 睡眠数据（接通 Body 温室真实记录）----
const greenhouse = useBodyGreenhouse()

const sleepStats = computed(() => {
  const recs = greenhouse.sleepRecords.value
  if (recs.length === 0) {
    return { hasData: false, duration: '--', quality: '--', deepSleep: '--', bedtime: '--', count: 0 }
  }
  const avgMin = greenhouse.getSleepAvg7d()
  const quality = greenhouse.getSleepQualityAvg7d()
  const withDeep = recs.filter((r) => typeof r.deepSleep === 'number' && r.duration > 0)
  const deepPct =
    withDeep.length > 0
      ? Math.round(
          withDeep.reduce((s, r) => s + ((r.deepSleep as number) / r.duration) * 100, 0) /
            withDeep.length,
        )
      : null
  const sorted = [...recs].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  )
  const latest = sorted[0]
  return {
    hasData: true,
    duration: avgMin > 0 ? (avgMin / 60).toFixed(1) : '--',
    quality: quality > 0 ? quality.toFixed(1) : '--',
    deepSleep: deepPct !== null ? String(deepPct) : '--',
    bedtime: latest.sleepAt ? formatClock(latest.sleepAt) : '--',
    count: recs.length,
  }
})

function formatClock(iso: string): string {
  const t = iso.includes('T') ? iso.slice(11, 16) : iso
  return t || '--'
}

// ---- 记录睡眠（真实持久化到 Body 温室）----
const showRecordForm = ref(false)
const sleepTime = ref('23:00')
const wakeTime = ref('07:00')
const sleepQuality = ref(4)
const dreamNote = ref('')

function buildIso(time: string, nextDay = false): string {
  const now = new Date()
  const [h, m] = time.split(':').map(Number)
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0)
  if (nextDay) d.setDate(d.getDate() + 1)
  return d.toISOString()
}

function submitSleep() {
  const sleepAt = buildIso(sleepTime.value)
  const wakeAt = wakeTime.value <= sleepTime.value ? buildIso(wakeTime.value, true) : buildIso(wakeTime.value)
  greenhouse.addSleep(sleepAt, wakeAt, sleepQuality.value, dreamNote.value.trim() || undefined)
  showRecordForm.value = false
  dreamNote.value = ''
}

// ---- 最近梦境（真实数据联动）----
const latestDream = computed(() => {
  const recs = [...greenhouse.sleepRecords.value]
    .filter((r) => r.dreamNote && r.dreamNote.trim().length > 0)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  return recs.length > 0 ? recs[0].dreamNote!.trim() : null
})

// ---- 夜灯亮度持久化 ----
function loadBrightness() {
  const saved = storage.getKV('hf:home:bedroom:nightLightBrightness', null)
  if (saved !== null) brightness.value = Number(saved)
}

function saveBrightness() {
  storage.setKV('hf:home:bedroom:nightLightBrightness', brightness.value)
}

function onBrightnessChange() {
  saveBrightness()
}

// ---- 氛围光色计算 ----
const nightLightStyle = computed(() => ({
  '--ambient-color': '#f0d6b0',
  '--ambient-opacity': brightness.value / 100,
}))

// ---- 导航 ----
function goDreamNook() {
  // 走父级房间导航（hash 路由），避免 location.href 绕过 SPA 路由导致落空
  emit('navigate', 'dream-nook')
}

// ---- 初始化 ----
onMounted(() => {
  loadBrightness()
})
</script>

<style scoped>
/* ============================================================
   卧室 · 深夜食堂暖琥珀主题
   深色背景 + 暖琥珀强调色 var(--amber-100) (2200K)
   ============================================================ */

.bedroom {
  position: relative;
  min-height: 100%;
  background: transparent;
  color: var(--text-primary);
  overflow: hidden;
  font-family: var(--font-body-zh);
}

/* ---- 氛围背景 ---- */
.bedroom-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.atmos-ambient-glow {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(
      ellipse 60% 40% at 50% 70%,
      rgba(240, 213, 176, 0.15) 0%,
      transparent 70%
    ),
    radial-gradient(
      ellipse 40% 30% at 30% 50%,
      rgba(240, 213, 176, 0.08) 0%,
      transparent 60%
    ),
    radial-gradient(
      ellipse 40% 30% at 70% 50%,
      rgba(240, 213, 176, 0.06) 0%,
      transparent 60%
    );
  transition: opacity var(--hf-motion-3xl) var(--hf-ease-base);
}

.atmos-ceiling-gradient {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 200px;
  background: linear-gradient(
    180deg,
    rgba(240, 213, 176, 0.04) 0%,
    transparent 100%
  );
}

/* ---- 主内容区 ---- */
.bedroom-content {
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
.bedroom-content > * {
  animation: bedroom-rise calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) both;
}
.bedroom-content > *:nth-child(1) { animation-delay: calc(var(--hf-motion-xs) - 60ms); }
.bedroom-content > *:nth-child(2) { animation-delay: var(--hf-motion-xs); }
.bedroom-content > *:nth-child(3) { animation-delay: calc(var(--hf-motion-sm) + 10ms); }
.bedroom-content > *:nth-child(4) { animation-delay: calc(var(--hf-motion-lg) - 30ms); }
.bedroom-content > *:nth-child(5) { animation-delay: calc(var(--hf-motion-xl) - 20ms); }

@keyframes bedroom-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .bedroom-content > * { animation: none; }
}

/* ---- 头部 ---- */
.bedroom-header {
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
    rgba(240, 213, 176, 0.2),
    transparent
  );
}

.orn-moon {
  font-size: var(--hf-f-base);
  color: rgba(240, 213, 176, 0.5);
  letter-spacing: 2px;
}

.bedroom-title {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
  font-family: var(--font-heading-zh);
  letter-spacing: 3px;
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-sm);
}

.bedroom-subtitle {
  font-size: var(--hf-f-sm);
  color: var(--text-low);
  margin: 0;
  letter-spacing: 1px;
}

/* ---- 通用面板标题 ---- */
.panel-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-dim);
  margin: 0 0 var(--hf-s-md);
  letter-spacing: 1.5px;
  text-transform: uppercase;
}

/* ---- 睡眠数据面板 ---- */
.sleep-panel {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid rgba(var(--accent-rgb), .06);
  backdrop-filter: blur(8px);
}

.sleep-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.sleep-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), .04);
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.sleep-card:hover {
  background: var(--hf-overlay-black-9);
  border-color: rgba(var(--accent-rgb), .08);
}

.sleep-value {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-medium);
  color: var(--amber-100);
  line-height: 1.2;
}

.sleep-unit {
  font-size: var(--hf-f-xs);
  color: rgba(240, 213, 176, 0.4);
  letter-spacing: 0.5px;
}

.sleep-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  margin-top: var(--hf-s-xs);
  letter-spacing: 0.5px;
}

/* 空态 */
.sleep-empty {
  padding: var(--hf-s-xl) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-4);
  border: 1px dashed rgba(240, 213, 176, 0.12);
}

.sleep-empty p {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-secondary);
  letter-spacing: 0.3px;
}

.sleep-record-btn {
  margin-top: var(--hf-s-md);
  width: 100%;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), .14);
  background: rgba(var(--accent-rgb), .04);
  color: var(--amber-100);
  font-size: var(--hf-f-sm);
  letter-spacing: 0.5px;
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.sleep-record-btn:hover {
  background: rgba(var(--accent-rgb), .09);
  border-color: rgba(var(--accent-rgb), .24);
}

/* 记录表单 */
.sleep-form {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-6);
  border: 1px solid rgba(240, 213, 176, 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.form-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.form-label {
  flex: 0 0 84px;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  letter-spacing: 0.3px;
}

.form-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(240, 213, 176, 0.12);
  background: var(--hf-overlay-black-8);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
}

.form-input:focus {
  outline: none;
  border-color: rgba(240, 213, 176, 0.3);
}

.form-range {
  flex: 1;
  accent-color: var(--amber-100);
}

.sleep-submit {
  margin-top: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: none;
  background: linear-gradient(135deg, var(--amber-100), #d8b486);
  color: #1a140d;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.5px;
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.sleep-submit:hover {
  filter: brightness(1.08);
}

/* ---- 最近梦境 ---- */
.dream-section {
  padding: 0;
}

.dream-card {
  position: relative;
  padding: var(--hf-s-xl) var(--hf-s-xl) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--accent-rgb), .03);
  border: 1px solid rgba(var(--accent-rgb), .08);
}

.dream-quote {
  position: absolute;
  top: var(--hf-s-xs);
  left: 14px;
  font-size: var(--hf-f-3xl);
  line-height: 1;
  color: rgba(240, 213, 176, 0.45);
  font-family: var(--font-heading-zh);
}

.dream-text {
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
  padding-left: var(--hf-s-xl);
  font-size: var(--hf-f-base);
  line-height: 1.8;
  color: rgba(240, 213, 176, 0.75);
  font-style: italic;
  letter-spacing: 0.3px;
  word-break: break-word;
}

.dream-foot {
  display: block;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: rgba(240, 213, 176, 0.3);
  letter-spacing: 0.5px;
}

/* ---- 功能面板 ---- */
.action-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

/* 梦乡小筑入口 */
.action-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  width: 100%;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), .1);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(
    135deg,
    rgba(var(--accent-rgb), .06) 0%,
    rgba(var(--accent-rgb), .02) 100%
  );
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
  text-align: left;
}

.action-btn:hover {
  background: linear-gradient(
    135deg,
    rgba(var(--accent-rgb), .1) 0%,
    rgba(var(--accent-rgb), .04) 100%
  );
  border-color: rgba(var(--accent-rgb), .2);
  transform: translateY(-1px);
  box-shadow: 0 4px 20px rgba(240, 213, 176, 0.04);
}

.action-btn:active {
  transform: translateY(0);
}

.action-icon {
  font-size: var(--hf-icon-xl);
  line-height: 1;
  flex-shrink: 0;
}

.action-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
}

.action-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--amber-100);
  letter-spacing: 0.5px;
}

.action-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.3px;
}

.action-arrow {
  font-size: var(--hf-f-lg);
  color: rgba(240, 213, 176, 0.3);
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  flex-shrink: 0;
}

.action-btn:hover .action-arrow {
  color: rgba(240, 213, 176, 0.6);
  transform: translateX(3px);
}

/* 夜灯控制 */
.nightlight-control {
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid rgba(240, 213, 176, 0.06);
}

.nightlight-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.nightlight-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.nightlight-label {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  letter-spacing: 0.5px;
  flex: 1;
}

.nightlight-value {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--amber-100);
  font-variant-numeric: tabular-nums;
}

/* 自定义滑块轨道 */
.nightlight-slider-track {
  position: relative;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(240, 213, 176, 0.08);
  margin-bottom: var(--hf-s-md);
}

.slider-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(
    90deg,
    rgba(240, 213, 176, 0.3) 0%,
    var(--amber-100) 100%
  );
  pointer-events: none;
  transition: width calc(var(--hf-motion-xs) - 50ms) var(--hf-ease-base);
}

.nightlight-slider {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  -webkit-appearance: none;
  appearance: none;
  background: transparent;
  cursor: pointer;
  margin: 0;
  z-index: var(--hf-z-raised);
}

.nightlight-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--amber-100);
  border: 2px solid rgba(240, 213, 176, 0.3);
  box-shadow: 0 0 12px rgba(240, 213, 176, 0.2), 0 0 24px rgba(240, 213, 176, 0.1);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.nightlight-slider::-webkit-slider-thumb:hover {
  transform: scale(1.1);
  box-shadow: 0 0 16px rgba(240, 213, 176, 0.3), 0 0 32px rgba(240, 213, 176, 0.15);
}

.nightlight-slider::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--amber-100);
  border: 2px solid rgba(240, 213, 176, 0.3);
  box-shadow: 0 0 12px rgba(240, 213, 176, 0.2);
  cursor: pointer;
}

.nightlight-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nightlight-temp {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.25);
  letter-spacing: 0.3px;
}

.nightlight-color-swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(240, 213, 176, 0.15);
  flex-shrink: 0;
}

/* ---- 导航面板 ---- */
.navigation-panel {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid rgba(var(--accent-rgb), .06);
}

.nav-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
}

.nav-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), .08);
  background: var(--hf-overlay-black-4);
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
}

.nav-btn:hover {
  background: rgba(var(--accent-rgb), .06);
  border-color: rgba(var(--accent-rgb), .15);
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(240, 213, 176, 0.03);
}

.nav-btn:active {
  transform: translateY(0);
}

.nav-btn-icon {
  font-size: var(--hf-icon-lg);
  line-height: 1;
}

.nav-btn-label {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  letter-spacing: 0.5px;
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.nav-btn:hover .nav-btn-label {
  color: var(--amber-100);
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .bedroom-content {
    padding: var(--hf-s-3xl) var(--hf-s-lg) 80px;
    gap: var(--hf-s-2xl);
  }

  .bedroom-title {
    font-size: var(--hf-f-xl);
  }

  .sleep-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--hf-s-sm);
  }

  .sleep-card {
    padding: var(--hf-s-md) var(--hf-s-sm);
  }

  .sleep-value {
    font-size: var(--hf-f-xl);
  }

  .action-btn {
    padding: var(--hf-s-md) var(--hf-s-lg);
  }

  .action-icon {
    font-size: var(--hf-icon-lg);
  }

  .nightlight-control {
    padding: var(--hf-s-md) var(--hf-s-lg);
  }

  .nav-buttons {
    grid-template-columns: 1fr;
  }

  .nav-btn {
    flex-direction: row;
    justify-content: center;
    padding: var(--hf-s-md) var(--hf-s-lg);
  }

  .navigation-panel {
    padding: var(--hf-s-lg);
  }
}

@media (max-width: 400px) {
  .sleep-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>