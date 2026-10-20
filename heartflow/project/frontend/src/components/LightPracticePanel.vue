<!--
  留光阁 · 光行实践面板（INCR-655 视图层）
  引擎层 light-practice.ts 已落地：4 模板 + recommendLightPractice + useLightPractice
  本组件只做被动呈现——不主动推送，打开房间才看到
-->
<template>
  <section data-enter class="light-practice-section" v-if="templates.length">
    <div class="section-label-row">
      <span class="section-label">🌿 光行实践</span>
      <span class="section-note">当下的时段里，给自己 5 分钟</span>
    </div>

    <!-- 当前时段推荐（大卡片） -->
    <div v-if="currentTemplate && !isCompletedToday" class="lp-featured" :class="'lp-featured--' + currentTemplate.id">
      <div class="lp-featured-header">
        <span class="lp-featured-badge">
          <span class="lp-featured-dot"></span>
          现在是 {{ currentTemplate.label }} · {{ currentTemplate.period }}
        </span>
        <button class="lp-mark-done" @click="handleMarkDone">✓ 今天已做</button>
      </div>
      <div class="lp-featured-body">
        <p class="lp-featured-prompt">{{ currentTemplate.prompt }}</p>
        <div class="lp-featured-meta">
          <span class="lp-type-chip">
            {{ MEDITATION_TYPE_META[currentTemplate.meditationType]?.icon }}
            {{ MEDITATION_TYPE_META[currentTemplate.meditationType]?.label }}
          </span>
          <span class="lp-duration-chip">⏱ {{ currentTemplate.duration }} 分钟</span>
        </div>
      </div>
    </div>

    <!-- 4 模板小卡片 -->
    <div class="lp-grid">
      <div
        v-for="tpl in templates"
        :key="tpl.id"
        :class="[
          'lp-card',
          { 'lp-card--active': currentTemplate?.id === tpl.id },
          { 'lp-card--done': isCompletedMap[tpl.id] },
        ]"
      >
        <div class="lp-card-header">
          <span class="lp-card-label">{{ tpl.label }}</span>
          <span v-if="isCompletedMap[tpl.id]" class="lp-card-check">✓</span>
          <span v-else-if="currentTemplate?.id === tpl.id" class="lp-card-pulse"></span>
        </div>
        <div class="lp-card-period">{{ tpl.period }}</div>
        <div class="lp-card-desc">{{ tpl.description }}</div>
        <div class="lp-card-footer">
          <span class="lp-type-mini">
            {{ MEDITATION_TYPE_META[tpl.meditationType]?.icon }}
            {{ MEDITATION_TYPE_META[tpl.meditationType]?.label }}
          </span>
          <span class="lp-dur-mini">{{ tpl.duration }}min</span>
        </div>
      </div>
    </div>

    <!-- 完全不在推荐时段的温和提示 -->
    <div v-if="!currentTemplate && !anyCompleted" class="lp-quiet-note">
      现在还不在光行时段里（08:00 - 23:00）。你可以看看下方的四种光行模板，选一个喜欢的就好。
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import {
  LIGHT_PRACTICE_TEMPLATES,
  recommendLightPractice,
  useLightPractice,
} from '../modules/light'
import { MEDITATION_TYPE_META } from '../modules/light'

const templates = LIGHT_PRACTICE_TEMPLATES

// tick 触发器：标记完成后强制重算 isCompletedMap
const tick = ref(0)

const practice = useLightPractice()

/** 当前时段推荐模板（可能为 null） */
const currentTemplate = computed(() => recommendLightPractice())

/** 每个模板今日完成状态（响应式：依赖 tick） */
const isCompletedMap = computed(() => {
  void tick.value // 触发重算
  const map: Record<string, boolean> = {}
  for (const tpl of templates) {
    map[tpl.id] = practice.isLightPracticeCompleted(tpl.id)
  }
  return map
})

/** 当前时段是否已完成 */
const isCompletedToday = computed(() => {
  if (!currentTemplate.value) return false
  return isCompletedMap.value[currentTemplate.value.id]
})

/** 今日是否有任何完成 */
const anyCompleted = computed(() => Object.values(isCompletedMap.value).some(Boolean))

