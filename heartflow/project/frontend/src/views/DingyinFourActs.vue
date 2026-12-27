<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance dfa">
    <!-- 氛围背景 -->
    <div data-enter class="dfa-atmos" />

    <RoomLayout title="定音锤" subtitle="四幕 · 回响集" size="hero" data-enter>
      <template #breadcrumb>
        <button class="dingyin-back-btn" @click="goBack">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          <span class="back-label">返回</span>
        </button>
      </template>

    <!-- 汇总进度 -->
    <div data-enter class="dingyin-summary-progress">
      <div class="dfa-summary-stats">
        <span class="dfa-summary-label">定音进度</span>
        <span class="dfa-summary-value">{{ progress.completed }}/{{ progress.total }}</span>
      </div>
      <div class="dfa-progress-track">
        <div
          class="dfa-progress-fill"
          :style="{ width: (progress.total > 0 ? (progress.completed / progress.total) * 100 : 0) + '%' }"
        />
      </div>
      <div class="dfa-knock-row">
        <button class="dfa-knock-btn" @click="knock" title="重新聚合跨模块证据，敲响定音锤">🔨 重敲定音锤</button>
        <span v-if="lastKnockedAt" class="dfa-knock-time">上次 {{ lastKnockedAt }}</span>
      </div>
    </div>

    <!-- 四幕卡片列表 -->
    <div class="dfa-acts-list">
      <div v-if="acts.length > 0">
        <!-- 新鲜度提示 -->
        <div v-if="freshness?.hasSignificantChange" class="dfa-freshness-banner">
          <span class="dfa-freshness-icon">🆕</span>
          <span class="dfa-freshness-text">{{ freshness.suggestionReason }}</span>
        </div>

        <div
          v-for="(act, index) in acts"
          :key="act.id"
          class="dingyin-act-card"
          :class="{ expanded: expandedIndex === index }"
          role="button"
          tabindex="0"
          :aria-expanded="expandedIndex === index"
          :aria-label="'展开或收起 ' + act.title"
          @click="toggleExpand(index)"
          @keydown.enter.prevent="toggleExpand(index)"
          @keydown.space.prevent="toggleExpand(index)"
        >
          <div class="dingyin-act-card-inner">
            <!-- 左侧：进度环 + 图标 -->
            <div class="dingyin-act-ring-area">
              <svg class="dingyin-act-ring" width="56" height="56" viewBox="0 0 56 56">
                <circle
                  cx="28" cy="28" r="24"
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  stroke-width="4"
                />
                <circle
                  cx="28" cy="28" r="24"
                  fill="none"
                  :stroke="act.color"
                  stroke-width="4"
                  stroke-linecap="round"
                  :stroke-dasharray="`${2 * Math.PI * 24 * act.progress} ${2 * Math.PI * 24 * (1 - act.progress)}`"
                  transform="rotate(-90 28 28)"
                  class="dingyin-ring-fill"
                />
              </svg>
              <span class="dingyin-act-icon">{{ act.icon }}</span>
            </div>

            <!-- 中间：标题 + 摘要 -->
            <div class="dingyin-act-body">
              <h3 class="dingyin-act-title">{{ act.title }}</h3>
              <p class="dingyin-act-summary">{{ act.summary }}</p>
            </div>

            <!-- 右侧：展开箭头 -->
            <div class="dingyin-act-chevron" :class="{ open: expandedIndex === index }">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>
          </div>

          <!-- 进度条 -->
          <div class="dingyin-progress-bar">
            <div
              class="dingyin-progress-fill"
              :style="{
                width: (act.progress * 100) + '%',
                background: `linear-gradient(90deg, ${act.color}66, ${act.color})`,
              }"
            />
          </div>

          <!-- 展开详情（使用 Transition 动画） -->
          <Transition name="dingyin-detail-expand">
            <div v-if="expandedIndex === index" class="dingyin-detail-area">
              <div class="dingyin-detail-inner">
                <div
                  v-for="(line, li) in act.detailLines"
                  :key="li"
                  class="dingyin-detail-line"
                >
                  <span class="dingyin-detail-bullet" :style="{ background: act.color }" />
                  <span class="dingyin-detail-text">{{ line }}</span>
                </div>
              </div>
            </div>
          </Transition>
        </div>
      </div>
      <EmptyState v-else icon="🔨" title="定音锤尚未敲响" hint="当你在殿堂中留下足迹，定音锤会为你聚合来自所有角落的证据。先走走看看吧。" :glow="false" cta-label="" />
    </div>

    <!-- 铁律回应 -->
    <div v-if="showIronLaw" class="dfa-iron-law">
      <div class="dfa-iron-law-line"></div>
      <p class="dfa-iron-law-text">{{ ironLawResponse }}</p>
    </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useViewEntrance } from '../composables/useViewEntrance'
