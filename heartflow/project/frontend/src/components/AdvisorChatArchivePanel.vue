<template>
  <section v-if="profile" class="dap-panel">
    <header class="hf-panel-head dap-head">
      <span class="hf-panel-title dap-title">🪞 对话分身档案</span>
      <span class="dap-tier" :style="{ color: tierColor }">{{ archive?.tier }}</span>
    </header>

    <!-- 统计速览 -->
    <div class="dap-stats">
      <div class="dap-stat">
        <span class="dap-stat-n">{{ archive?.turnCount }}</span>
        <span class="dap-stat-l">对话轮次</span>
      </div>
      <div class="dap-stat">
        <span class="dap-stat-n">{{ archive?.totalInteractions }}</span>
        <span class="dap-stat-l">总互动</span>
      </div>
      <div class="dap-stat">
        <span class="dap-stat-n">{{ archive?.witnessCount }}</span>
        <span class="dap-stat-l">见证次数</span>
      </div>
      <div class="dap-stat">
        <span class="dap-stat-n">{{ archive?.tenureDays }}</span>
        <span class="dap-stat-l">在位天数</span>
      </div>
    </div>

    <!-- 好感度进度 -->
    <div class="dap-affinity">
      <div class="dap-affinity-row">
        <span class="dap-affinity-label">好感度</span>
        <span class="dap-affinity-val">{{ archive?.affinity }} / 100</span>
      </div>
      <div class="dap-affinity-bar">
        <i :style="{ width: (archive?.affinity ?? 0) + '%' }"></i>
      </div>
      <p class="dap-affinity-hint">对话会缓慢积累好感，好感度决定关系档位。</p>
    </div>

    <!-- 温和洞察 -->
    <ul v-if="archive?.insights.length" class="dap-insights">
      <li v-for="(ins, i) in archive?.insights" :key="i">{{ ins }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAdvisor } from '../resonance/bridges/advisor'
import { dialogueArchiveOverview } from '../modules/advisor/dialogue-archive-analytics'
import { AFFINITY_TIERS } from '../types'

const props = defineProps<{ advisorId: string }>()

const advisor = useAdvisor()

const profile = computed(() => advisor.getAdvisorById(props.advisorId))
const archive = computed(() => {
  const p = profile.value
  if (!p) return null
  return dialogueArchiveOverview(p, new Date())
})
const tierColor = computed(() => {
  const idx = Math.min(
    Math.max(AFFINITY_TIERS.findIndex((t) => t.title === archive.value?.tier), 0),
    AFFINITY_TIERS.length - 1,
  )
  const colors = ['#9a9a9a', '#b0a0c0', '#a090e0', '#e0b060', '#f0c040', '#f0a830']
  return colors[idx] ?? '#9a9a9a'
})
</script>

<style scoped>
.dap-panel {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--accent-rgb), 0.03);
  margin-bottom: var(--hf-s-sm);
}
.dap-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.dap-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-warm-240-232-224-rgb), 0.9); }
.dap-tier { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); }

.dap-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.dap-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
}
.dap-stat-n { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.dap-stat-l { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); }

.dap-affinity { margin-bottom: var(--hf-s-sm); }
.dap-affinity-row {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  margin-bottom: var(--hf-s-xs);
}
.dap-affinity-val { color: var(--accent); font-weight: var(--hf-fw-semibold); }
.dap-affinity-bar {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-black-7);
  overflow: hidden;
}
.dap-affinity-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.5), var(--accent));
  transition: width var(--hf-motion-2xl);
}
.dap-affinity-hint { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.3); margin: var(--hf-s-xs) 0 0; }

.dap-insights {
  margin: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
  list-style: none;
}
.dap-insights li {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  line-height: 1.7;
}
.dap-insights li + li { border-top: 1px dashed rgba(var(--accent-rgb), 0.1); padding-top: var(--hf-s-xs); }
</style>