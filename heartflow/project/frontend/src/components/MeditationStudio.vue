<template>
  <div class="med-studio">
    <section class="ms-card ms-hero">
      <header class="hf-panel-head ms-head">
        <span class="hf-panel-title ms-title">🧘 冥想工坊</span>
        <span class="hf-panel-sub ms-sub">引导冥想 · 释怀仪式 · 澄明仪表（本地播放，无碍打扰）</span>
        <div class="ms-clarity" v-if="clarity">
          <span class="ms-clarity-icon">{{ clarityIcon }}</span>
          <span class="ms-clarity-label">{{ clarityLabel }}</span>
        </div>
      </header>

      <nav class="ms-tabs">
        <button v-for="t in TABS" :key="t.key"
          :class="['ms-tab', { active: tab === t.key }]"
          @click="switchTab(t.key)">{{ t.icon }} {{ t.label }}</button>
      </nav>
    </section>

    <!-- ── 引导冥想 ── -->
    <section v-if="tab === 'meditate'" class="ms-card">
      <template v-if="!active">
        <div class="ms-filters">
          <div class="ms-fgroup">
            <span class="ms-fglabel">类型</span>
            <button v-for="t in typeOptions" :key="t.key"
              :class="['ms-chip', { active: typeFilter === t.key }]"
              @click="typeFilter = t.key">{{ t.icon }} {{ t.label }}</button>
          </div>
          <div class="ms-fgroup">
            <span class="ms-fglabel">难度</span>
            <button v-for="d in difficultyOptions" :key="d.key"
              :class="['ms-chip', { active: diffFilter === d.key }]"
              @click="diffFilter = d.key">{{ d.label }}</button>
          </div>
        </div>

        <div v-if="filtered.length" class="ms-grid">
          <article v-for="m in filtered" :key="m.id" class="ms-item"
            role="button"
            tabindex="0"
            :aria-label="'选择冥想 ' + m.title"
            @click="selectMeditation(m)"
            @keydown.enter.self.prevent="selectMeditation(m)"
            @keydown.space.self.prevent="selectMeditation(m)">
            <div class="ms-item-top">
              <span class="ms-item-icon">{{ MEDITATION_TYPE_META[m.type]?.icon || '🧘' }}</span>
              <span class="ms-item-dur">{{ m.duration }} 分钟</span>
            </div>
            <h4 class="ms-item-title">{{ m.title }}</h4>
            <p class="ms-item-desc">{{ MEDITATION_TYPE_META[m.type]?.label }} · {{ difficultyLabel(m.difficulty) }}</p>
            <div class="ms-item-tags">
              <span v-for="t in m.tags.slice(0, 3)" :key="t" class="ms-tag">{{ t }}</span>
            </div>
            <span class="ms-begin">开始 ▸</span>
          </article>
        </div>
        <p v-else class="ms-empty">没有匹配的引导，换个筛选条件试试。</p>
      </template>

      <template v-else>
        <div class="ms-player">
          <header class="ms-phead">
            <div>
              <h3 class="ms-ptitle">{{ active.title }}</h3>
              <span class="ms-psub">{{ MEDITATION_TYPE_META[active.type]?.label }} · 第 {{ stepIndex + 1 }} / {{ active.steps.length }} 步</span>
            </div>
            <button class="hf-btn hf-btn--ghost" @click="exitPlayer">退出</button>
          </header>

          <div class="ms-step" v-if="step">
            <span class="ms-step-icon">{{ STEP_PHASE_META[step.phase]?.icon || '🧎' }}</span>
            <span class="ms-step-phase">{{ STEP_PHASE_META[step.phase]?.label || step.phase }}</span>
            <p class="ms-step-text">{{ step.instruction }}</p>
            <div class="ms-countdown">{{ formatTime(secondsLeft) }}</div>
            <div class="ms-progress"><div class="ms-progress-fill" :style="{ width: stepProgress + '%' }"></div></div>
          </div>

          <footer class="ms-pfoot">
            <button class="hf-btn hf-btn--ghost" @click="prevStep" :disabled="stepIndex === 0">‹ 上一步</button>
            <button class="hf-btn hf-btn--primary" @click="nextStep">
              {{ isLast ? '完成' : '下一步 ›' }}
            </button>
          </footer>
        </div>
      </template>
    </section>

    <!-- ── 释怀仪式 ── -->
    <section v-if="tab === 'release'" class="ms-card">
      <template v-if="!ritualDetail">
        <p class="ms-lead">把想放下的心事，交托给一场仪式。结束后可记入释怀清单。</p>
        <div class="ms-grid">
          <article v-for="r in rituals" :key="r.id" class="ms-item"
            @click="openRitual(r)" role="button" tabindex="0" @keydown.enter.self.prevent="openRitual(r)" @keydown.space.self.prevent="openRitual(r)">
            <div class="ms-item-top">
              <span class="ms-item-icon">{{ methodIcon(r.method) }}</span>
              <span class="ms-item-dur">{{ r.duration }} 分钟</span>
            </div>
            <h4 class="ms-item-title">{{ r.name }}</h4>
            <p class="ms-item-desc">{{ methodMeta(r) }}</p>
            <div class="ms-item-scen">
              <span v-for="s in r.scenarios.slice(0, 3)" :key="s" class="ms-tag">{{ s }}</span>
            </div>
            <span class="ms-begin">开始 ▸</span>
          </article>
        </div>
      </template>

      <template v-else>
        <div class="ms-ritual-detail">
          <header class="ms-phead">
            <div>
              <h3 class="ms-ptitle">{{ ritualDetail.name }}</h3>
              <span class="ms-psub">{{ methodMeta(ritualDetail) }} · 预计 {{ ritualDetail.duration }} 分钟</span>
            </div>
            <button class="hf-btn hf-btn--ghost" @click="ritualDetail = null">返回</button>
          </header>

          <div v-if="ritualDetail.preparations.length" class="ms-prep">
            <span class="ms-prep-label">准备</span>
            <div class="ms-prep-tags">
              <span v-for="p in ritualDetail.preparations" :key="p" class="ms-tag">{{ p }}</span>
            </div>
          </div>

          <ol class="ms-steps">
            <li v-for="(s, i) in ritualDetail.steps" :key="i" class="ms-step-item">
              <button class="ms-check" :class="{ done: checklist[i] }" @click="toggleCheck(i)">
                {{ checklist[i] ? '✓' : i + 1 }}
              </button>
              <span :class="['ms-step-text', { done: checklist[i] }]">{{ s }}</span>
            </li>
          </ol>

          <div class="ms-ritual-actions">
            <button class="hf-btn hf-btn--primary" :disabled="!allChecked" @click="completeRitual">
              {{ allChecked ? '完成仪式，记入释怀清单' : '按步骤完成后即可提交' }}
            </button>
          </div>
        </div>
      </template>
    </section>

    <!-- ── 澄明仪表 ── -->
    <section v-if="tab === 'clarity'" class="ms-card">
      <div v-if="stats" class="ms-dash">
        <div class="ms-dash-hero">
          <span class="ms-dash-icon">{{ clarityIcon }}</span>
          <div>
            <div class="ms-dash-label">当前澄明 · {{ clarityLabel }}</div>
            <div class="ms-dash-sub">推荐：{{ MEDITATION_TYPE_META[stats.recommendedType]?.label }}</div>
          </div>
        </div>

        <div class="ms-stat-grid">
          <div class="ms-stat"><b>{{ stats.totalMeditationMinutes }}</b><span>总时长(分)</span></div>
          <div class="ms-stat"><b>{{ stats.totalMeditations }}</b><span>总次数</span></div>
          <div class="ms-stat"><b>{{ stats.monthlyMeditations }}</b><span>本月</span></div>
          <div class="ms-stat"><b>{{ stats.streak }}</b><span>连续天数</span></div>
          <div class="ms-stat"><b>{{ stats.bestStreak }}</b><span>最长连续</span></div>
          <div class="ms-stat"><b>{{ stats.releaseCompletionRate }}%</b><span>释怀完成率</span></div>
        </div>

        <div v-if="stats.meditationTypeDistribution.length" class="ms-block">
          <h5 class="ms-block-title">类型分布</h5>
          <div class="ms-bar">
            <div v-for="d in stats.meditationTypeDistribution" :key="d.type"
              class="ms-bar-row">
              <span class="ms-bar-label">{{ MEDITATION_TYPE_META[d.type]?.icon }} {{ MEDITATION_TYPE_META[d.type]?.label }}</span>
              <span class="ms-bar-track"><span class="ms-bar-fill" :style="{ width: typeWidth(d) + '%' }"></span></span>
              <span class="ms-bar-val">{{ d.count }} 次 · {{ d.minutes }} 分</span>
            </div>
          </div>
        </div>

        <div class="ms-block">
          <h5 class="ms-block-title">近 7 日澄明趋势</h5>
          <div class="ms-trend">
            <div v-for="t in lastTrend" :key="t.date" class="ms-trend-day">
              <span class="ms-trend-bar" :style="{ height: trendHeight(t) + '%', background: CLARITY_LEVEL_META[t.level]?.color }"></span>
              <span class="ms-trend-wd">{{ weekday(t.date) }}</span>
            </div>
          </div>
        </div>

        <div class="ms-dash-foot">
          <span>今日冥想建议：{{ MEDITATION_TYPE_META[stats.recommendedType]?.description }}</span>
        </div>
      </div>
      <p v-else class="ms-empty">暂无数据，先完成一场冥想或释怀吧。</p>
    </section>

    <!-- ── 冥想序列（INCR-457：light-practice 引擎的多步课程，此前无任何 UI 消费） ── -->
    <section v-if="tab === 'sequence'" class="ms-card">
      <MeditationSequencePanel />
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted, watch } from 'vue'
import { useLightPavilion, useGuidedMeditation, useReleaseRituals, useClarityDashboard, STEP_PHASE_META } from '../modules/light'
import { MEDITATION_TYPE_META, RELEASE_METHOD_META, CLARITY_LEVEL_META } from '../modules/light/types'
import type { MeditationType } from '../modules/light/types'
import type { GuidedMeditation, ReleaseRitual, ClarityStats } from '../modules/light'
import MeditationSequencePanel from './MeditationSequencePanel.vue'

