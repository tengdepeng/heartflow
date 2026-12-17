<template>
  <section class="mdp" aria-label="药膳食谱">
    <div class="mdp-head">
      <span class="mdp-title">🍲 药膳食谱</span>
      <span class="mdp-sub">药膳库 · 功效检索 · 收藏 · 今日药膳</span>
    </div>

    <!-- 今日药膳 -->
    <div class="mdp-block">
      <span class="mdp-block-label">今日药膳</span>
      <div class="mdp-today">
        <div class="mdp-today-head">
          <strong class="mdp-today-name">{{ today.name }}</strong>
          <span class="mdp-effect-chip">{{ effectMeta[today.effect].icon }} {{ today.effect }}</span>
          <button class="mdp-fav-btn" @click="toggleFav(today.id)">
            {{ isFav(today.id) ? '★ 已收藏' : '☆ 收藏' }}
          </button>
        </div>
        <p class="mdp-today-desc">{{ today.description }}</p>
        <span class="mdp-today-meta">难度 {{ '●'.repeat(today.difficulty) }} · {{ today.frequency }}</span>
      </div>
    </div>

    <!-- 药膳库 -->
    <div class="mdp-block">
      <span class="mdp-block-label">药膳库 · {{ filtered.length }}</span>
      <div class="mdp-search-row">
        <input v-model="keyword" class="mdp-input" placeholder="搜索名称 / 功效 / 食材…" />
        <select v-model="effectFilter" class="mdp-select">
          <option value="">全部功效</option>
          <option v-for="(meta, e) in effectMeta" :key="e" :value="e">{{ meta.icon }} {{ e }}</option>
        </select>
        <!-- INCR-452：接线 recipesByConstitution（按体质筛选，此前引擎已实现却零 UI 消费） -->
        <select v-model="constitutionFilter" class="mdp-select">
          <option value="">全部体质</option>
          <option v-for="c in allConstitutions" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <div class="mdp-recipe-list">
        <div v-for="r in filtered" :key="r.id" class="mdp-recipe" :class="{ open: expanded === r.id }">
          <div class="mdp-recipe-head" role="button" tabindex="0" :aria-expanded="expanded === r.id" :aria-label="'展开/收起食谱：' + r.name" @click="toggleExpand(r.id)" @keydown.enter.prevent="toggleExpand(r.id)" @keydown.space.prevent="toggleExpand(r.id)">
            <strong class="mdp-recipe-name">{{ r.name }}</strong>
            <span class="mdp-effect-chip">{{ effectMeta[r.effect].icon }} {{ r.effect }}</span>
            <button class="mdp-fav-btn" @click.stop="toggleFav(r.id)">{{ isFav(r.id) ? '★' : '☆' }}</button>
          </div>
          <p class="mdp-recipe-desc">{{ r.description }}</p>
          <div v-if="expanded === r.id" class="mdp-recipe-detail">
            <div class="mdp-detail-row"><strong>食材</strong><span>{{ r.ingredients.join('、') }}</span></div>
            <div class="mdp-detail-row"><strong>做法</strong><ol class="mdp-steps"><li v-for="s in r.steps" :key="s">{{ s }}</li></ol></div>
            <div class="mdp-detail-row"><strong>频率</strong><span>{{ r.frequency }}</span></div>
            <div class="mdp-detail-row"><strong>禁忌</strong><span>{{ r.taboo }}</span></div>
            <div class="mdp-detail-row"><strong>适用体质</strong><span>{{ r.constitutions.join('、') }}</span></div>
            <div class="mdp-detail-row"><strong>适用节气</strong><span>{{ r.solarTerms.join('、') }}</span></div>
          </div>
        </div>
      </div>
      <p v-if="!filtered.length" class="mdp-empty">没有匹配的药膳。</p>
    </div>

    <!-- 我的收藏 -->
    <div class="mdp-block">
      <span class="mdp-block-label">我的收藏 · {{ favoriteRecipes.length }}</span>
      <div v-if="favoriteRecipes.length" class="mdp-fav-list">
        <div v-for="r in favoriteRecipes" :key="r.id" class="mdp-fav">
          <span class="mdp-fav-name">{{ r.name }}</span>
          <span class="mdp-effect-chip">{{ effectMeta[r.effect].icon }} {{ r.effect }}</span>
          <button class="mdp-fav-btn" @click="toggleFav(r.id)" aria-label="取消收藏这条食疗方"><UiIcon name="close" /></button>
        </div>
      </div>
      <p v-else class="mdp-empty">还没有收藏的药膳，点击 ☆ 收藏喜欢的食谱。</p>
    </div>

    <!-- 功效分布 -->
    <div class="mdp-block">
      <span class="mdp-block-label">功效分布</span>
      <div class="mdp-stats">
        <div v-for="s in effectStatsList" :key="s.effect" class="mdp-stat">
          <span class="mdp-stat-icon">{{ effectMeta[s.effect].icon }}</span>
          <span class="mdp-stat-label">{{ s.effect }}</span>
          <span class="mdp-stat-count">{{ s.count }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
import { computed, ref } from 'vue'
import { getMedicinalDietStore } from '../../modules/body-wisdom/medicinal-diet'
import {
  RECIPE_EFFECT_META,
  recipeOfTheDay,
  searchRecipes,
  recipesByEffect,
  recipesByConstitution,
  effectStats,
  MEDICINAL_RECIPES,
} from '../../modules/body-wisdom/medicinal-diet'
import type { RecipeEffect } from '../../modules/body-wisdom/medicinal-diet'

const store = getMedicinalDietStore()
const today = recipeOfTheDay()
const effectMeta = RECIPE_EFFECT_META

const keyword = ref('')
const effectFilter = ref<RecipeEffect | ''>('')
/** INCR-452：体质筛选（体质清单取自食谱的 constitutions 并集，非硬编码） */
const constitutionFilter = ref('')
const expanded = ref('')

/** 全部可选体质 = MEDICINAL_RECIPES 中 constitutions 的去重并集 */
const allConstitutions = computed(() => {
  const set = new Set<string>()
  for (const r of MEDICINAL_RECIPES) for (const c of r.constitutions) set.add(c)
  return [...set].sort((a, b) => a.localeCompare(b, 'zh'))
})

const filtered = computed(() => {
  let list = searchRecipes(keyword.value)
  if (effectFilter.value) list = recipesByEffect(effectFilter.value)
  if (constitutionFilter.value) list = recipesByConstitution(constitutionFilter.value).filter(r => list.includes(r))
  return list
})

const favoriteRecipes = computed(() => store.favoriteRecipes.value)
const effectStatsList = computed(() => effectStats())

function isFav(id: string): boolean {
  return store.isFavorite(id)
}

function toggleFav(id: string) {
  store.toggleFavorite(id)
}

function toggleExpand(id: string) {
  expanded.value = expanded.value === id ? '' : id
}
</script>

<style scoped>
.mdp {
  --text: #e8ece4;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--border, rgba(120, 140, 120, 0.25));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
}
.mdp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.mdp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.mdp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mdp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.mdp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent);
}
.mdp-today {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}
.mdp-today-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.mdp-today-name {
  font-size: var(--hf-f-base);
  color: var(--text, #e8ece4);
  flex: 1;
}
.mdp-today-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
.mdp-today-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mdp-effect-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  white-space: nowrap;
}
.mdp-fav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  border: none;
  background: transparent;
  color: var(--accent);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);

  min-height: var(--hf-ctrl-mini);
}
.mdp-search-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.mdp-input {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(120, 140, 120, 0.25);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8ece4);
  font-size: var(--hf-f-xs);
}
.mdp-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(120, 140, 120, 0.25);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8ece4);
  font-size: var(--hf-f-xs);
}
.mdp-recipe-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mdp-recipe {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.mdp-recipe-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  cursor: pointer;
}
.mdp-recipe-head:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--hf-r-md); }
.mdp-recipe-name {
  font-size: var(--hf-f-sm);
  color: var(--text, #e8ece4);
  flex: 1;
}
.mdp-recipe-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
.mdp-recipe-detail {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding-top: var(--hf-s-xs);
  border-top: 1px solid rgba(120, 140, 120, 0.15);
}
.mdp-detail-row {
  display: flex;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.mdp-detail-row strong {
  color: var(--accent);
  min-width: 52px;
}
.mdp-detail-row span {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mdp-steps {
  margin: 0;
  padding-left: var(--hf-s-lg);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mdp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
.mdp-fav-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mdp-fav {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.mdp-fav-name {
  color: var(--text, #e8ece4);
  flex: 1;
}
.mdp-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.mdp-stat {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-2);
  font-size: var(--hf-f-xs);
}
.mdp-stat-icon {
  font-size: var(--hf-icon-micro);
}
.mdp-stat-label {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mdp-stat-count {
  color: var(--accent);
  font-weight: var(--hf-fw-semibold);
}

/* W2 第24批：--text 令牌此前从未定义 ⇒ var(--text, #e8ece4) fallback 恒生效、浅底不翻转。
   根类补定义（深底值与 fallback 一致，值守恒），浅底翻深墨。 */
[data-bg="light"] .mdp {
  --text: #2a2420;
}
/* W2 第24批：浅底金色 #d4a574 压白底仅 ~2.0:1 ⇒ 翻深金；深底保留原值（值守恒） */
[data-bg="light"] .mdp-fav-btn,
[data-bg="light"] .mdp-stat-count,
[data-bg="light"] .mdp-block-label {
  color: #8a6a1f;
}
</style>
