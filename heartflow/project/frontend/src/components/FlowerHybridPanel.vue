<template>
  <section class="cbp" aria-label="花种杂交">
    <div class="hf-panel-head cbp-head">
      <span class="hf-panel-title cbp-title">🌼 花种杂交</span>
      <span class="hf-panel-sub cbp-sub">配方 · 季候 · 变异</span>
    </div>

    <!-- 季候选择 -->
    <div class="cbp-climate">
      <div class="cbp-climate-label">当前季候与心情</div>
      <div class="cbp-climate-chips">
        <button
          v-for="(s, key) in SEASON_LABELS"
          :key="key"
          class="cbp-chip"
          :class="{ on: season === key }"
          @click="season = key"
        >{{ s.label }} {{ s.emoji }}</button>
      </div>
      <div class="cbp-climate-chips">
        <button
          v-for="m in moods"
          :key="m.key"
          class="cbp-chip"
          :class="{ on: mood === m.key }"
          @click="mood = m.key"
        >{{ m.label }}</button>
      </div>
    </div>

    <!-- 统计 -->
    <div v-if="stats" class="cbp-stats">
      <div class="cbp-stat">
        <span class="cbp-stat-value">{{ stats.totalAttempts }}</span>
        <span class="cbp-stat-label">总尝试</span>
      </div>
      <div class="cbp-stat">
        <span class="cbp-stat-value">{{ stats.successCount }}</span>
        <span class="cbp-stat-label">成功</span>
      </div>
      <div class="cbp-stat">
        <span class="cbp-stat-value">{{ Math.round(stats.successRate * 100) }}%</span>
        <span class="cbp-stat-label">成功率</span>
      </div>
      <div class="cbp-stat">
        <span class="cbp-stat-value">{{ stats.uniqueResults }}</span>
        <span class="cbp-stat-label">唯一产出</span>
      </div>
    </div>

    <!-- 结果 -->
    <div v-if="last" class="cbp-result" :class="{ fail: !last.success }">
      <span class="cbp-result-emoji">{{ last.success ? '🌸' : '🍂' }}</span>
      <div class="cbp-result-info">
        <span class="cbp-result-line">
          {{ last.success ? '杂交成功' : '杂交失败' }}：
          {{ last.success ? last.result : (last.mutation ?? '无收获') }}
        </span>
        <span class="cbp-result-meta">
          {{ flowerName(last.parentA) }} × {{ flowerName(last.parentB) }} · {{ shortTime(last.timestamp) }}
        </span>
      </div>
    </div>

    <!-- 配方列表 -->
    <div v-if="recipeList.length" class="cbp-recipes">
      <div v-for="r in recipeList" :key="r.id" class="cbp-recipe">
        <span class="cbp-recipe-icon">🌱</span>
        <div class="cbp-recipe-info">
          <span class="cbp-recipe-name">{{ flowerName(r.parentA) }} × {{ flowerName(r.parentB) }} → {{ flowerName(r.result) }}</span>
          <span class="cbp-recipe-desc">{{ r.description }}</span>
          <span class="cbp-recipe-meta">
            成功率 {{ Math.round(r.successRate * 100) }}%
            <span v-if="r.requiredSeason" class="cbp-recipe-tag">{{ SEASON_LABELS[r.requiredSeason].label }}限定</span>
            <span v-if="r.requiredEmotion" class="cbp-recipe-tag">{{ MOOD_LABELS[r.requiredEmotion] }}心境</span>
          </span>
        </div>
        <button class="hf-btn hf-btn--primary" @click="hybrid(r)">杂交</button>
      </div>
    </div>
    <p v-else class="cbp-empty">暂无杂交配方。</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useCrossBreeding } from '../modules/emotion/flower-season'
import type { Season, CrossBreedRecipe, CrossBreedResult } from '../modules/emotion/flower-season'
import type { EmotionType } from '../modules/emotion/types'

const {
  recipes,
  results,
  initRecipes,
  performCrossBreed,
  getAvailableRecipes,
  getBreedStats,
} = useCrossBreeding()

