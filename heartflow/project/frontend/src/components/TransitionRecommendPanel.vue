<template>
  <section class="trp-panel" aria-label="转业 · 转型推荐">
    <header class="hf-panel-head trp-head">
      <span class="hf-panel-title trp-title">◈ 转业 · 转型推荐</span>
      <span class="hf-panel-sub trp-sub">技能 · 人脉 · 里程碑 综合评估的可行转型方向</span>
    </header>

    <!-- 当前角色 + 生成 -->
    <div class="trp-console">
      <input
        v-model="currentRole"
        class="trp-role"
        type="text"
        placeholder="当前角色，如：前端工程师"
        aria-label="当前角色"
        @keyup.enter="generate"
      />
      <button class="trp-run" :disabled="running || !dataReady" @click="generate">
        <template v-if="running">分析中…</template>
        <template v-else>✦ 生成推荐</template>
      </button>
    </div>

    <!-- 空态 -->
    <EmptyState v-if="!dataReady" icon="" title="先补充技能图谱与人脉，再来生成转型推荐" :glow="false" cta-label="" />
    <EmptyState
      v-else-if="result && result.recommendations.length === 0"
      icon=""
      :title="result.summary"
      :glow="false"
      cta-label=""
    />

    <template v-else-if="result">
      <p class="trp-summary">{{ result.summary }}</p>

      <ol class="trp-list">
        <li v-for="rec in result.recommendations" :key="rec.targetRole.role" class="trp-card">
          <!-- 排名 + 角色 -->
          <div class="trp-card-head">
            <span class="trp-rank">#{{ rec.rank }}</span>
            <div class="trp-role-box">
              <b class="trp-role">{{ rec.targetRole.role }}</b>
              <span class="trp-industry">{{ rec.targetRole.industry }}</span>
            </div>
            <span class="trp-match">
              {{ rec.overallMatch }}<em>% 匹配</em>
            </span>
          </div>

          <!-- 四维匹配条 -->
          <div class="trp-bars">
            <div v-for="b in barRows(rec)" :key="b.key" class="trp-bar">
              <span class="trp-bar-label">{{ b.label }}</span>
              <span class="trp-bar-track"><i :style="{ width: b.value + '%' }"></i></span>
              <span class="trp-bar-val">{{ b.value }}</span>
            </div>
          </div>

          <!-- 策略 / 时长 / 难度 -->
          <div class="trp-meta">
            <span class="trp-chip">{{ strategyIcon(rec.strategy) }} {{ strategyLabel(rec.strategy) }}</span>
            <span class="trp-chip">约 {{ rec.estimatedMonths }} 个月</span>
            <span class="trp-chip">{{ difficultyDot(rec.difficulty) }} 难度 {{ rec.difficulty }}/5</span>
          </div>

          <!-- 理由 -->
          <ul class="trp-reasons">
            <li v-for="r in rec.reasons" :key="r">✓ {{ r }}</li>
          </ul>

          <!-- 风险 -->
          <ul v-if="rec.risks.length" class="trp-risks">
            <li v-for="r in rec.risks" :key="r">⚠ {{ r }}</li>
          </ul>

          <!-- 技能缺口 -->
          <div v-if="rec.skillGaps.length" class="trp-gaps">
            <span class="trp-gaps-title">技能缺口</span>
            <span
              v-for="g in rec.skillGaps"
              :key="g.skillName"
              class="trp-gap"
              :class="'p-' + g.priority"
              :title="gapTitle(g)"
            >
              {{ g.skillName }}<em>{{ g.gapSize }} · {{ g.estimatedLearningHours }}h</em>
            </span>
          </div>
        </li>
      </ol>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { PropType } from 'vue'
import { useTransitionRecommender } from '../modules/career/transition-recommend'
import type { TransitionRecommendation, SkillGapDetail } from '../modules/career/transition-recommend'
import { useCareerPath } from '../modules/career/path'
import type { CareerContact, CareerConnection } from '../modules/career/career'
import type { Contact as EngineContact, CareerConnection as EngineConnection } from '../modules/career/types'
import type { SkillNode, CareerMilestone } from '../modules/career/skill-map'
import EmptyState from './EmptyState.vue'

const props = defineProps({
  contacts: { type: Array as PropType<CareerContact[]>, default: () => [] },
  connections: { type: Array as PropType<CareerConnection[]>, default: () => [] },
  skills: { type: Array as PropType<SkillNode[]>, default: () => [] },
  milestones: { type: Array as PropType<CareerMilestone[]>, default: () => [] },
})

const pathStore = useCareerPath()
const currentRole = ref('')
const running = ref(false)
const result = ref<ReturnType<ReturnType<typeof useTransitionRecommender>['recommend']> | null>(null)

onMounted(() => {
  void pathStore.load()
})

const dataReady = computed(
  () => props.skills.length > 0 || props.contacts.length > 0,
)

function generate() {
  if (!dataReady.value) return
  running.value = true
  try {
    const engine = useTransitionRecommender()
    result.value = engine.recommend(
      currentRole.value.trim() || '当前职业',
      props.skills,
      props.contacts as unknown as EngineContact[],
      props.connections as unknown as EngineConnection[],
      props.milestones,
      pathStore.positions.value,
    )
  } finally {
    running.value = false
  }
}

