<template>
  <section class="cap" aria-label="挑战顾问">
    <div class="hf-panel-head cap-head">
      <span class="hf-panel-title cap-title">🧭 挑战顾问</span>
      <span class="hf-panel-sub cap-sub">基于你的习惯画像，推荐最合适的挑战</span>
    </div>

    <!-- 习惯画像 -->
    <div class="cap-profile">
      <div class="cap-level">
        <b class="cap-level-name">{{ profile.levelLabel }}</b>
        <span class="cap-level-sub">Lv.{{ profile.level }} · {{ profile.activeHabits }} 个活跃习惯</span>
      </div>
      <div class="cap-profile-stats">
        <div class="cap-stat"><b>{{ Math.round(profile.completionRate * 100) }}%</b><span>完成率</span></div>
        <div class="cap-stat"><b>{{ profile.avgStreak }}</b><span>平均连续</span></div>
        <div class="cap-stat"><b>{{ Math.round(profile.diversityScore * 100) }}%</b><span>多样性</span></div>
        <div class="cap-stat"><b>{{ profile.maxStreak }}</b><span>最长连续</span></div>
      </div>
    </div>

    <!-- 难度升级评估 -->
    <div class="cap-block">
      <span class="cap-block-label">难度评估</span>
      <div class="cap-diff">
        <span class="cap-diff-item">
          当前 <b :style="{ color: diffColor(diff.currentLevel) }">{{ diffLabel(diff.currentLevel) }}</b>
        </span>
        <span class="cap-arrow">→</span>
        <span class="cap-diff-item">
          建议 <b :style="{ color: diffColor(diff.recommendedLevel) }">{{ diffLabel(diff.recommendedLevel) }}</b>
        </span>
      </div>
      <p class="cap-diff-suggestion">{{ diff.suggestion }}</p>
      <div v-if="diff.upgradeConditions.length" class="cap-conditions">
        <span
          v-for="(c, i) in diff.upgradeConditions"
          :key="i"
          class="cap-condition"
          :class="{ met: diff.metConditions.includes(c) }"
        >
          {{ diff.metConditions.includes(c) ? '✓' : '○' }} {{ c }}
        </span>
      </div>
    </div>

    <!-- 推荐挑战列表 -->
    <div class="cap-block">
      <span class="cap-block-label">智能推荐</span>
      <p v-if="recommendations.length === 0" class="cap-empty">还没有足够数据生成推荐，先添加一些习惯吧。</p>
      <div v-else class="cap-recs">
        <div v-for="rec in recommendations" :key="rec.id" class="cap-rec" :class="'pr-' + rec.priority">
          <div class="cap-rec-head">
            <b class="cap-rec-title">{{ rec.title }}</b>
            <span class="cap-rec-score">{{ rec.score }}</span>
          </div>
          <p class="cap-rec-desc">{{ rec.description }}</p>
          <p class="cap-rec-reason">{{ rec.reason }}</p>
          <div class="cap-rec-meta">
            <span class="cap-rec-chip" :style="{ color: diffColor(rec.difficulty) }">
              {{ diffLabel(rec.difficulty) }}
            </span>
            <span class="cap-rec-chip">{{ rec.duration }} 天</span>
            <span v-if="rec.suggestedHabits.length" class="cap-rec-chip">
              {{ rec.suggestedHabits.length }} 个习惯
            </span>
          </div>
          <div class="cap-rec-actions">
            <span v-if="rec.suggestedReward" class="cap-rec-reward">🎁 {{ rec.suggestedReward }}</span>
            <button class="hf-btn" @click="adopt(rec)">采纳挑战</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 习惯关联洞察 -->
    <div v-if="correlationInsights.length" class="cap-block">
      <span class="cap-block-label">习惯关联</span>
      <ul class="cap-insights">
        <li v-for="(s, i) in correlationInsights" :key="i">{{ s }}</li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useChallengeRecommender } from '../modules/discipline/challenge-recommender'
import { useHabitCorrelation } from '../modules/discipline/habit-correlation'
import { HABIT_DIFFICULTY_META } from '../modules/discipline/types'
import type { Habit, DisciplineChallenge } from '../modules/discipline/types'
import type { ChallengeRecommendation } from '../modules/discipline/challenge-recommender'

const props = defineProps<{
  habits: Habit[]
  challenges: DisciplineChallenge[]
}>()

