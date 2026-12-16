<template>
  <section data-enter class="wellness-plan">
    <header class="hf-panel-head wp-head">
      <span class="wp-icon">🌿</span>
      <div>
        <h3 class="hf-panel-title wp-title">体质调理方案</h3>
        <p class="wp-desc">依体质选一方养法：吃、动、息、按、饮，四季调护（知源中医「体质调理」借鉴）</p>
      </div>
    </header>

    <!-- 体质选择 -->
    <div class="wp-select">
      <button
        v-for="c in CONSTITUTION_ORDER"
        :key="c"
        class="wp-chip"
        :class="{ 'wp-chip-on': selectedType === c }"
        @click="selectedType = c"
      >
        <span class="wp-chip-label">{{ CONSTITUTION_META[c].label }}</span>
        <span class="wp-chip-desc">{{ CONSTITUTION_META[c].description }}</span>
      </button>
    </div>
    <p v-if="savedType" class="wp-hint">已根据你的体质画像，为你预选「{{ CONSTITUTION_META[savedType].label }}」。</p>

    <!-- 方案 -->
    <div v-if="plan" class="wp-grid">
      <div class="wp-card">
        <h4 class="wp-card-title">🍚 饮食建议</h4>
        <ul class="wp-list"><li v-for="(d, i) in plan.dietAdvice" :key="i">{{ d }}</li></ul>
      </div>
      <div class="wp-card">
        <h4 class="wp-card-title">🚶 运动建议</h4>
        <ul class="wp-list"><li v-for="(d, i) in plan.exerciseAdvice" :key="i">{{ d }}</li></ul>
      </div>
      <div class="wp-card">
        <h4 class="wp-card-title">🛌 作息建议</h4>
        <ul class="wp-list"><li v-for="(d, i) in plan.lifestyleAdvice" :key="i">{{ d }}</li></ul>
      </div>
      <div class="wp-card">
        <h4 class="wp-card-title">💆 穴位按摩</h4>
        <div v-for="p in plan.acupressurePoints" :key="p.name" class="wp-acu">
          <b class="wp-acu-name">{{ p.name }} <span class="wp-acu-pos">{{ p.location }}</span></b>
          <p class="wp-acu-tech">{{ p.technique }}</p>
        </div>
      </div>
      <div class="wp-card">
        <h4 class="wp-card-title">🍵 推荐茶饮</h4>
        <div class="wp-tea">
          <span v-for="(t, i) in plan.teaRecommendations" :key="i" class="wp-tea-chip">{{ t }}</span>
        </div>
      </div>
      <div class="wp-card">
        <h4 class="wp-card-title">🍃 四季调整</h4>
        <ul class="wp-list">
          <li v-for="(advice, season) in plan.seasonalAdjustments" :key="season">
            <b class="wp-season">{{ season }}</b> {{ advice }}
          </li>
        </ul>
      </div>
    </div>

    <p class="wp-foot">方案生成于 {{ fmtTime(plan.generatedAt) }} · 供参考，不适请以医嘱为准</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { storage } from '../engine/storage'
import {
  useWellnessPlan,
  BODY_WISDOM_STORAGE_KEYS,
  CONSTITUTION_META,
} from '../modules/body-wisdom'
import type { ConstitutionType, ConstitutionAnalysis } from '../modules/body-wisdom'

const CONSTITUTION_ORDER: ConstitutionType[] = [
  'balanced', 'qi-deficiency', 'yang-deficiency', 'yin-deficiency',
  'phlegm-dampness', 'damp-heat', 'blood-stasis', 'qi-stagnation', 'allergic',
]

const saved = storage.getKV<ConstitutionAnalysis | null>(BODY_WISDOM_STORAGE_KEYS.CONSTITUTION, null)
const savedType: ConstitutionType | null =
  saved && CONSTITUTION_META[saved.type] ? saved.type : null
const selectedType = ref<ConstitutionType>(savedType ?? 'balanced')

const wp = useWellnessPlan()
const plan = computed(() => wp.generateWellnessPlan(minimalAnalysis(selectedType.value)))

function minimalAnalysis(type: ConstitutionType): ConstitutionAnalysis {
  const meta = CONSTITUTION_META[type]
  return {
    type,
    label: meta.label,
    scores: {} as Record<ConstitutionType, number>,
    characteristics: [],
    recommendations: [],
    analyzedAt: new Date().toISOString(),
  }
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.wellness-plan {
  margin-top: var(--hf-s-2xl);
  padding: var(--hf-s-xl) var(--hf-s-xl) var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: radial-gradient(circle at 15% 0%, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1), rgba(0, 0, 0, 0.18));
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
}
.wp-head { display: flex; align-items: flex-start; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.wp-icon { font-size: var(--hf-icon-lg); line-height: 1; }
.wp-title { margin: 0; font-size: var(--hf-f-lg); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.wp-desc { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); opacity: 0.6; line-height: 1.6; }

.wp-select { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--hf-s-sm); }
.wp-chip {
  text-align: left; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  background: var(--bg-surface);
  font-family: inherit; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88));
  cursor: pointer; transition: all var(--hf-motion-lg); display: flex; flex-direction: column; gap: var(--hf-s-xxs);
}
.wp-chip:hover { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4); }
.wp-chip-on { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.7); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); }
.wp-chip-label { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.wp-chip-desc { font-size: var(--hf-f-micro); opacity: 0.6; line-height: 1.5; }
.wp-hint { margin: var(--hf-s-md) 0 0; font-size: var(--hf-f-xs); opacity: 0.65; }

.wp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--hf-s-md); margin-top: var(--hf-s-lg); }
.wp-card {
  padding: var(--hf-s-lg); border-radius: var(--hf-r-lg);
  background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.wp-card-title { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-base); letter-spacing: 1px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.wp-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.wp-list li { font-size: var(--hf-f-sm); opacity: 0.85; line-height: 1.7; padding-left: var(--hf-s-md); position: relative; }
.wp-list li::before { content: '·'; position: absolute; left: 0; color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-weight: var(--hf-fw-bold); }
.wp-season { color: var(--warning); font-weight: var(--hf-fw-semibold); }

.wp-acu { margin-bottom: var(--hf-s-sm); }
.wp-acu:last-child { margin-bottom: 0; }
.wp-acu-name { font-size: var(--hf-f-sm); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); display: flex; align-items: baseline; gap: var(--hf-s-xs); flex-wrap: wrap; }
.wp-acu-pos { font-size: var(--hf-f-xs); opacity: 0.65; font-weight: var(--hf-fw-regular); }
[data-bg="light"] .wp-acu-pos { opacity: 0.8; } /* 第39批锁 0.55=3.47，提 0.8→7.53 */
[data-bg="light"] .wp-desc { opacity: 0.8; } /* 0.6 稀释 4.35→8.43 */
[data-bg="light"] .wp-chip-desc { opacity: 0.8; } /* 0.6 稀释 3.88→6.96 */
[data-bg="light"] .wp-foot { opacity: 0.8; } /* 0.5 稀释 3.23→8.43 */
[data-bg="light"] .wp-tea-chip { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); } /* 金 rgb(224,189,110)=1.61 → 5.76 保金语义 */
.wp-acu-tech { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); opacity: 0.7; }

.wp-tea { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.wp-tea-chip {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); color: #e0bd6e;
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
}

.wp-foot { margin: var(--hf-s-lg) 0 0; font-size: var(--hf-f-xs); opacity: 0.6; text-align: center; }
</style>