const TABS = [
  { key: 'meditate', icon: '🧘', label: '引导冥想' },
  { key: 'release', icon: '🕊️', label: '释怀仪式' },
  { key: 'clarity', icon: '💎', label: '澄明仪表' },
  { key: 'sequence', icon: '🧭', label: '冥想序列' },
] as const
type TabKey = typeof TABS[number]['key']

const pavilion = useLightPavilion()
const guided = useGuidedMeditation()
const ritualsSet = useReleaseRituals()
const dash = useClarityDashboard()

const tab = ref<TabKey>('meditate')
function switchTab(k: TabKey) {
  if (k !== 'meditate') exitPlayer()
  ritualDetail.value = null
  tab.value = k
}

const typeOptions = [{ key: '__all__', icon: '☀️', label: '全部' },
  ...(Object.entries(MEDITATION_TYPE_META) as [MeditationType, { label: string; icon: string }][]).map(([key, v]) => ({ key, icon: v.icon, label: v.label }))]
const difficultyOptions = [
  { key: '__all__', label: '全部' },
  { key: 'beginner', label: '🌱 初学者' },
  { key: 'intermediate', label: '🌿 进阶' },
  { key: 'advanced', label: '🌳 深入' },
]
const typeFilter = ref('__all__')
const diffFilter = ref('__all__')

