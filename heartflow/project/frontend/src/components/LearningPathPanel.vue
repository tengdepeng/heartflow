<template>
  <section class="lpp">
    <div class="hf-panel-head lpp-head">
      <div class="lpp-title-wrap">
        <span class="hf-panel-title lpp-title">🧭 学习路径</span>
        <span class="hf-panel-sub lpp-sub">把技能缺口拆成可执行的路径，一步步走完</span>
      </div>
      <span v-if="paths.length" class="lpp-tag">{{ paths.length }} 条路径</span>
    </div>

    <!-- 统计总览 -->
    <div class="lpp-metrics">
      <div class="lpp-metric">
        <b>{{ stats.total }}</b>
        <span>路径总数</span>
      </div>
      <div class="lpp-metric">
        <b>{{ stats.inProgress }}</b>
        <span>进行中</span>
      </div>
      <div class="lpp-metric">
        <b>{{ stats.completed }}</b>
        <span>已完成</span>
      </div>
      <div class="lpp-metric">
        <b>{{ stats.avgProgress }}%</b>
        <span>平均进度</span>
      </div>
    </div>

    <!-- 技能缺口分析 -->
    <div class="lpp-block">
      <span class="lpp-block-label">技能缺口分析</span>
      <div class="lpp-form">
        <div class="lpp-form-row">
          <input
            v-model="targetRole"
            class="lpp-input"
            type="text"
            placeholder="目标角色，如：技术负责人"
          />
          <button
            class="hf-btn"
            :disabled="!requiredSkills.length"
            @click="runAnalysis"
          >分析缺口</button>
        </div>
        <div class="lpp-req-row">
          <input
            v-model="reqName"
            class="lpp-input lpp-input--sm"
            type="text"
            placeholder="技能名称"
            @keyup.enter="addRequiredSkill"
          />
          <select v-model="reqCategory" class="lpp-select">
            <option v-for="(m, k) in SKILL_CATEGORY_META" :key="k" :value="k">{{ m.label }}</option>
          </select>
          <select v-model="reqLevel" class="lpp-select">
            <option v-for="(m, k) in PROFICIENCY_META" :key="k" :value="k">{{ m.label }}</option>
          </select>
          <button class="hf-btn hf-btn--ghost" @click="addRequiredSkill">＋ 添加</button>
        </div>
        <div v-if="requiredSkills.length" class="lpp-chips">
          <span v-for="(r, i) in requiredSkills" :key="i" class="lpp-chip">
            {{ r.name }} · {{ SKILL_CATEGORY_META[r.category].label }} → {{ PROFICIENCY_META[r.targetProficiency].label }}
            <button class="lpp-chip-x" @click="removeRequiredSkill(i)" title="移除"><UiIcon name="close" /></button>
          </span>
        </div>
        <p v-if="!requiredSkills.length" class="lpp-hint">添加目标技能与期望熟练度，对照现有技能图谱测算缺口</p>
      </div>

      <!-- 缺口结果 -->
      <div v-if="gaps.length" class="lpp-gaps">
        <div v-for="g in gaps" :key="g.currentSkill.name" class="lpp-gap">
          <div class="lpp-gap-head">
            <span class="lpp-gap-name">{{ g.currentSkill.name }}</span>
            <span class="lpp-gap-level">
              {{ PROFICIENCY_META[g.currentSkill.proficiency].label }} → {{ PROFICIENCY_META[g.targetProficiency].label }}
            </span>
            <span class="lpp-gap-hours">{{ g.estimatedHours }}h</span>
          </div>
          <div class="lpp-gap-bar">
            <i :style="{ width: gapPct(g) }"></i>
          </div>
        </div>
        <div class="lpp-gen-row">
          <select v-model="genType" class="lpp-select">
            <option v-for="(m, k) in LEARNING_PATH_TYPE_META" :key="k" :value="k">{{ m.label }}</option>
          </select>
          <button class="hf-btn hf-btn--primary" @click="generatePath">生成学习路径</button>
        </div>
      </div>
    </div>

    <!-- 路径列表 -->
    <div class="lpp-block">
      <span class="lpp-block-label">路径列表</span>
      <EmptyState v-if="!paths.length" icon="🛤" title="还没有学习路径，先分析技能缺口并生成一条吧" :glow="false" cta-label="" />
      <div v-else class="lpp-paths">
        <div
          v-for="p in sortedPaths"
          :key="p.id"
          class="lpp-path"
          :style="{ '--path-accent': pathAccent(p) }"
        >
          <div class="lpp-path-head">
            <span class="lpp-path-icon">{{ LEARNING_PATH_TYPE_META[p.type].icon }}</span>
            <div class="lpp-path-title-wrap">
              <b class="lpp-path-name">{{ p.name }}</b>
              <span class="lpp-path-meta">目标：{{ p.targetRole }} · {{ p.nodes.length }} 节点 · {{ p.totalEstimatedHours }}h</span>
            </div>
            <span class="lpp-path-pct">{{ p.progress }}%</span>
          </div>
          <div class="lpp-path-bar">
            <i :style="{ width: p.progress + '%' }"></i>
          </div>
          <div class="lpp-path-foot">
            <button class="lpp-path-toggle" @click="toggleExpand(p.id)">
              {{ expandedId === p.id ? '收起节点' : '查看节点' }}
            </button>
            <span class="lpp-path-done">{{ p.nodes.filter(n => n.completed).length }}/{{ p.nodes.length }} 已完成</span>
          </div>
          <div v-if="expandedId === p.id" class="lpp-nodes">
            <div
              v-for="n in p.nodes"
              :key="n.id"
              class="lpp-node"
              :class="{ done: n.completed }"
            >
              <button class="lpp-node-check" @click="toggleNode(p.id, n.id)">
                {{ n.completed ? '✓' : '' }}
              </button>
              <div class="lpp-node-body">
                <span class="lpp-node-name">{{ n.skillName }}</span>
                <span class="lpp-node-meta">Lv.{{ n.level }} · {{ n.estimatedHours }}h</span>
              </div>
              <span v-if="n.completedAt" class="lpp-node-date">{{ fmtDate(n.completedAt) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { getLocalDateKey } from '../utils/time'
import { useLearningPath, LEARNING_PATH_TYPE_META } from '../modules/career/skill-path'
import { SKILL_CATEGORY_META, PROFICIENCY_META } from '../modules/career/skill-map'
import type { SkillNode, SkillCategory, ProficiencyLevel } from '../modules/career/skill-map'
import type { SkillGap, LearningPathType, LearningPath } from '../modules/career/skill-path'
import EmptyState from './EmptyState.vue'

const props = defineProps<{ skills: SkillNode[] }>()

const lp = useLearningPath()
lp.loadAll()

const paths = computed(() => lp.learningPaths.value)

const stats = computed(() => {
  const total = paths.value.length
  const completed = paths.value.filter(p => p.progress === 100).length
  const inProgress = total - completed
  const avgProgress = total > 0
    ? Math.round(paths.value.reduce((s, p) => s + p.progress, 0) / total)
    : 0
  return { total, completed, inProgress, avgProgress }
})

const sortedPaths = computed(() =>
  [...paths.value].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)

// ---- 缺口分析 ----
const targetRole = ref('')
const reqName = ref('')
const reqCategory = ref<SkillCategory>('technical')
const reqLevel = ref<ProficiencyLevel>('intermediate')
const requiredSkills = ref<{ name: string; category: SkillCategory; targetProficiency: ProficiencyLevel }[]>([])
const gaps = ref<SkillGap[]>([])
const genType = ref<LearningPathType>('linear')

function addRequiredSkill() {
  const name = reqName.value.trim()
  if (!name) return
  requiredSkills.value.push({ name, category: reqCategory.value, targetProficiency: reqLevel.value })
  reqName.value = ''
}

function removeRequiredSkill(i: number) {
  requiredSkills.value.splice(i, 1)
}

function runAnalysis() {
  if (!requiredSkills.value.length) return
  gaps.value = lp.analyzeSkillGaps(props.skills, targetRole.value || '目标角色', requiredSkills.value)
}

function gapPct(g: SkillGap) {
  return Math.min(Math.round((g.gapSize / 5) * 100), 100) + '%'
}

function generatePath() {
  if (!gaps.value.length) return
  lp.generatePathFromGaps(gaps.value, targetRole.value || '目标角色', genType.value)
  gaps.value = []
  requiredSkills.value = []
  targetRole.value = ''
}

// ---- 路径交互 ----
const expandedId = ref<string | null>(null)

function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? null : id
}

function toggleNode(pathId: string, nodeId: string) {
  lp.completeNode(pathId, nodeId)
}

const PATH_ACCENTS: Record<LearningPathType, string> = {
  linear: '#8a9a7a',
  branching: '#6b9fc4',
  spiral: '#b5707a',
  't-shaped': '#f0c040',
  'pi-shaped': '#d98c7a',
}

function pathAccent(p: LearningPath) {
  return PATH_ACCENTS[p.type] || '#8a9a7a'
}

function fmtDate(iso: string) {
  return getLocalDateKey(new Date(iso))
}

onMounted(() => {
  lp.loadAll()
})
</script>

<style scoped>
.lpp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.lpp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.lpp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.lpp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.lpp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 on deep -> accent-text-rgb; light unchanged */
.lpp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); white-space: nowrap; }