import {
  gatherFourActs,
  getIronLawResponse,
  getFourActsProgress,
  knockAndGetFreshness,
  checkFreshness,
} from '../modules/mirror/dingyin-engine'
import type { FourActItem } from '../stores/advisor'
import type { DingyinFreshness } from '../modules/mirror/dingyin-engine'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const $router = useRouter()

// 四幕数据读自非响应式 storage，若用 computed 会被首次求值永久缓存，
// 导致停留页面期间其他模块新增数据无法回流。改为手动「敲锤」重读。
const acts = ref<FourActItem[]>([])
const progress = ref<{ completed: number; total: number }>({ completed: 0, total: 0 })
const lastKnockedAt = ref<string | null>(null)
const ironLawResponse = ref<string>('')
const freshness = ref<DingyinFreshness | null>(null)
const showIronLaw = ref(false)

const expandedIndex = ref<number | null>(null)

function knock() {
  acts.value = gatherFourActs()
  progress.value = getFourActsProgress()
  const f = knockAndGetFreshness()
  freshness.value = f
  ironLawResponse.value = getIronLawResponse()
  showIronLaw.value = acts.value.length > 0
  lastKnockedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
}

function toggleExpand(index: number) {
  expandedIndex.value = expandedIndex.value === index ? null : index
}

function goBack() {
  $router.push('/advisors')
}

onMounted(() => {
  // 先检查新鲜度（不记录敲锤），让用户知道是否有新证据
  freshness.value = checkFreshness()
  // 再执行初始敲锤
  knock()
})

</script>

<style scoped>
/* ============================================================
   DingyinFourActs — 定音锤四幕
   Full-screen reel style with dark gradient background
   ============================================================ */

/* ---- Root container ---- */
.dfa {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  padding: 0 0 var(--hf-bottom-safe, 80px);
  min-height: 100%;
  background: transparent;
  position: relative;
  overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .dfa { max-width: var(--hf-content-width-wide, 860px); }
}

/* ---- Atmosphere background ---- */
.dfa-atmos {
  position: absolute;
  top: -30%;
  left: 50%;
  transform: translateX(-50%);
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(140, 100, 200, 0.05) 0%, transparent 65%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.dfa-atmos::after {
  content: '';
  position: absolute;
  bottom: -20%;
  left: -30%;
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(200, 180, 120, 0.03) 0%, transparent 60%);
  pointer-events: none;
}

/* ---- Header ---- */
.dingyin-back-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  background: none;
  border: 1px solid rgba(var(--accent-rgb), .12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.85);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  flex-shrink: 0;
  margin-top: var(--hf-s-xs);
}
.dingyin-back-btn:hover {
  border-color: rgba(var(--accent-rgb), .25);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.75);
}
.back-label {
  letter-spacing: 1px;
}

/* ---- Summary progress ---- */
.dingyin-summary-progress {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  background: rgba(200, 180, 160, 0.03);
  border: 1px solid rgba(200, 180, 160, 0.08);
}
.dfa-summary-stats {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.dfa-summary-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.85);
}
.dfa-summary-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-220-200-180-rgb), 0.8);
  letter-spacing: 1px;
}
.dfa-progress-track {
  width: 100%;
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: rgba(200, 180, 160, 0.06);
  overflow: hidden;
}
.dfa-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(200, 180, 120, 0.4), rgba(200, 180, 120, 0.7));
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

/* ---- Knock button ---- */
.dfa-knock-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}
.dfa-knock-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  background: rgba(var(--accent-rgb), .08);
  border: 1px solid rgba(var(--accent-rgb), .18);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: rgba(var(--hf-ink-warm-220-200-180-rgb), 0.8);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.dfa-knock-btn:hover {
  background: rgba(var(--accent-rgb), .16);
  border-color: rgba(var(--accent-rgb), .35);
  transform: translateY(-1px);
}
.dfa-knock-btn:active {
  transform: translateY(0);
}
.dfa-knock-time {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.85);
  letter-spacing: 0.5px;
}

/* ---- Acts list ---- */
.dfa-acts-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- Act card ---- */
.dingyin-act-card {
  background: rgba(var(--accent-rgb), .03);
  border: 1px solid rgba(var(--accent-rgb), .08);
  border-radius: var(--hf-r-lg);
  overflow: hidden;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  position: relative;
}
.dingyin-act-card::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--hf-r-lg);
  background: radial-gradient(ellipse at 50% 0%, rgba(200, 180, 160, 0.04) 0%, transparent 70%);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--hf-motion-xl);
}
.dingyin-act-card:hover::before {
  opacity: 1;
}
.dingyin-act-card:hover {
  background: rgba(var(--accent-rgb), .06);
  border-color: rgba(var(--accent-rgb), .15);
}
.dingyin-act-card.expanded {
  background: rgba(var(--accent-rgb), .06);
  border-color: rgba(var(--accent-rgb), .15);
}