const meditations = computed(() => guided.getGuidedMeditations())
const filtered = computed(() => meditations.value.filter(m =>
  (typeFilter.value === '__all__' || m.type === typeFilter.value) &&
  (diffFilter.value === '__all__' || m.difficulty === diffFilter.value)))

function difficultyLabel(d: string) {
  const map: Record<string, string> = { beginner: '初学者', intermediate: '进阶', advanced: '深入' }
  return map[d] || d
}

// ---- 播放器 ----
const active = ref<GuidedMeditation | null>(null)
const stepIndex = ref(0)
const secondsLeft = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

const step = computed(() => active.value?.steps[stepIndex.value])
const isLast = computed(() => !!active.value && stepIndex.value >= active.value.steps.length - 1)
const stepProgress = computed(() => {
  if (!step.value) return 0
  return Math.round(((step.value.durationSeconds - secondsLeft.value) / step.value.durationSeconds) * 100)
})

function selectMeditation(m: GuidedMeditation) {
  active.value = m
  stepIndex.value = 0
  secondsLeft.value = m.steps[0].durationSeconds
  startTimer()
}

function startTimer() {
  stopTimer()
  timer = setInterval(() => {
    if (secondsLeft.value > 0) {
      secondsLeft.value--
      return
    }
    nextStep()
  }, 1000)
}

