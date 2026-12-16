<template>
  <section class="sgp-panel" aria-label="技能缺口档案">
    <!-- 空态：技能未显影 -->
    <template v-if="!hasData">
      <div class="hf-panel-head sgp-head">
        <span class="hf-panel-title sgp-title">🧭 技能缺口档案</span>
        <span class="hf-panel-status sgp-badge sgp-badge-neutral">技能未显影</span>
      </div>
      <p class="sgp-empty">
        还没有技能与里程碑可供分析。记录技能图谱并点亮里程碑后，缺口分析、学习路线图与温和洞察便会在此显影。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head sgp-head">
        <span class="hf-panel-title sgp-title">🧭 技能缺口档案</span>
        <span class="hf-panel-status sgp-badge" :class="badgeClass">{{ badge.text }}</span>
      </div>

      <!-- 档案概览 -->
      <div class="sgp-block">
        <h3 class="sgp-block-title">档案概览</h3>
        <div class="sgp-grid">
          <div class="sgp-cell">
            <b>{{ profile.summary.totalSkills }}</b><span>技能总数</span>
          </div>
          <div class="sgp-cell">
            <b>{{ profile.summary.coreSkills }}</b><span>核心技能</span>
          </div>
          <div class="sgp-cell">
            <b>{{ profile.summary.avgProficiency }}</b><span>平均熟练度</span>
          </div>
          <div class="sgp-cell">
            <b>{{ profile.summary.overallScore }}</b><span>整体评分</span>
          </div>
          <div class="sgp-cell">
            <b>{{ profile.coverage }}%</b><span>里程碑覆盖</span>
          </div>
          <div class="sgp-cell">
            <b>{{ profile.overallReadiness }}</b><span>整体准备度</span>
          </div>
          <div class="sgp-cell">
            <b class="sgp-cell-name">{{ strongestName }}</b><span>最强技能</span>
          </div>
          <div class="sgp-cell">
            <b class="sgp-cell-name">{{ weakestName }}</b><span>最弱技能</span>
          </div>
        </div>
      </div>

      <!-- 技能缺口 -->
      <div class="sgp-block" v-if="profile.gaps.length">
        <h3 class="sgp-block-title">技能缺口</h3>
        <div class="sgp-gaps">
          <div v-for="g in profile.gaps.slice(0, 6)" :key="g.skillName" class="sgp-gap">
            <div class="sgp-gap-head">
              <span class="sgp-gap-name">{{ g.skillName }}</span>
              <span class="sgp-priority" :class="`sgp-priority--${g.priority}`">{{ priorityLabel(g.priority) }}</span>
            </div>
            <div class="sgp-gap-meta">
              {{ levelLabel(g.currentLevel) }} → {{ levelLabel(g.targetLevel) }} · 缺口 {{ g.gapSize }} · 约 {{ g.estimatedHours }} 小时
            </div>
            <div class="sgp-gap-bar">
              <div class="sgp-gap-fill" :style="{ width: gapWidth(g) }"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 学习路线图 -->
      <div class="sgp-block" v-if="profile.roadmap.roadmap.length">
        <h3 class="sgp-block-title">学习路线图</h3>
        <div class="sgp-roadmap">
          <div v-for="stage in profile.roadmap.roadmap" :key="stage.stage" class="sgp-stage">
            <span class="sgp-stage-num">{{ stage.stage }}</span>
            <div class="sgp-stage-body">
              <span class="sgp-stage-name">{{ stage.name }}</span>
              <span class="sgp-stage-skills">{{ stage.skills.join(' · ') }}</span>
              <span class="sgp-stage-meta">约 {{ stage.estimatedMonths }} 个月</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 里程碑关联 -->
      <div class="sgp-block" v-if="profile.milestoneConnections.length">
        <h3 class="sgp-block-title">里程碑关联</h3>
        <div class="sgp-milestones">
          <div v-for="c in profile.milestoneConnections.slice(0, 5)" :key="c.milestone.id" class="sgp-milestone">
            <div class="sgp-milestone-head">
              <span class="sgp-milestone-title">{{ c.milestone.title }}</span>
              <span class="sgp-milestone-readiness">{{ c.readiness }}%</span>
            </div>
            <span class="sgp-milestone-suggestion">{{ c.suggestion }}</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul class="sgp-insights">
        <li v-for="ins in profile.insights" :key="ins.title" class="sgp-insight">
          <span class="sgp-insight-mark">✦</span>
          <span class="sgp-insight-text">
            <b>{{ ins.title }}</b>
            <span>{{ ins.description }}</span>
          </span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SkillNode, CareerMilestone } from '../modules/career/skill-map'