/* ---- Card inner row ---- */
.dingyin-act-card-inner {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- Ring area ---- */
.dingyin-act-ring-area {
  position: relative;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dingyin-act-ring {
  position: absolute;
  top: 0;
  left: 0;
}
.dingyin-ring-fill {
  transition: stroke-dasharray var(--hf-motion-3xl) var(--hf-ease-base);
}
.dingyin-act-icon {
  font-size: var(--hf-icon-md);
  z-index: var(--hf-z-raised);
  line-height: 1;
}

/* ---- Card body ---- */
.dingyin-act-body {
  flex: 1;
  min-width: 0;
}
.dingyin-act-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-220-200-180-rgb), 0.88);
  margin: 0 0 var(--hf-s-xs);
  letter-spacing: 1px;
}
.dingyin-act-summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.7);
  margin: 0;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---- Chevron ---- */
.dingyin-act-chevron {
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.25);
  transition: transform var(--hf-motion-lg) var(--hf-ease-base);
  flex-shrink: 0;
}
.dingyin-act-chevron.open {
  transform: rotate(180deg);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.5);
}

/* ---- Progress bar ---- */
.dingyin-progress-bar {
  height: 3px;
  background: rgba(200, 180, 160, 0.04);
  position: relative;
  z-index: var(--hf-z-raised);
}
.dingyin-progress-fill {
  height: 100%;
  border-radius: 0 0 0 var(--hf-r-hair);
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

/* ---- Detail area (expandable) ---- */
.dingyin-detail-area {
  position: relative;
  z-index: var(--hf-z-raised);
}
.dingyin-detail-inner {
  padding: var(--hf-s-xs) var(--hf-s-lg) var(--hf-s-lg) 88px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dingyin-detail-line {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.55);
  line-height: 1.5;
}
.dingyin-detail-bullet {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: var(--hf-s-xs);
}
.dingyin-detail-text {
  flex: 1;
}

/* ---- Transition animation ---- */
.dingyin-detail-expand-enter-active {
  transition: all var(--hf-motion-xl) var(--hf-ease-out);
}
.dingyin-detail-expand-leave-active {
  transition: all var(--hf-motion-md) var(--hf-ease-in);
}
.dingyin-detail-expand-enter-from {
  opacity: 0;
  max-height: 0;
}
.dingyin-detail-expand-enter-to {
  opacity: 1;
  max-height: 300px;
}
.dingyin-detail-expand-leave-from {
  opacity: 1;
  max-height: 300px;
}
.dingyin-detail-expand-leave-to {
  opacity: 0;
  max-height: 0;
}

/* ---- Responsive ---- */
@media (max-width: 860px) {
  .dfa { padding: 0 0 var(--hf-s-6xl); }
}

@media (max-width: 639px) {
  .dfa { padding: 0 0 var(--hf-s-5xl); }
  .dingyin-act-card-inner { padding: var(--hf-s-md) var(--hf-s-md); gap: var(--hf-s-sm); }
  .dingyin-detail-inner { padding: var(--hf-s-xs) var(--hf-s-md) var(--hf-s-md) 78px; }
}


/* ---- 新鲜度提示 ---- */
.dfa-freshness-banner {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.15);
  margin-bottom: var(--hf-s-xs);
  animation: dfa-freshness-enter var(--hf-motion-2xl) var(--hf-ease-out);
}
.dfa-freshness-icon {
  font-size: var(--hf-icon-micro);
  flex-shrink: 0;
}
.dfa-freshness-text {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-240-210-150-rgb), 0.6);
  letter-spacing: 0.5px;
  line-height: 1.4;
}
@keyframes dfa-freshness-enter {
  from { opacity: 0; transform: translateY(-8px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* ---- 铁律回应 ---- */
.dfa-iron-law {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-xl);
  position: relative;
  z-index: var(--hf-z-raised);
  animation: dfa-iron-law-enter var(--hf-motion-3xl) var(--hf-ease-out) var(--hf-motion-xl) both;
}
.dfa-iron-law-line {
  width: 40px;
  height: 1px;
  background: rgba(200, 180, 160, 0.15);
  margin-bottom: var(--hf-s-lg);
}
.dfa-iron-law-text {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-200-180-160-rgb), 0.85);
  letter-spacing: 2px;
  margin: 0;
  text-align: center;
  font-style: italic;
}
@keyframes dfa-iron-law-enter {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
/* W2 E�dingyin-act-summary �� �0.45 �E� � � */
[data-bg="light"] .dingyin-act-summary { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .dingyin-back-btn,
[data-bg="light"] .dfa-knock-time { color: rgba(59, 51, 43, 0.9); }
</style>