function stopTimer() {
  if (timer) { clearInterval(timer); timer = null }
}

function resetStepTimer(i: number) {
  const s = active.value?.steps[i]
  secondsLeft.value = s ? s.durationSeconds : 0
}

function nextStep() {
  if (!active.value) return
  if (isLast.value) { completePractice(); return }
  stepIndex.value++
  resetStepTimer(stepIndex.value)
}

function prevStep() {
  if (stepIndex.value > 0) {
    stepIndex.value--
    resetStepTimer(stepIndex.value)
  }
}

function exitPlayer() {
  stopTimer()
  active.value = null
}

function completePractice() {
  if (!active.value) return
  stopTimer()
  pavilion.recordMeditation(active.value.type, active.value.duration, '纷扰', '宁静')
  lastCompleted.value = active.value
  active.value = null
}

const lastCompleted = ref<GuidedMeditation | null>(null)

function formatTime(s: number) {
  const m = Math.floor(s / 60); const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}
watch(lastCompleted, c => {
  if (c) {
    setTimeout(() => { lastCompleted.value = null }, 4000)
  }
}, { immediate: true })

onUnmounted(stopTimer)

// ---- 释怀仪式 ----
const ritualDetail = ref<ReleaseRitual | null>(null)
const checklist = ref<boolean[]>([])
const rituals = computed(() => ritualsSet.getRituals())

function methodMeta(r: ReleaseRitual) {
  const meta = RELEASE_METHOD_META[r.method]
  return meta ? `${meta.label} · ${meta.ritual}` : r.method
}
function methodIcon(m: string) { return RELEASE_METHOD_META[m]?.icon || '🕊️' }

function openRitual(r: ReleaseRitual) {
  ritualDetail.value = r
  checklist.value = r.steps.map(() => false)
}
function toggleCheck(i: number) { checklist.value[i] = !checklist.value[i] }
const allChecked = computed(() => checklist.value.length > 0 && checklist.value.every(Boolean))

function completeRitual() {
  if (!ritualDetail.value) return
  pavilion.release(ritualDetail.value.name, ritualDetail.value.method, '释怀')
  ritualDetail.value = null
}

// ---- 澄明仪表 ----
const clarity = computed(() => pavilion.lightState.value)
const clarityLabel = computed(() => CLARITY_LEVEL_META[clarity.value?.clarity]?.label || '平和')
const clarityIcon = computed(() => CLARITY_LEVEL_META[clarity.value?.clarity]?.icon || '🌤️')

const stats = computed<ClarityStats | null>(() => {
  if (!pavilion.meditations.value.length && !pavilion.releases.value.length) return null
  return dash.computeClarityStats(pavilion.meditations.value, pavilion.releases.value, pavilion.lightState.value)
})

const typeWidth = (d: { count: number; minutes: number }) => {
  if (!stats.value?.meditationTypeDistribution?.length) return 0
  const max = Math.max(...stats.value.meditationTypeDistribution.map(x => x.count))
  return max > 0 ? (d.count / max) * 100 : 0
}
const lastTrend = computed(() => stats.value?.clarityTrend?.slice(-7) || [])
const trendHeight = (t: { score: number }) => Math.max(8, Math.min(100, (t.score / 90) * 100))
function weekday(d: string) { return ['日', '一', '二', '三', '四', '五', '六'][new Date(d).getDay()] }
</script>