.lpp-metrics { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); }
.lpp-metric { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.lpp-metric b { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }
.lpp-metric span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
/* 浅底：暖墨 0.4 压白卡仅 1.11 ⇒ 深墨 0.9 抬到 8.79；深底 base 不动 */
[data-bg="light"] .lpp-metric span { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

.lpp-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding-top: var(--hf-s-md); border-top: 1px solid rgba(var(--accent-rgb), 0.1); }
.lpp-block-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-text-rgb), 0.85); }

.lpp-form { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.lpp-form-row { display: flex; gap: var(--hf-s-sm); }
.lpp-req-row { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.lpp-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border, rgba(255,255,255,0.08));
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  box-sizing: border-box;
}
.lpp-input--sm { flex: 0 0 150px; }
.lpp-input::placeholder { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.lpp-input:focus { border-color: rgba(var(--accent-rgb), 0.3); }
.lpp-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border, rgba(255,255,255,0.08));
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  cursor: pointer;
}
.lpp-select:focus { border-color: rgba(var(--accent-rgb), 0.3); }
.lpp-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border, rgba(255,255,255,0.1));
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  white-space: nowrap;
}
.lpp-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); }
.lpp-btn:disabled { opacity: 0.35; cursor: not-allowed; }
/* 浅底：暖墨 0.6 压白卡仅 1.16 ⇒ 深墨 0.9 抬到 8.66；深底 base 不动 */
[data-bg="light"] .lpp-btn:not(.lpp-btn--ghost):not(.lpp-btn--primary) { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
.lpp-btn--ghost { background: transparent; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
/* 浅底：ghost 按钮暖墨 0.6 压白卡仅 1.16 ⇒ 深墨 0.9 抬到 8.66 */
[data-bg="light"] .lpp-btn--ghost { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
.lpp-btn--ghost:hover:not(:disabled) { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.85); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); }
.lpp-btn--primary { background: rgba(var(--accent-rgb), 0.16); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }

.lpp-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.lpp-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7);
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
}
.lpp-chip-x {
  border: none;
  background: none;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  padding: 0;
  line-height: 1;
}
.lpp-chip-x:hover { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.85); }
.lpp-hint { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: 0; } /* W2: 0.35 deep 2.72 -> 0.6; light override 0.9 unchanged */
/* 浅底：暖墨 0.35 仅 1.09 ⇒ 深墨 0.9 抬到 8.66；深底 base 不动 */
[data-bg="light"] .lpp-hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