function handleMarkDone() {
  if (currentTemplate.value) {
    practice.markLightPracticeCompleted(currentTemplate.value.id)
    tick.value++ // 强制重算
    practice.cleanupLightPracticeLog()
  }
}

onMounted(() => {
  practice.cleanupLightPracticeLog()
})
</script>

<style scoped>
/* ---- 外层 section 复用专项规划区风格 ---- */
.light-practice-section {
  margin-bottom: 20px;
  padding: 14px;
  border-radius: 12px;
  background: rgba(var(--bg-card-rgb, 12, 10, 8), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  position: relative;
  z-index: 1;
}

/* ---- section 标题（复用 .section-label-row 模式，但 scoped 下需重写） ---- */
.section-label-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.section-label {
  font-size: 13px;
  color: var(--text-secondary, rgba(255, 255, 255, 0.55));
  font-weight: 400;
}
.section-note {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.35);
}

/* ============================================================
   推荐大卡片（featured card）
   ============================================================ */
.lp-featured {
  border-radius: 10px;
  padding: 16px;
  margin-bottom: 14px;
  position: relative;
  overflow: hidden;
}
.lp-featured::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(var(--accent-rgb, 200, 180, 140), 0.12), rgba(var(--accent-rgb, 200, 180, 140), 0.02));
  pointer-events: none;
}
.lp-featured--morning {
  border: 1px solid rgba(255, 200, 100, 0.25);
}
.lp-featured--noon {
  border: 1px solid rgba(255, 240, 150, 0.25);
}
.lp-featured--dusk {
  border: 1px solid rgba(220, 160, 120, 0.25);
}
.lp-featured--night {
  border: 1px solid rgba(140, 160, 220, 0.25);
}

.lp-featured-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.lp-featured-badge {
  font-size: 12px;
  color: var(--accent, #c8b48c);
  display: flex;
  align-items: center;
  gap: 6px;
}
.lp-featured-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent, #c8b48c);
  animation: lp-pulse 2s ease-in-out infinite;
}
@keyframes lp-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.85); }
}

.lp-mark-done {
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 12px;
  border: 1px solid rgba(var(--accent-rgb, 200, 180, 140), 0.3);
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  color: var(--accent, #c8b48c);
  cursor: pointer;
  transition: all 0.2s;
}
.lp-mark-done:hover {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.18);
  border-color: rgba(var(--accent-rgb, 200, 180, 140), 0.5);
}

.lp-featured-body {
  position: relative;
}
.lp-featured-prompt {
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-primary, rgba(255, 255, 255, 0.85));
  margin: 0 0 12px 0;
}
.lp-featured-meta {
  display: flex;
  gap: 8px;
}
.lp-type-chip,
.lp-duration-chip {
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.55);
}

/* ============================================================
   4 模板小卡片网格
   ============================================================ */
.lp-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
@media (max-width: 600px) {
  .lp-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.lp-card {
  border-radius: 8px;
  padding: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  transition: all 0.2s;
  position: relative;
}
.lp-card--active {
  border-color: var(--accent, #c8b48c);
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  box-shadow: 0 0 12px rgba(var(--accent-rgb, 200, 180, 140), 0.1);
}
.lp-card--done {
  opacity: 0.5;
  background: rgba(255, 255, 255, 0.02);
}

.lp-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}
.lp-card-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary, rgba(255, 255, 255, 0.85));
}
.lp-card-check {
  font-size: 12px;
  color: rgba(100, 200, 140, 0.8);
}
.lp-card-pulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent, #c8b48c);
  animation: lp-pulse 2s ease-in-out infinite;
}

.lp-card-period {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.3);
  margin-bottom: 6px;
}
.lp-card-desc {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  line-height: 1.5;
  margin-bottom: 8px;
  min-height: 32px;
}
.lp-card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.lp-type-mini,
.lp-dur-mini {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.4);
}

/* ============================================================
   不在推荐时段的温和提示
   ============================================================ */
.lp-quiet-note {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.35);
  text-align: center;
  padding: 12px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px dashed rgba(255, 255, 255, 0.08);
}
</style>