import { PROFICIENCY_META } from '../modules/career/skill-map'
import { useSkillGapAdvisor } from '../modules/career/skill-gap-advisor'

const props = defineProps<{ skills: SkillNode[]; milestones: CareerMilestone[] }>()

const advisor = useSkillGapAdvisor()

const hasData = computed(() => props.skills.length > 0 || props.milestones.length > 0)

const profile = computed(() => advisor.buildSkillGapProfile(props.skills, props.milestones))

const badge = computed(() => {
  const p = profile.value
  if (p.gapCount === 0 && p.summary.totalSkills > 0) return { text: '技能齐备' }
  if (p.gapCount > 0) return { text: `${p.gapCount} 项缺口` }
  return { text: '技能未显影' }
})

const badgeClass = computed(() => {
  const p = profile.value
  if (p.gapCount === 0 && p.summary.totalSkills > 0) return 'sgp-badge-positive'
  if (p.gapCount > 0) return 'sgp-badge-warn'
  return 'sgp-badge-neutral'
})

const strongestName = computed(() => profile.value.summary.strongestSkills[0]?.name || '—')
const weakestName = computed(() => profile.value.summary.weakestSkills[0]?.name || '—')

function levelLabel(level: string): string {
  return PROFICIENCY_META[level as keyof typeof PROFICIENCY_META]?.label || level
}

function priorityLabel(p: string): string {
  const map: Record<string, string> = { urgent: '紧急', high: '高', medium: '中', low: '低' }
  return map[p] || p
}

function gapWidth(g: { gapSize: number }): string {
  return `${Math.max(4, Math.min(100, g.gapSize))}%`
}
</script>

<style scoped>
.sgp-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.sgp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.sgp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
  letter-spacing: 0.02em;
}

.sgp-badge {
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  border: 1px solid;  color: var(--w2-sgp-badge-fg, rgba(31, 27, 22, 0.85));
}

.sgp-badge-neutral {
  color: var(--w2-sgp-badge-fg, var(--text-secondary));
  border-color: rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.06);
}

.sgp-badge-warn {
  color: var(--w2-sgp-badge-fg, var(--warning));
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}

.sgp-badge-positive {
  color: var(--w2-sgp-badge-fg, rgb(var(--hf-ink-moss-138-154-122-rgb)));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}

.sgp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--w2-sgp-empty-fg, var(--text-secondary));
}

.sgp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sgp-block-title {
  margin: 0;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  letter-spacing: 0.03em;
}

.sgp-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.sgp-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.sgp-cell b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
  line-height: 1.2;
}

.sgp-cell-name {
  font-size: var(--hf-f-xs) !important;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sgp-cell span {
  font-size: var(--hf-f-micro);
  color: var(--text-dim);
}

.sgp-gaps {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sgp-gap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.sgp-gap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.sgp-gap-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}

.sgp-priority {
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  border: 1px solid;
}

.sgp-priority--urgent { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08); }
.sgp-priority--high { color: var(--warning); border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08); }
.sgp-priority--medium { color: var(--accent-text); border-color: rgba(107, 159, 196, 0.3); background: rgba(107, 159, 196, 0.08); }
.sgp-priority--low { color: var(--text-secondary); border-color: rgba(var(--accent-rgb), 0.2); background: rgba(var(--accent-rgb), 0.06); }

.sgp-gap-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.sgp-gap-bar {
  height: 5px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.08);
  overflow: hidden;
}

.sgp-gap-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgb(var(--hf-ink-warm-196-106-90-rgb)), var(--warning));
}

.sgp-roadmap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sgp-stage {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.sgp-stage-num {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--bg-card);
  background: linear-gradient(135deg, var(--accent-blue), rgb(var(--hf-ink-moss-138-154-122-rgb)));
}

.sgp-stage-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.sgp-stage-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}

.sgp-stage-skills {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sgp-stage-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-dim);
}

.sgp-milestones {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sgp-milestone {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.sgp-milestone-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.sgp-milestone-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}

.sgp-milestone-readiness {
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.sgp-milestone-suggestion {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.sgp-insights {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sgp-insight {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.sgp-insight-mark {
  flex-shrink: 0;
  color: var(--warning);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
}

.sgp-insight-text {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.sgp-insight-text b {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}

.sgp-insight-text span {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
}

@media (max-width: 520px) {
  .sgp-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .sgp-badge { --w2-sgp-badge-fg: rgba(31,27,22,1.00); }
[data-bg="light"] .sgp-empty { --w2-sgp-empty-fg: rgba(31, 27, 22, 1.00); }
</style>