.lpp-gaps { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.lpp-gap { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.lpp-gap-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.lpp-gap-name { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); flex: 1; }
.lpp-gap-level { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.lpp-gap-hours { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); font-variant-numeric: tabular-nums; }
.lpp-gap-bar { height: 5px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); overflow: hidden; }
.lpp-gap-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-warm-196-106-90-rgb))); }
.lpp-gen-row { display: flex; gap: var(--hf-s-sm); align-items: center; justify-content: flex-end; margin-top: var(--hf-s-xs); }

.lpp-paths { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.lpp-path {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.lpp-path-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.lpp-path-icon { font-size: var(--hf-icon-md); flex-shrink: 0; }
.lpp-path-title-wrap { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.lpp-path-name { font-size: var(--hf-f-sm); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-weight: var(--hf-fw-medium); }
.lpp-path-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.lpp-path-pct { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--path-accent, rgb(var(--hf-ink-moss-138-154-122-rgb))); font-variant-numeric: tabular-nums; }
.lpp-path-bar { height: 6px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); overflow: hidden; }
.lpp-path-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: var(--path-accent, #8a9a7a); transition: width var(--hf-motion-2xl) var(--hf-ease-base); }
.lpp-path-foot { display: flex; align-items: center; justify-content: space-between; }
.lpp-path-toggle {
  border: none;
  background: none;
  padding: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb), 0.85);
  cursor: pointer;
  font-family: inherit;
}
.lpp-path-toggle:hover { color: rgba(var(--accent-rgb), 0.9); }
.lpp-path-done { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); font-variant-numeric: tabular-nums; }

.lpp-nodes { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding-top: var(--hf-s-xs); }
.lpp-node {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.lpp-node.done { opacity: 0.55; }
.lpp-node-check {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: var(--path-accent, rgb(var(--hf-ink-moss-138-154-122-rgb)));
  font-size: var(--hf-f-xs);
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  padding: 0;
  font-family: inherit;

  min-height: 24px;
  min-width: 24px;
}
.lpp-node.done .lpp-node-check { background: var(--path-accent, #8a9a7a); border-color: var(--path-accent, rgb(var(--hf-ink-moss-138-154-122-rgb))); color: #0e110e; }
.lpp-node-body { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: var(--hf-s-sm); }
.lpp-node-name { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.lpp-node.done .lpp-node-name { text-decoration: line-through; }
.lpp-node-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }
.lpp-node-date { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.3); }
</style>