onMounted(() => {
  initRecipes()
})

const season = ref<Season>('autumn')
const mood = ref<EmotionType>('calm')

const SEASON_LABELS: Record<Season, { label: string; emoji: string }> = {
  spring: { label: '春', emoji: '🌸' },
  summer: { label: '夏', emoji: '☀️' },
  autumn: { label: '秋', emoji: '🍂' },
  winter: { label: '冬', emoji: '❄️' },
}

const moods: Array<{ key: EmotionType; label: string }> = [
  { key: 'happy', label: '愉悦' },
  { key: 'calm', label: '平静' },
  { key: 'sad', label: '悲伤' },
  { key: 'angry', label: '愤怒' },
  { key: 'anxious', label: '焦虑' },
]

const MOOD_LABELS: Record<string, string> = {
  happy: '愉悦', calm: '平静', sad: '悲伤', angry: '愤怒', anxious: '焦虑',
}

const FLOWER_LABELS: Record<string, string> = {
  'joy-rose': '喜悦玫瑰', 'calm-lavender': '宁静薰衣草', 'serene-peony': '平和牡丹',
  'passion-tulip': '热情郁金香', 'hope-sunflower': '希望向日葵', 'vibrant-dahlia': '活力大丽花',
  'nostalgia-maple': '怀旧枫叶', 'calm-chrysanthemum': '平静菊花', 'reflective-cosmos': '沉思波斯菊',
  'peace-plum': '平和梅花', 'contemplation-camellia': '沉思山茶', 'tranquil-orchid': '清幽兰花',
  'joy-sakura': '喜悦樱花', 'hope-lily': '希望百合', 'radiant-lotus': '灿烂莲花',
  'passion-rose': '热情玫瑰', 'vitality-orchid': '活力兰花', 'fiery-amaryllis': '炽热朱顶红',
}

function flowerName(id: string): string {
  return FLOWER_LABELS[id] ?? id
}

const recipeList = computed<CrossBreedRecipe[]>(() => {
  if (!recipes.value.length) return []
  // 面板无花朵持有数据，采用配方全集父本并集作为“已拥有”花种以驱动季候过滤
  const owned = Array.from(new Set(recipes.value.flatMap(r => [r.parentA, r.parentB])))
  return getAvailableRecipes(owned, season.value)
})
const stats = computed(() => getBreedStats())
const last = computed<CrossBreedResult | null>(() => (results.value.length > 0 ? results.value[results.value.length - 1] : null))

function hybrid(r: CrossBreedRecipe): void {
  performCrossBreed(r.parentA, r.parentB, season.value, mood.value)
}

function shortTime(iso: string): string {
  return iso.slice(5, 16).replace('T', ' ')
}
</script>

<style scoped>
.cbp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.cbp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.cbp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.cbp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cbp-climate {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.cbp-climate-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cbp-climate-chips {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.cbp-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-lg);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.cbp-chip.on {
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  border-color: var(--warning);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.cbp-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cbp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  min-width: 68px;
}
.cbp-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.cbp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cbp-result {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
}
.cbp-result.fail {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.25);
}
.cbp-result-emoji {
  font-size: var(--hf-icon-md);
}
.cbp-result-info {
  flex: 1;
  min-width: 0;
}
.cbp-result-line {
  display: block;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.cbp-result-meta {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-top: var(--hf-s-xxs);
}
.cbp-recipes {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cbp-recipe {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, var(--hf-overlay-white-3));
}
.cbp-recipe-icon {
  font-size: var(--hf-icon-md);
  flex-shrink: 0;
}
.cbp-recipe-info {
  flex: 1;
  min-width: 0;
}
.cbp-recipe-name {
  display: block;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.cbp-recipe-desc {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-top: var(--hf-s-xxs);
}
.cbp-recipe-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-top: var(--hf-s-xs);
  flex-wrap: wrap;
}
.cbp-recipe-tag {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.cbp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  flex-shrink: 0;
}
.cbp-btn:hover {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.cbp-btn--primary {
  border-color: var(--warning);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.cbp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-lg) 0;
  text-align: center;
}
</style>