const emit = defineEmits<{ (e: 'adopt', rec: ChallengeRecommendation): void }>()

const recommender = useChallengeRecommender()
const correlationStore = useHabitCorrelation()

const activeHabits = computed(() => props.habits.filter(h => h.enabled))
const profile = computed(() => recommender.buildProfile(activeHabits.value, props.challenges))
const diff = computed(() => recommender.assessDifficulty(activeHabits.value, profile.value))
const recommendations = computed(() => recommender.recommend(activeHabits.value, props.challenges, profile.value))
const correlationInsights = ref<string[]>([])

function refreshCorrelation() {
  const correlations = correlationStore.analyzeCorrelations(activeHabits.value)
  correlationInsights.value = correlationStore.generateRecommendations(correlations)
}

watch(
  () => [activeHabits.value, props.challenges],
  () => refreshCorrelation(),
  { deep: true },
)

refreshCorrelation()

function adopt(rec: ChallengeRecommendation) {
  emit('adopt', rec)
}

function diffLabel(d: keyof typeof HABIT_DIFFICULTY_META): string {
  return HABIT_DIFFICULTY_META[d]?.label || d
}
function diffColor(d: keyof typeof HABIT_DIFFICULTY_META): string {
  return HABIT_DIFFICULTY_META[d]?.color || '#94a3b8'
}
</script>

<style scoped>
.cap {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
  border: 1px solid var(--border, #334155);
}
.cap-head { margin-bottom: var(--hf-s-md); }
.cap-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.cap-sub { display: block; margin-top: var(--hf-s-xxs); font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); }

.cap-profile {
  display: flex; align-items: center; gap: var(--hf-s-md);
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.04);
  border: 1px solid var(--border, #334155);
}
.cap-level { display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 90px; }
.cap-level-name { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: var(--text-primary); }
.cap-level-sub { font-size: var(--hf-f-micro); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); }
.cap-profile-stats { flex: 1; display: flex; gap: var(--hf-s-xs); }
.cap-stat {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xxs); border-radius: var(--hf-r-md); background: var(--hf-overlay-black-3);
}
.cap-stat b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.cap-stat span { font-size: var(--hf-f-micro); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); }

.cap-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); padding-top: var(--hf-s-md); border-top: 1px dashed var(--border, #334155); }
.cap-block-label { font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); letter-spacing: 0.5px; }

.cap-diff { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); }
.cap-diff-item { display: flex; align-items: center; gap: var(--hf-s-xs); }
.cap-diff-item b { font-size: var(--hf-f-base); }
.cap-arrow { color: var(--accent); }
.cap-diff-suggestion { margin: 0; font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); line-height: 1.5; }
.cap-conditions { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.cap-condition {
  font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md);
  border: 1px solid var(--border, #334155); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}
.cap-condition.met { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4); }

.cap-empty { margin: var(--hf-s-xs) 0; font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); font-style: italic; }
.cap-recs { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.cap-rec {
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
  border: 1px solid var(--border, #334155);
}
.cap-rec.pr-high { border-left: 3px solid var(--accent, #d4a574); }
.cap-rec.pr-medium { border-left: 3px solid var(--accent-blue); }
.cap-rec.pr-low { border-left: 3px solid rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cap-rec-head { display: flex; align-items: center; justify-content: space-between; }
.cap-rec-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-primary); }
.cap-rec-score {
  font-size: var(--hf-f-base); font-weight: var(--hf-fw-bold); color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.cap-rec-desc { margin: 0; font-size: var(--hf-f-xs); color: var(--text-primary); line-height: 1.5; }
.cap-rec-reason { margin: 0; font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); line-height: 1.5; font-style: italic; }
.cap-rec-meta { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.cap-rec-chip {
  font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-4); border: 1px solid var(--border, #334155);
}
.cap-rec-actions { display: flex; align-items: center; gap: var(--hf-s-sm); }
.cap-rec-reward { font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); }
.cap-btn {
  margin-left: auto;
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), .3);
  background: rgba(var(--accent-rgb), .1);
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer;
  transition: all var(--hf-motion-md);
}
.cap-btn:hover { background: rgba(var(--accent-rgb), .18); border-color: rgba(var(--accent-rgb), .45); }

.cap-insights { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.cap-insights li { font-size: var(--hf-f-xs); color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44)); line-height: 1.5; }
.cap-insights li::before { content: '✦ '; color: var(--accent); }
</style>