<style scoped>
.med-studio { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.ms-card { background: rgba(20, 26, 40, 0.62); border: 1px solid rgba(var(--accent-rgb), .16); border-radius: var(--hf-r-lg); padding: var(--hf-s-lg); }
.ms-card + .ms-card { margin-top: var(--hf-s-xxs); }

.ms-head { display: flex; align-items: center; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.ms-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: #e8edf5; letter-spacing: 1px; }
.ms-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.ms-clarity { margin-left: auto; display: flex; align-items: center; gap: var(--hf-s-xs); background: rgba(120, 140, 200, 0.14); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); font-size: var(--hf-f-sm); color: #cfd8ef; }
.ms-clarity-icon { font-size: var(--hf-icon-micro); }
.ms-clarity-label { font-weight: var(--hf-fw-semibold); }

.ms-tabs { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.ms-tab { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-pill); border: 1px solid rgba(140, 160, 200, 0.18); background: transparent; color: #aab6c9; font-size: var(--hf-f-sm); cursor: pointer; transition: all calc(var(--hf-motion-md) - 20ms); }
.ms-tab:hover { background: rgba(120, 140, 200, 0.12); }
.ms-tab.active { background: linear-gradient(135deg, #5b7bd8, #7c5cd8); color: var(--hf-white); border-color: transparent; }

.ms-filters { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); }
.ms-fgroup { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.ms-fglabel { font-size: var(--hf-f-xs); color: #7c86a0; width: 34px; flex: none; }
.ms-chip { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(140, 160, 200, 0.18); background: transparent; color: #aab6c9; font-size: var(--hf-f-xs); cursor: pointer; transition: all var(--hf-motion-sm); }
.ms-chip:hover { background: rgba(120, 140, 200, 0.1); }
.ms-chip.active { background: rgba(90, 120, 220, 0.22); border-color: #6b86d8; color: #dbe3f7; }

.ms-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: var(--hf-s-md); }
.ms-item { background: rgba(30, 38, 58, 0.55); border: 1px solid rgba(150, 170, 210, 0.1); border-radius: var(--hf-r-md); padding: var(--hf-s-md); cursor: pointer; transition: all calc(var(--hf-motion-md) - 20ms); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.ms-item:hover { border-color: rgba(120, 150, 230, 0.45); transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25); }
.ms-item-top { display: flex; align-items: center; justify-content: space-between; }
.ms-item-icon { font-size: var(--hf-icon-md); }
.ms-item-dur { font-size: var(--hf-f-xs); color: #7fa8d8; background: rgba(80, 120, 200, 0.14); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); }
.ms-item-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-base); color: #e6ebf6; }
.ms-item-desc { margin: 0; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.ms-item-tags, .ms-item-scen { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.ms-tag { font-size: var(--hf-f-xs); color: #93a3c4; background: rgba(120, 140, 200, 0.1); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); }
.ms-begin { font-size: var(--hf-f-sm); color: #6b86d8; font-weight: var(--hf-fw-semibold); margin-top: var(--hf-s-xs); }
.ms-empty { color: #7c86a0; font-size: var(--hf-f-sm); text-align: center; padding: var(--hf-s-2xl) 0; }

/* player */
.ms-player { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.ms-phead { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.ms-ptitle { margin: 0; font-size: var(--hf-f-md); color: #e9edf8; }
.ms-psub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.ms-btn-ghost { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--accent-rgb), .2); background: transparent; color: var(--accent-text); font-size: var(--hf-f-sm); cursor: pointer; }
.ms-btn-ghost:hover:not(:disabled) { background: rgba(var(--accent-rgb), .12); }
.ms-btn-ghost:disabled { opacity: .4; cursor: not-allowed; }
.ms-btn-primary { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-pill); border: none; background: linear-gradient(135deg, var(--accent), var(--accent)); color: var(--hf-white); font-size: var(--hf-f-sm); cursor: pointer; font-weight: var(--hf-fw-semibold); }
.ms-btn-primary:disabled { opacity: .45; cursor: not-allowed; }

.ms-step { text-align: center; padding: var(--hf-s-2xl) var(--hf-s-lg); background: rgba(30, 40, 70, 0.5); border-radius: var(--hf-r-lg); display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); }
.ms-step-icon { font-size: var(--hf-icon-2xl); }
.ms-step-phase { font-size: var(--hf-f-xs); color: #7fa8d8; letter-spacing: 2px; }
.ms-step-text { font-size: var(--hf-f-md); color: #eef1fa; max-width: 480px; line-height: 1.7; }
.ms-countdown { font-size: var(--hf-f-3xl); font-weight: var(--hf-fw-light); color: #cfd8ef; font-variant-numeric: tabular-nums; }
.ms-progress { width: 100%; max-width: 380px; height: 6px; border-radius: var(--hf-r-pill); background: rgba(120, 140, 200, 0.16); overflow: hidden; }
.ms-progress-fill { height: 100%; background: linear-gradient(90deg, #5b7bd8, #8a6cd8); border-radius: var(--hf-r-pill); transition: width var(--hf-motion-2xl) var(--hf-ease-linear); }
.ms-pfoot { display: flex; justify-content: space-between; }

/* release */
.ms-lead { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.ms-ritual-detail { display: flex; flex-direction: column; gap: var(--hf-s-lg); }
.ms-prep { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.ms-prep-label { font-size: var(--hf-f-xs); color: #7c86a0; }
.ms-prep-tags { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.ms-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.ms-step-item { display: flex; align-items: flex-start; gap: var(--hf-s-md); }
.ms-check { flex: none; width: 26px; height: 26px; border-radius: 50%; border: 1px solid rgba(140, 160, 200, 0.3); background: transparent; color: #9fb0d4; font-size: var(--hf-f-sm); cursor: pointer; transition: all var(--hf-motion-sm); }
.ms-check.done { background: #5b7bd8; border-color: #5b7bd8; color: var(--hf-white); }
.ms-step-item .ms-step-text { font-size: var(--hf-f-base); text-align: left; color: #cdd6ec; line-height: 1.6; max-width: none; }
.ms-step-item .ms-step-text.done { color: #7c86a0; text-decoration: line-through; }
.ms-ritual-actions { display: flex; justify-content: flex-end; }

/* dashboard */
.ms-dash { display: flex; flex-direction: column; gap: var(--hf-s-lg); }
.ms-dash-hero { display: flex; align-items: center; gap: var(--hf-s-md); background: linear-gradient(135deg, rgba(91, 123, 216, 0.18), rgba(124, 92, 216, 0.14)); border: 1px solid rgba(130, 150, 220, 0.2); border-radius: var(--hf-r-lg); padding: var(--hf-s-md) var(--hf-s-lg); }
.ms-dash-icon { font-size: var(--hf-icon-2xl); }
.ms-dash-label { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: #e9edf8; }
.ms-dash-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); margin-top: var(--hf-s-xxs); }
.ms-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr)); gap: var(--hf-s-sm); }
.ms-stat { background: rgba(30, 38, 58, 0.5); border-radius: var(--hf-r-md); padding: var(--hf-s-md); text-align: center; }
.ms-stat b { display: block; font-size: var(--hf-f-xl); color: #e3e8f6; }
.ms-stat span { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.ms-block-title { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-sm); color: #9dabc9; font-weight: var(--hf-fw-semibold); }
.ms-bar { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.ms-bar-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: #aab6c9; }
.ms-bar-label { flex: none; width: 110px; }
.ms-bar-track { flex: 1; height: 8px; border-radius: var(--hf-r-pill); background: rgba(120, 140, 200, 0.14); overflow: hidden; }
.ms-bar-fill { display: block; height: 100%; background: linear-gradient(90deg, #5b7bd8, #8a6cd8); border-radius: var(--hf-r-pill); transition: width var(--hf-motion-xl); }
.ms-bar-val { flex: none; width: 92px; text-align: right; color: #7fa8d8; }
.ms-trend { display: flex; align-items: flex-end; gap: var(--hf-s-xs); height: 100px; }
.ms-trend-day { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: var(--hf-s-xs); height: 100%; }
.ms-trend-bar { width: 100%; max-width: 26px; border-radius: var(--hf-r-xs) var(--hf-r-xs) var(--hf-r-hair) var(--hf-r-hair); transition: height var(--hf-motion-xl); }
.ms-trend-wd { font-size: var(--hf-f-xs); color: #7c86a0; }
.ms-dash-foot { font-size: var(--hf-f-xs); color: #7fa8d8; border-top: 1px solid rgba(120, 140, 200, 0.14); padding-top: var(--hf-s-md); }
</style>