const BAR_ROWS: { key: keyof Pick<TransitionRecommendation, 'skillMatch' | 'networkSupport' | 'milestoneAlignment' | 'marketFit'>; label: string }[] = [
  { key: 'skillMatch', label: '技能' },
  { key: 'networkSupport', label: '人脉' },
  { key: 'milestoneAlignment', label: '里程碑' },
  { key: 'marketFit', label: '市场' },
]

function barRows(rec: TransitionRecommendation) {
  return BAR_ROWS.map(r => ({ key: r.key, label: r.label, value: rec[r.key] }))
}

const STRATEGY_META: Record<TransitionRecommendation['strategy'], { label: string; icon: string }> = {
  direct: { label: '直接转型', icon: '✦' },
  stepwise: { label: '渐进转型', icon: '↗' },
  bridge: { label: '桥接转型', icon: '◇' },
  explore: { label: '探索转型', icon: '◎' },
}

function strategyLabel(s: TransitionRecommendation['strategy']): string {
  return STRATEGY_META[s]?.label ?? s
}

function strategyIcon(s: TransitionRecommendation['strategy']): string {
  return STRATEGY_META[s]?.icon ?? '·'
}

function difficultyDot(d: number): string {
  return '●'.repeat(d)
}

const GAP_PRIORITY_LABEL: Record<SkillGapDetail['priority'], string> = {
  critical: '关键',
  high: '优先',
  medium: '中等',
  low: '低',
}

function gapTitle(g: SkillGapDetail): string {
  return `${g.skillName} · ${GAP_PRIORITY_LABEL[g.priority]}缺口 · ${g.estimatedLearningHours} 小时`
}
</script>

<style scoped>
.trp-panel {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--career-surface, rgba(32, 38, 30, 0.4));
  border: 1px solid var(--career-border, rgba(138, 154, 122, 0.08));
}
.trp-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.trp-title { font-size: var(--hf-f-base); letter-spacing: 2px; color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85); }
.trp-sub { font-size: var(--hf-f-xs); opacity: 0.6; } /* W2: 0.5 deep 4.35 -> 0.6; light override 0.85 unchanged */

.trp-console { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.trp-role {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); box-sizing: border-box;
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1); background: rgba(8, 10, 9, 0.6);
  color: var(--text-primary); font-size: var(--hf-f-sm); font-family: inherit; outline: none;
}
.trp-role::placeholder { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.35); }
.trp-role:focus { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3); }
.trp-run {
  flex-shrink: 0; padding: 0 var(--hf-s-lg); border-radius: var(--hf-r-md); cursor: pointer;
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-sm); font-family: inherit; letter-spacing: 0.5px;
}
.trp-run:hover:not(:disabled) { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25); }
.trp-run:disabled { opacity: 0.35; cursor: not-allowed; }
/* 浅底：绿字 2.42/2.55 ⇒ 深墨 0.9 抬到 8.71/7.78；sub 的 op0.5→0.85(5.05)；深底 base 不动 */
[data-bg="light"] .trp-title,
[data-bg="light"] .trp-run { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .trp-sub { opacity: 0.85; }

.trp-summary {
  font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75);
  padding: var(--hf-s-md) var(--hf-s-md); margin: 0 0 var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}

.trp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-md); }
.trp-card {
  padding: var(--hf-s-lg); border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  display: flex; flex-direction: column; gap: var(--hf-s-md);
}
.trp-card-head { display: flex; align-items: center; gap: var(--hf-s-md); }
.trp-rank {
  width: 30px; height: 30px; border-radius: var(--hf-r-sm); flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold);
}
.trp-role-box { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.trp-role { font-size: var(--hf-f-base); color: var(--text-primary); letter-spacing: 0.5px; }
.trp-industry { font-size: var(--hf-f-xs); opacity: 0.5; }
.trp-match { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.trp-match em { font-style: normal; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5); margin-left: var(--hf-s-xxs); }

.trp-bars { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.trp-bar { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.trp-bar-label { width: 44px; text-align: right; opacity: 0.6; flex-shrink: 0; }
.trp-bar-track {
  flex: 1; height: 5px; border-radius: var(--hf-r-hair); overflow: hidden;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.trp-bar-track i {
  display: block; height: 100%; border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5), rgb(var(--hf-ink-moss-138-154-122-rgb)));
}
.trp-bar-val { width: 24px; text-align: right; opacity: 0.7; font-variant-numeric: tabular-nums; }

.trp-meta { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.trp-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.8);
}

.trp-reasons, .trp-risks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.trp-reasons li { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75); line-height: 1.5; }
.trp-risks li { font-size: var(--hf-f-xs); color: #e0b060; line-height: 1.5; }

.trp-gaps { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); align-items: center; }
.trp-gaps-title { font-size: var(--hf-f-xs); opacity: 0.5; margin-right: var(--hf-s-xxs); }
.trp-gap {
  display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
}
.trp-gap em { font-style: normal; opacity: 0.5; font-size: var(--hf-f-micro); }
.trp-gap.p-critical { border-color: rgba(224, 96, 96, 0.4); color: #e08080; }
.trp-gap.p-high { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.35); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.trp-gap.p-medium { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.2); opacity: 0.9; }
</style>