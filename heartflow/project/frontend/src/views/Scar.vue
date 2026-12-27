<template>
  <!-- 来源：蓝图内部规格 · 工痕（P20-3 愈合旅程 / 叙事增强 / 愈合阶段追踪），非外部 App 借鉴；借鉴台账（E:/Heartflow/借鉴分析/借鉴落地台账.md）无工痕对应外部 App 映射，L1 标注已补。 -->
  <div :class="entranceClass" ref="entranceRef" class="view-entrance sc">
    <!-- 氛围背景层：锻炉工痕 -->
    <div data-enter class="sc-ambient" aria-hidden="true">
      <div class="sc-glow sc-glow--top"></div>
      <div class="sc-glow sc-glow--bottom"></div>
      <div class="sc-forge-svg" aria-hidden="true">
        <svg viewBox="0 0 400 600" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="1" opacity="0.04">
            <path d="M120,480 L120,380 Q120,360 140,360 L260,360 Q280,360 280,380 L280,480 Z" />
            <path d="M100,510 L100,480 L300,480 L300,510 Z" />
            <path d="M160,360 L160,300 Q160,280 180,280 L220,280 Q240,280 240,300 L240,360" />
            <path d="M150,280 L150,260 Q150,240 170,240 L230,240 Q250,240 250,260 L250,280" />
            <rect x="190" y="220" width="20" height="20" rx="4" />
          </g>
          <g stroke="currentColor" stroke-width="0.8" opacity="0.03">
            <path d="M310,280 Q340,260 350,220 Q355,200 340,190" />
            <path d="M320,300 Q360,280 370,230 Q375,200 355,180" />
            <path d="M300,320 Q330,310 345,270 Q355,240 350,210" />
            <path d="M290,340 Q320,330 335,290 Q345,260 340,230" />
          </g>
          <g fill="currentColor" opacity="0.03">
            <circle cx="330" cy="200" r="2" />
            <circle cx="350" cy="180" r="1.5" />
            <circle cx="320" cy="170" r="1" />
            <circle cx="360" cy="210" r="1.2" />
            <circle cx="340" cy="160" r="0.8" />
            <circle cx="310" cy="190" r="1.5" />
          </g>
          <g opacity="0.025">
            <path d="M160,510 Q180,490 200,510 Q220,530 240,510 Q260,490 280,510" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M140,530 Q170,500 200,530 Q230,560 260,530 Q290,500 320,530" fill="none" stroke="currentColor" stroke-width="1" />
          </g>
        </svg>
      </div>
      <div class="sc-ember sc-e-1"></div>
      <div class="sc-ember sc-e-2"></div>
      <div class="sc-ember sc-e-3"></div>
      <div class="sc-ember sc-e-4"></div>
      <div class="sc-ember sc-e-5"></div>
      <div class="sc-ember sc-e-6"></div>
    </div>

      <div class="sc-anvil-wrap">
        <!-- 点击砧板触发锻打 -->
        <div
          class="sc-anvil-svg"
          :class="{ 'sc-anvil--strike': isStriking }"
          role="button"
          tabindex="0"
          aria-label="锻打砧板"
          @click="strikeAnvil"
          @keydown.enter="strikeAnvil"
          @keydown.space.prevent="strikeAnvil"
        >
          <div class="sc-anvil-spark" v-if="showSpark">
            <svg viewBox="0 0 400 200" fill="none" xmlns="http://www.w3.org/2000/svg">
              <g class="sc-spark-particle sc-spark-p1" fill="#e8c060">
                <circle cx="200" cy="80" r="3" />
              </g>
              <g class="sc-spark-particle sc-spark-p2" fill="#f0a050">
                <circle cx="220" cy="90" r="2" />
              </g>
              <g class="sc-spark-particle sc-spark-p3" fill="#e8c060">
                <circle cx="180" cy="100" r="2" />
              </g>
              <g class="sc-spark-particle sc-spark-p4" fill="#f0c080">
                <circle cx="210" cy="70" r="1.5" />
              </g>
              <g class="sc-spark-particle sc-spark-p5" fill="#e8c060">
                <circle cx="190" cy="85" r="1.5" />
              </g>
              <g class="sc-spark-particle sc-spark-p6" fill="#f0a050">
                <circle cx="230" cy="80" r="1.5" />
              </g>
              <g class="sc-spark-particle sc-spark-p7" fill="#e8c060">
                <circle cx="170" cy="75" r="1" />
              </g>
              <g class="sc-spark-particle sc-spark-p8" fill="#f0c080">
                <circle cx="215" cy="95" r="1" />
              </g>
            </svg>
          </div>
          <svg viewBox="0 0 400 200" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g stroke="currentColor" stroke-width="1.5" opacity="0.06">
              <path d="M120,120 L120,80 Q120,60 140,60 L260,60 Q280,60 280,80 L280,120 Z" />
              <path d="M100,140 L100,120 L300,120 L300,140 Z" />
              <path d="M160,60 L160,30 Q160,20 170,20 L230,20 Q240,20 240,30 L240,60" />
              <path d="M310,60 L340,60 L340,80 L310,80 Z" />
              <line x1="325" y1="80" x2="325" y2="110" />
            </g>
            <g fill="currentColor" opacity="0.04">
              <circle cx="275" cy="55" r="3" />
              <circle cx="290" cy="45" r="2" />
              <circle cx="280" cy="35" r="1.5" />
            </g>
          </svg>
          <div class="sc-anvil-hint" :class="{ 'sc-hint--hidden': marks.length > 0 }">点击锻打</div>
        </div>
      </div>

    <!-- Header -->
    <RoomLayout
      title="工痕"
      kicker="工作的身体印记"
      data-enter
    >
      <template #meta>

    <!-- 统计概览 -->
    <section data-enter class="sc-stats">
      <div class="sc-stat">
        <span class="sc-stat-value">{{ marks.length }}</span>
        <span class="sc-stat-label">印记总数</span>
      </div>
      <div class="sc-stat">
        <span class="sc-stat-value">{{ severeCount }}</span>
        <span class="sc-stat-label">重度(≥4)</span>
      </div>
      <div class="sc-stat">
        <span class="sc-stat-value">{{ thisMonthCount }}</span>
        <span class="sc-stat-label">本月新增</span>
      </div>
      <div class="sc-stat">
        <span class="sc-stat-value">{{ bodyPartCount }}</span>
        <span class="sc-stat-label">涉及部位</span>
      </div>
    </section>

      </template>

    <!-- 铸造档案（scar/scar-analytics 引擎：档案概览/锻造节律/铸造健康/温和洞察，INCR-202） -->
    <section data-enter class="sc-archive-section">
      <ScarArchivePanel :marks="marks" />
    </section>

    <!-- 身体部位分布 -->
    <section data-enter class="sc-body-section" v-if="marks.length">
      <h3 class="sc-section-label">🏷 部位分布</h3>
      <div class="sc-body-chart">
        <div v-for="p in bodyDistribution" :key="p.part" class="sc-body-row">
          <span class="sc-body-part">{{ p.part }}</span>
          <div class="sc-body-bar-wrap">
            <div class="sc-body-bar" :style="{ width: p.percent + '%' }" :title="p.count + '道'"></div>
          </div>
          <span class="sc-body-count">{{ p.count }}</span>
        </div>
      </div>
    </section>

    <!-- 添加印记 -->
    <section data-enter class="sc-form-section">
      <h3 class="sc-section-label">{{ editingMark ? '✏ 编辑印记' : '🔨 新印记' }}</h3>
      <div class="sc-form">
        <div class="sc-form-row">
          <select v-model="formPart" class="sc-input sc-select" aria-label="印记部位" >
            <option value="" disabled>选择部位</option>
            <option v-for="p in bodyParts" :key="p" :value="p">{{ p }}</option>
          </select>
          <div class="sc-severity-group">
            <span class="sc-severity-label">严重度</span>
            <button
              v-for="n in 5" :key="n"
              :class="['sc-severity-btn', { active: formSeverity >= n }]"
              @click="formSeverity = n"
              :title="n + '级'"
            >{{ n }}</button>
          </div>
        </div>
        <div class="sc-form-row">
          <div class="sc-type-group">
            <span class="sc-type-label">痕迹类型</span>
            <button
              v-for="st in SCAR_TYPES"
              :key="st.type"
              :class="['sc-type-btn', { active: formScarType === st.type }]"
              :style="{ '--type-color': st.color }"
              @click="formScarType = st.type"
              :title="st.label"
            >{{ st.icon }}</button>
          </div>
        </div>
        <div class="sc-form-row">
          <input v-model="formDesc" placeholder="印记描述（如：久坐腰酸）" class="sc-input" :maxlength="displayCfg.noteMaxLength" aria-label="印记描述（如：久坐腰酸）" />
        </div>
        <div class="sc-form-row sc-form-actions">
          <button v-if="editingMark" class="hf-btn sc-btn--cancel" @click="cancelEdit">取消</button>
          <button class="hf-btn hf-btn--primary" @click="saveMark" :disabled="!formValid">
            {{ editingMark ? '更新' : '记录' }}
          </button>
        </div>
      </div>
    </section>

    <!-- 搜索与筛选 -->
    <div data-enter class="sc-filter-bar" v-if="marks.length">
      <div class="sc-search-box">
        <input
          v-model="searchQuery"
          class="sc-search-input"
          placeholder="搜索描述或部位…"
        aria-label="搜索描述或部位" />
      </div>
      <select v-model="filterPart" class="sc-filter-select" aria-label="按部位筛选印记" >
        <option value="">全部部位</option>
        <option v-for="p in bodyParts" :key="p" :value="p">{{ p }}</option>
      </select>
      <div class="sc-severity-filter">
        <span class="sc-sev-filter-label">严重度</span>
        <button
          :class="['sc-sev-btn', { active: filterSeverityMin === 0 }]"
          @click="filterSeverityMin = 0; filterSeverityMax = 0"
        >全部</button>
        <button
          :class="['sc-sev-btn', { active: filterSeverityMin === 1 && filterSeverityMax === 2 }]"
          @click="filterSeverityMin = 1; filterSeverityMax = 2"
        >1-2轻</button>
        <button
          :class="['sc-sev-btn', { active: filterSeverityMin === 3 && filterSeverityMax === 3 }]"
          @click="filterSeverityMin = 3; filterSeverityMax = 3"
        >3中</button>
        <button
          :class="['sc-sev-btn', { active: filterSeverityMin === 4 && filterSeverityMax === 5 }]"
          @click="filterSeverityMin = 4; filterSeverityMax = 5"
        >4-5重</button>
      </div>
      <select v-model="sortBy" class="sc-filter-select" aria-label="印记排序方式" >
        <option value="date-newest">最新优先</option>
        <option value="date-oldest">最早优先</option>
        <option value="severity-desc">严重度最高</option>
        <option value="severity-asc">严重度最低</option>
      </select>
    </div>

    <!-- 痕迹类型分布 -->
    <section data-enter class="sc-type-section" v-if="marks.length">
      <h3 class="sc-section-label">🔍 痕迹类型分布</h3>
      <div class="sc-type-distribution">
        <div v-for="item in typeDistribution" :key="item.type" class="sc-type-row">
          <span class="sc-type-row-icon">{{ item.icon }}</span>
          <span class="sc-type-row-label">{{ item.label }}</span>
          <div class="sc-type-bar-bg">
            <div class="sc-type-bar-fill" :style="{ width: item.percent + '%', background: item.color }"></div>
          </div>
          <span class="sc-type-row-count">{{ item.count }}</span>
        </div>
      </div>
    </section>

    <!-- 印记时间线（含演化动画） -->
    <section data-enter class="sc-timeline-section" v-if="filteredMarks.length">
      <h3 class="sc-section-label">
        📜 印记时间线
        <span class="sc-timeline-count">{{ filteredMarks.length }} 道</span>
      </h3>
      <div class="sc-timeline">
        <div
          v-for="m in filteredMarks"
          :key="m.id"
          class="sc-timeline-item"
          :class="'sc-tl-state--' + getScarState(m.at)"
        >
          <div class="sc-timeline-dot" :style="dotStyle(m.severity)"></div>
          <div class="sc-timeline-card">
            <div class="sc-timeline-header">
              <span class="sc-timeline-part">{{ m.bodyPart }}</span>
              <span class="sc-timeline-type-icon" :style="{ color: SCAR_TYPES.find(t => t.type === m.scarType)?.color }">
                {{ SCAR_TYPES.find(t => t.type === m.scarType)?.icon }}
              </span>
              <span class="sc-timeline-state" :class="`sc-state--${getScarState(m.at)}`">
                {{ SCAR_STATES.find(s => s.state === getScarState(m.at))?.label }}
              </span>
              <span class="sc-timeline-severity">
                <span v-for="n in m.severity" :key="n" class="sc-timeline-fire">🔥</span>
              </span>
              <span class="sc-timeline-date">{{ fmt(m.at) }}</span>
            </div>
            <p class="sc-timeline-desc">{{ m.description }}</p>
            <!-- 愈合进度条 -->
            <div class="sc-heal-bar-wrap">
              <div class="sc-heal-bar" :style="{ width: healProgress(m.at) + '%' }"></div>
            </div>
            <div class="sc-timeline-actions">
              <button aria-label="编辑标记" class="sc-timeline-btn" @click="editMark(m)">✏</button>
              <button aria-label="删除标记" class="sc-timeline-btn sc-timeline-btn--del" @click="deleteMark(m.id)"><UiIcon name="close" /></button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 愈合旅程面板 -->
    <section data-enter class="sc-journey-section" v-if="marks.length">
      <h3 class="sc-section-label">🦋 愈合旅程</h3>
      <div class="sc-journey-card">
        <div class="sc-journey-stage">
          <span class="sc-journey-stage-icon">{{ healingJourney.getStageInfo(journeyData.currentStage)?.icon || '👁️' }}</span>
          <div class="sc-journey-stage-info">
            <span class="sc-journey-stage-label">{{ healingJourney.getStageInfo(journeyData.currentStage)?.label || journeyData.currentStage }}</span>
            <span class="sc-journey-stage-desc">{{ healingJourney.getStageInfo(journeyData.currentStage)?.description || '' }}</span>
          </div>
          <div class="sc-journey-stage-progress">
            <span class="sc-journey-progress-value">{{ journeyData.stageProgress }}%</span>
            <div class="sc-journey-progress-bar">
              <div class="sc-journey-progress-fill" :style="{ width: journeyData.stageProgress + '%' }"></div>
            </div>
          </div>
        </div>
        <div class="sc-journey-meta">
          <div class="sc-journey-stat">
            <span class="sc-journey-stat-value">{{ journeyData.totalMarks }}</span>
            <span class="sc-journey-stat-label">印记总数</span>
          </div>
          <div class="sc-journey-stat">
            <span class="sc-journey-stat-value">{{ journeyData.transformedCount }}</span>
            <span class="sc-journey-stat-label">已转化</span>
          </div>
          <div class="sc-journey-stat">
            <span class="sc-journey-stat-value">{{ journeyData.resilienceScore }}</span>
            <span class="sc-journey-stat-label">韧性评分</span>
          </div>
        </div>
        <!-- 里程碑进度 -->
        <div class="sc-journey-milestones">
          <span class="sc-journey-milestone-title">里程碑</span>
          <div class="sc-journey-milestone-list">
            <div
              v-for="ms in journeyData.milestones"
              :key="ms.id"
              class="sc-journey-milestone-item"
              :class="{ 'sc-milestone--achieved': ms.achieved }"
            >
              <span class="sc-milestone-dot" :class="{ 'sc-milestone-dot--done': ms.achieved }"></span>
              <span class="sc-milestone-name">{{ ms.name }}</span>
            </div>
          </div>
        </div>
        <!-- 下一步建议 -->
        <div class="sc-journey-next" v-if="journeyData.nextSteps.length">
          <span class="sc-journey-next-title">下一步</span>
          <ul class="sc-journey-next-list">
            <li v-for="(step, i) in journeyData.nextSteps" :key="i">{{ step }}</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- 叙事增强面板 -->
    <section data-enter class="sc-narrative-section" v-if="marks.length">
      <h3 class="sc-section-label">📖 叙事增强</h3>
      <div class="sc-narrative-card">
        <div class="sc-narrative-mode">
          <span class="sc-narrative-mode-icon">{{ narrative.getPatternInfo(narrativeData.primaryPattern.pattern)?.icon || '📖' }}</span>
          <div class="sc-narrative-mode-info">
            <span class="sc-narrative-mode-label">{{ narrative.getPatternInfo(narrativeData.primaryPattern.pattern)?.label || narrativeData.primaryPattern.pattern }}</span>
            <span class="sc-narrative-mode-score">匹配度 {{ Math.round(narrativeData.primaryPattern.score * 100) }}%</span>
          </div>
        </div>
        <div class="sc-narrative-meta">
          <div class="sc-narrative-stat">
            <span class="sc-narrative-stat-label">叙事基调</span>
            <span class="sc-narrative-stat-value">{{ TONE_LABELS[narrativeData.tone] || narrativeData.tone }}</span>
          </div>
          <div class="sc-narrative-stat">
            <span class="sc-narrative-stat-label">叙事成熟度</span>
            <span class="sc-narrative-stat-value">{{ narrativeData.maturity }}/100</span>
          </div>
        </div>
        <!-- 关键主题 -->
        <div class="sc-narrative-themes" v-if="narrativeData.themes.length">
          <span class="sc-narrative-themes-label">关键主题</span>
          <div class="sc-narrative-theme-tags">
            <span v-for="t in narrativeData.themes" :key="t" class="sc-narrative-theme-tag">{{ t }}</span>
          </div>
        </div>
        <!-- 叙事弧线 -->
        <div class="sc-narrative-arc">
          <span class="sc-narrative-arc-label">叙事弧线</span>
          <div class="sc-narrative-arc-flow">
            <div class="sc-arc-node">
              <span class="sc-arc-node-label">起点</span>
              <span class="sc-arc-node-text">{{ narrativeData.narrativeArc.origin }}</span>
            </div>
            <div class="sc-arc-connector">
              <span class="sc-arc-arrow">→</span>
            </div>
            <div class="sc-arc-node">
              <span class="sc-arc-node-label">转折</span>
              <span class="sc-arc-node-text">{{ narrativeData.narrativeArc.turningPoint }}</span>
            </div>
            <div class="sc-arc-connector">
              <span class="sc-arc-arrow">→</span>
            </div>
            <div class="sc-arc-node">
              <span class="sc-arc-node-label">结局</span>
              <span class="sc-arc-node-text">{{ narrativeData.narrativeArc.resolution }}</span>
            </div>
          </div>
          <span class="sc-arc-type" :class="'sc-arc-type--' + narrativeData.narrativeArc.type">{{ ARC_TYPE_LABELS[narrativeData.narrativeArc.type] || narrativeData.narrativeArc.type }}</span>
        </div>
        <!-- 增强建议 -->
        <div class="sc-narrative-suggestions" v-if="narrativeData.suggestions.length">
          <span class="sc-narrative-suggestions-label">增强建议</span>
          <div class="sc-narrative-suggestion-list">
            <div v-for="(s, i) in narrativeData.suggestions" :key="i" class="sc-narrative-suggestion-item" :class="'sc-suggestion--' + s.priority">
              <span class="sc-suggestion-type">{{ SUGGESTION_TYPE_LABELS[s.type] }}</span>
              <span class="sc-suggestion-title">{{ s.title }}</span>
              <p class="sc-suggestion-advice">{{ s.advice }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 伤痕可视化面板（INCR-161：补挂载 claim-but-orphan 面板） -->
    <section data-enter class="sc-viz-section" v-if="marks.length">
      <ScarVisualizationPanel />
    </section>

    <!-- 伤痕因果链面板（INCR-171：补挂载孤儿面板，引擎 causal-chain.ts 完备） -->
    <section data-enter class="sc-ccp-section" v-if="marks.length">
      <CausalChainPanel :marks="adaptedMarks" />
    </section>

    <!-- 伤痕叙事工坊（scar/scar-story 引擎：故事/匿名社区/伤痕地图/锻造仪式，INCR-203；弃用 ScarNarrativePanel） -->
    <section data-enter class="sc-snw-section">
      <ScarNarrativeWorkshopPanel :marks="adaptedMarks" />
    </section>

    <!-- 愈合预测（scar/healing-predict 引擎：基线/多因子/区间预测，INCR-221 薄委托化） -->
    <section data-enter class="sc-hpp-section">
      <HealingPredictionPanel :marks="adaptedMarks" :growth="growthRecords" />
    </section>

    <!-- 回响闭环（联动清单 #2：印记 ↔ 日志基调 ↔ 未达成目标） -->
    <section data-enter class="sc-echo-section">
      <ScarEchoLoopPanel />
    </section>

    <!-- 空状态 -->
    <EmptyState
      v-if="!marks.length"
      data-enter
      icon="🔨"
      title="锻炉安静，尚无印记。"
      hint="点击右上角砧板，或使用下方表单开始记录"
      :glow="false"
      cta-label=""
    />
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { ref, computed, onMounted } from 'vue'
import { storage } from '../engine/storage'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useHealingJourney } from '../modules/scar/healing-journey'
import { useNarrativeEnhancer } from '../modules/scar/narrative-enhancer'
import { useScarMarks } from '../modules/scar/marks'
import type { GrowthRecord } from '../modules/scar/types'
import { SCAR_STORAGE_KEYS } from '../modules/scar/types'
import type { ScarMark } from '../modules/scar/marks'
import {
  getScarState, healProgress, dotStyle, fmt,
  SCAR_TYPES, SCAR_STATES, TONE_LABELS, ARC_TYPE_LABELS, SUGGESTION_TYPE_LABELS, BODY_PARTS,
} from '../modules/scar/scar-meta'
import { useScarStats } from '../modules/scar/use-scar-stats'
import { useScarInput } from '../modules/scar/use-scar-input'
import ScarVisualizationPanel from '../components/ScarVisualizationPanel.vue'
import CausalChainPanel from '../components/CausalChainPanel.vue'
import ScarArchivePanel from '../components/ScarArchivePanel.vue'
import ScarNarrativeWorkshopPanel from '../components/ScarNarrativeWorkshopPanel.vue'
import HealingPredictionPanel from '../components/HealingPredictionPanel.vue'
import ScarEchoLoopPanel from '../components/ScarEchoLoopPanel.vue'
const { entranceRef, entranceClass } = useViewEntrance()
const healingJourney = useHealingJourney()
const narrative = useNarrativeEnhancer()
const scarMarks = useScarMarks()
const displayCfg = storage.getConfig().display

const growthRecords = ref<GrowthRecord[]>([])
onMounted(() => {
  scarMarks.load()
  growthRecords.value = storage.getKV<GrowthRecord[]>(SCAR_STORAGE_KEYS.GROWTH, [])
})

const bodyParts = BODY_PARTS
const marks = scarMarks.marks
function saveMarks(list: ScarMark[]) { scarMarks.save(list) }

const stats = useScarStats({
  marks,
  trackJourney: healingJourney.trackJourney,
  enhanceNarrative: narrative.enhanceNarrative,
})
const {
  severeCount, thisMonthCount, bodyPartCount, bodyDistribution, typeDistribution,
  adaptedMarks, journeyData, narrativeData,
} = stats
const input = useScarInput({ marks, saveMarks })
const {
  formPart, formSeverity, formDesc, formScarType, editingMark,
  isStriking, showSpark, formValid, saveMark, editMark, cancelEdit, deleteMark, strikeAnvil,
} = input

// 搜索与筛选
const searchQuery = ref('')
const filterPart = ref('')
const filterSeverityMin = ref(0)
const filterSeverityMax = ref(0)
const sortBy = ref('date-newest')

const filteredMarks = computed(() => {
  let result = [...marks.value]
  if (filterPart.value) result = result.filter(m => m.bodyPart === filterPart.value)
  if (filterSeverityMin.value > 0 || filterSeverityMax.value > 0) {
    result = result.filter(m => m.severity >= filterSeverityMin.value && m.severity <= filterSeverityMax.value)
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    result = result.filter(m =>
      m.description.toLowerCase().includes(q) || m.bodyPart.toLowerCase().includes(q)
    )
  }
  result.sort((a, b) => {
    switch (sortBy.value) {
      case 'date-oldest': return a.at.localeCompare(b.at)
      case 'severity-desc': return b.severity - a.severity
      case 'severity-asc': return a.severity - b.severity
      default: return b.at.localeCompare(a.at)
    }
  })
  return result
})
</script>



<style scoped>
/* =========================================================
   Forge / Workshop Theme — 工痕 (Scar)
   Color: #c48a6a | Warm copper
   ========================================================= */
:root { --sc-accent: #c48a6a; --sc-bg: #0d0b09; }

/* ---- Root ---- */
.sc {
  max-width: 640px; margin: 0 auto;
  min-height: 100%;
  background: transparent;
  position: relative; overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 640px, wide screens follow user setting */
@media (min-width: 1024px) {
  .sc { max-width: var(--hf-content-width-wide, 860px); }
}
  .sc :deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

/* ---- Ambient ---- */
.sc-ambient {
  position: absolute; inset: 0; pointer-events: none; z-index: var(--hf-z-base); overflow: hidden;
}
.sc-glow {
  position: absolute; border-radius: 50%; pointer-events: none;
}
.sc-glow--top {
  top: -10%; left: 50%; transform: translateX(-50%);
  width: 600px; height: 500px;
  background: radial-gradient(ellipse, rgba(196,138,106,0.08) 0%, transparent 70%);
}
.sc-glow--bottom {
  bottom: -10%; right: -10%;
  width: 400px; height: 400px;
  background: radial-gradient(circle, rgba(196,138,106,0.05) 0%, transparent 70%);
}
.sc-forge-svg {
  position: absolute; bottom: 5%; left: 50%; transform: translateX(-50%);
  width: 100%; max-width: 400px; height: 70%;
  color: var(--sc-accent); opacity: 0.6;
}
.sc-forge-svg svg { width: 100%; height: 100%; }

/* ---- Anvil wrap ---- */
.sc-anvil-wrap {
  position: absolute; top: 12%; right: 5%;
  width: 160px; height: 80px;
  z-index: calc(var(--hf-z-local) - 8);
  /* 交互砧板移出 .sc-ambient（aria-hidden 氛围层）后，显式声明命中，避免被
     RoomLayout(room-header z-index 2) 压住导致手机端点「点击锻打」无响应。 */
  pointer-events: auto;
}

/* ---- Anvil SVG (interactive) ---- */
.sc-anvil-svg {
  position: relative;
  width: 100%; height: 100%;
  color: var(--sc-accent); opacity: 0.9;
  cursor: pointer;
  transition: transform var(--hf-motion-sm) var(--hf-ease-base), opacity var(--hf-motion-xl) var(--hf-ease-base);
}
.sc-anvil-svg:hover {
  opacity: 1;
  transform: scale(1.05);
}
.sc-anvil-svg:active {
  transform: scale(0.95);
}
.sc-anvil-svg:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.6);
  outline-offset: 4px;
  border-radius: var(--hf-r-md);
}
.sc-anvil-svg svg { width: 100%; height: 100%; }
.sc-anvil--strike {
  animation: anvil-strike calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}
@keyframes anvil-strike {
  0% { transform: translateY(0) scale(1); }
  20% { transform: translateY(-6px) scale(1.08); }
  40% { transform: translateY(0) scale(0.95); }
  60% { transform: translateY(-3px) scale(1.02); }
  80% { transform: translateY(0) scale(0.98); }
  100% { transform: translateY(0) scale(1); }
}

/* ---- Spark particles ---- */
.sc-anvil-spark {
  position: absolute; inset: 0;
  z-index: calc(var(--hf-z-local) - 7);
  pointer-events: none;
}
.sc-anvil-spark svg {
  width: 100%; height: 100%;
}
.sc-spark-particle {
  animation: spark-burst calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out) forwards;
}
.sc-spark-p1 { animation-duration: calc(var(--hf-motion-2xl) + 100ms); }
.sc-spark-p2 { animation-duration: calc(var(--hf-motion-2xl) + 50ms); animation-delay: calc(var(--hf-motion-xs) - 50ms); }
.sc-spark-p3 { animation-duration: calc(var(--hf-motion-2xl) + 80ms); animation-delay: 0.03s; }
.sc-spark-p4 { animation-duration: var(--hf-motion-2xl); animation-delay: calc(var(--hf-motion-xs) - 20ms); }
.sc-spark-p5 { animation-duration: calc(var(--hf-motion-2xl) + 100ms); animation-delay: 0.02s; }
.sc-spark-p6 { animation-duration: calc(var(--hf-motion-2xl) + 20ms); animation-delay: calc(var(--hf-motion-xs) - 40ms); }
.sc-spark-p7 { animation-duration: calc(var(--hf-motion-2xl) - 20ms); animation-delay: var(--hf-motion-xs); }
.sc-spark-p8 { animation-duration: calc(var(--hf-motion-2xl) + 40ms); animation-delay: 0.07s; }

@keyframes spark-burst {
  0% {
    transform: translate(0, 0) scale(1);
    opacity: 1;
  }
  100% {
    transform: translate(var(--spark-x, 20px), var(--spark-y, -20px)) scale(0);
    opacity: 0;
  }
}
.sc-spark-p1 { --spark-x: 15px; --spark-y: -25px; }
.sc-spark-p2 { --spark-x: 25px; --spark-y: -10px; }
.sc-spark-p3 { --spark-x: -15px; --spark-y: -20px; }
.sc-spark-p4 { --spark-x: 20px; --spark-y: -30px; }
.sc-spark-p5 { --spark-x: -10px; --spark-y: -15px; }
.sc-spark-p6 { --spark-x: 30px; --spark-y: -15px; }
.sc-spark-p7 { --spark-x: -20px; --spark-y: -25px; }
.sc-spark-p8 { --spark-x: 25px; --spark-y: -5px; }

/* ---- Anvil hint ---- */
.sc-anvil-hint {
  position: absolute; top: -20px; left: 50%; transform: translateX(-50%);
  font-size: var(--hf-f-micro); color: rgba(200, 180, 160, 0.9);
  white-space: nowrap; letter-spacing: 1px;
  transition: opacity calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}
[data-bg="light"] .sc-anvil-hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
.sc-hint--hidden { opacity: 0; }

/* ---- Floating ember particles ---- */
.sc-ember {
  position: absolute; width: 5px; height: 5px; border-radius: 50%;
  background: var(--sc-accent); opacity: 0;
}
.sc-e-1 { left: 15%; top: 30%; animation: float-ember 12s var(--hf-ease-in-out) infinite; }
.sc-e-2 { left: 45%; top: 20%; animation: float-ember 14s var(--hf-ease-in-out) infinite 3s; }
.sc-e-3 { left: 70%; top: 35%; animation: float-ember 16s var(--hf-ease-in-out) infinite 6s; }
.sc-e-4 { left: 25%; top: 55%; animation: float-ember 13s var(--hf-ease-in-out) infinite 2s; }
.sc-e-5 { left: 55%; top: 60%; animation: float-ember 15s var(--hf-ease-in-out) infinite 5s; }
.sc-e-6 { left: 80%; top: 45%; animation: float-ember 11s var(--hf-ease-in-out) infinite 7s; }
@keyframes float-ember {
  0%, 100% { transform: translateY(0) scale(0); opacity: 0; }
  20% { opacity: 0.1; }
  50% { transform: translateY(-80px) scale(1.2); opacity: 0.15; }
  70% { opacity: 0.05; }
}

/* ---- Header ---- */
.sc-header {
  text-align: center; margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.header-ornament {
  display: flex; align-items: center; justify-content: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-lg);
}
.orn-line {
  width: 40px; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(196,138,106,0.4), transparent);
}
.orn-diamond { color: var(--sc-accent); font-size: var(--hf-f-xs); opacity: 0.7; }
.header-kicker {
  font-size: var(--hf-f-xs); color: rgba(196,138,106,0.5); letter-spacing: 3px; margin-bottom: var(--hf-s-sm); text-transform: uppercase;
}
.sc-title { font-size: var(--hf-f-2xl); font-weight: var(--hf-fw-semibold); letter-spacing: 4px; color: var(--sc-accent); }

/* ---- Stats ---- */
.sc-stats {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-stat {
  text-align: center; padding: var(--hf-s-md) var(--hf-s-sm);
  background: rgba(196,138,106,0.04); border-radius: var(--hf-r-md);
  border: 1px solid rgba(196,138,106,0.08);
}
.sc-stat-value { display: block; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: var(--sc-accent); }
.sc-stat-label { display: block; font-size: var(--hf-f-xs); color: rgba(196,138,106,0.85); margin-top: var(--hf-s-xs); }

/* ---- Section label ---- */
.sc-section-label {
  font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: rgba(196,138,106,0.6);
  letter-spacing: 1px; margin-bottom: var(--hf-s-md);
  display: flex; align-items: center; gap: var(--hf-s-sm);
}

/* ---- Body part chart ---- */
.sc-body-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-body-chart {
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
}
.sc-body-row {
  display: flex; align-items: center; gap: var(--hf-s-sm);
}
.sc-body-part {
  width: 28px; font-size: var(--hf-f-xs); color: rgba(196,138,106,0.6); text-align: right;
}
.sc-body-bar-wrap {
  flex: 1; height: 10px; border-radius: var(--hf-r-xs);
  background: rgba(196,138,106,0.06); overflow: hidden;
}
.sc-body-bar {
  height: 100%; border-radius: var(--hf-r-xs);
  background: linear-gradient(90deg, rgba(196,138,106,0.3), var(--sc-accent));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.sc-body-count { font-size: var(--hf-f-xs); color: rgba(196,138,106,0.55); width: 20px; text-align: right; }

/* ---- Type distribution ---- */
.sc-type-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-type-distribution {
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
}
.sc-type-row {
  display: flex; align-items: center; gap: var(--hf-s-sm);
}
.sc-type-row-icon { font-size: var(--hf-icon-micro); width: 20px; text-align: center; }
.sc-type-row-label {
  font-size: var(--hf-f-xs); color: rgba(196,138,106,0.6); width: 28px; text-align: right;
}
.sc-type-bar-bg {
  flex: 1; height: 10px; border-radius: var(--hf-r-xs);
  background: rgba(196,138,106,0.06); overflow: hidden;
}
.sc-type-bar-fill {
  height: 100%; border-radius: var(--hf-r-xs);
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}
.sc-type-row-count { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); width: 20px; text-align: right; }

/* ---- Form ---- */
.sc-form-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-form {
  background: rgba(196,138,106,0.03); border: 1px solid rgba(196,138,106,0.08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg);
}
.sc-form-row {
  display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm);
}
.sc-form-row:last-child { margin-bottom: 0; }
.sc-input {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); font-size: var(--hf-f-sm); border: 1px solid rgba(196,138,106,0.12);
  border-radius: var(--hf-r-sm); background: rgba(196,138,106,0.03); color: rgba(var(--text-primary-rgb), 0.85);
  outline: none; font-family: inherit;
}
.sc-input:focus { border-color: rgba(196,138,106,0.3); }
.sc-input::placeholder { color: rgba(196,138,106,0.2); }
.sc-select { appearance: none; cursor: pointer; }
.sc-select option { background: #0d0b09; color: rgba(var(--text-primary-rgb), 0.85); }

.sc-severity-group {
  display: flex; align-items: center; gap: var(--hf-s-xs);
}
.sc-severity-label { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.9); margin-right: var(--hf-s-xs); }
.sc-severity-btn {
  width: 28px; height: 28px; border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), .1);
  background: transparent; color: rgba(var(--accent-rgb), .85); font-size: var(--hf-f-xs); cursor: pointer;
  transition: all var(--hf-motion-md);
}
.sc-severity-btn.active {
  background: rgba(var(--accent-rgb), .15); color: var(--sc-accent); border-color: rgba(var(--accent-rgb), .3);
}
.sc-severity-btn:hover { border-color: rgba(var(--accent-rgb), .3); }

/* ---- Scar type ---- */
.sc-type-group {
  display: flex; align-items: center; gap: var(--hf-s-xs); width: 100%;
}
.sc-type-label {
  font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.9); margin-right: var(--hf-s-xs); white-space: nowrap;
}
.sc-type-btn {
  width: 32px; height: 32px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), .1);
  background: transparent; font-size: var(--hf-f-md); cursor: pointer;
  transition: all var(--hf-motion-md); display: flex; align-items: center; justify-content: center;
}
.sc-type-btn:hover {
  border-color: var(--type-color, #c48a6a);
  background: color-mix(in srgb, var(--type-color, #c48a6a) 10%, transparent);
}
.sc-type-btn.active {
  background: color-mix(in srgb, var(--type-color, #c48a6a) 20%, transparent);
  border-color: var(--type-color, #c48a6a);
  box-shadow: 0 0 10px color-mix(in srgb, var(--type-color, #c48a6a) 25%, transparent);
}

.sc-form-actions { justify-content: flex-end; gap: var(--hf-s-sm); }
.sc-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); font-size: var(--hf-f-sm); cursor: pointer;
  border: 1px solid transparent; font-family: inherit; transition: all var(--hf-motion-md);
}
.sc-btn--primary {
  background: rgba(var(--accent-rgb), .15); color: var(--sc-accent); border-color: rgba(var(--accent-rgb), .25);
}
.sc-btn--primary:hover:not(:disabled) { background: rgba(var(--accent-rgb), .25); }
.sc-btn--primary:disabled { opacity: 0.3; cursor: not-allowed; }
.sc-btn--cancel {
  background: transparent; color: rgba(var(--accent-rgb), .4); border-color: rgba(var(--accent-rgb), .1);
}
.sc-btn--cancel:hover { border-color: rgba(var(--accent-rgb), .25); }

/* ---- Timeline ---- */
.sc-timeline-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-timeline-count { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.5); font-weight: var(--hf-fw-regular); }
.sc-timeline {
  display: flex; flex-direction: column; gap: var(--hf-s-md); position: relative;
}
.sc-timeline::before {
  content: ''; position: absolute; left: 7px; top: 10px; bottom: 10px;
  width: 1px; background: rgba(196,138,106,0.08);
}
.sc-timeline-item {
  display: flex; gap: var(--hf-s-lg); align-items: flex-start;
}
.sc-timeline-dot {
  width: 15px; height: 15px; border-radius: 50%; flex-shrink: 0;
  margin-top: var(--hf-s-xs); border: 2px solid rgba(10,8,7,0.8);
  box-shadow: 0 0 6px rgba(196,138,106,0.15);
  transition: box-shadow calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}
.sc-timeline-card {
  flex: 1; background: rgba(196,138,106,0.03); border: 1px solid rgba(196,138,106,0.06);
  border-radius: var(--hf-r-md); padding: var(--hf-s-md) var(--hf-s-md);
  transition: border-color calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base), box-shadow calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}
.sc-timeline-header {
  display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-xs);
}
.sc-timeline-part { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--sc-accent); }
.sc-timeline-type-icon { font-size: var(--hf-icon-micro); line-height: 1; }
.sc-timeline-state {
  font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs);
  font-weight: var(--hf-fw-medium); letter-spacing: 0.5px;
}
.sc-state--fresh { background: rgba(200,80,60,0.12); color: #c8503c; }
.sc-state--healing { background: rgba(196,138,106,0.12); color: #c48a6a; }
.sc-state--scarred { background: rgba(138,138,122,0.12); color: #8a8a7a; }
.sc-timeline-severity { display: flex; gap: var(--hf-s-xxs); }
.sc-timeline-fire { font-size: var(--hf-f-micro); }
.sc-timeline-date {
  margin-left: auto; font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.5);
}
.sc-timeline-desc { font-size: var(--hf-f-sm); color: rgba(var(--text-primary-rgb), 0.65); line-height: 1.5; margin: 0; }

/* ===== 演化动画：按状态区分 ===== */

/* 新鲜状态：红色脉冲呼吸 */
.sc-tl-state--fresh .sc-timeline-card {
  border-color: rgba(200,80,60,0.15);
  animation: state-fresh-pulse 3s var(--hf-ease-in-out) infinite;
}
.sc-tl-state--fresh .sc-timeline-dot {
  animation: dot-fresh-pulse 2s var(--hf-ease-in-out) infinite;
  box-shadow: 0 0 8px rgba(200,80,60,0.3);
}
@keyframes state-fresh-pulse {
  0%, 100% { opacity: 0.94; }
  50% { opacity: 1; }
}
@keyframes dot-fresh-pulse {
  0%, 100% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.15); opacity: 1; }
}

/* 愈合状态：暖色呼吸 */
.sc-tl-state--healing .sc-timeline-card {
  border-color: rgba(196,138,106,0.1);
  animation: state-healing-breathe 4s var(--hf-ease-in-out) infinite;
}
.sc-tl-state--healing .sc-timeline-dot {
  animation: dot-healing-breathe 3s var(--hf-ease-in-out) infinite;
}
@keyframes state-healing-breathe {
  0%, 100% { opacity: 0.94; }
  50% { opacity: 1; }
}
@keyframes dot-healing-breathe {
  0%, 100% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.08); opacity: 1; }
}

/* 疤痕状态：稳定微光 */
.sc-tl-state--scarred .sc-timeline-card {
  border-color: rgba(138,138,122,0.06);
}
.sc-tl-state--scarred .sc-timeline-dot {
  animation: dot-scarred-shimmer 5s var(--hf-ease-in-out) infinite;
}
@keyframes dot-scarred-shimmer {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 0.9; }
}

/* ---- 愈合进度条 ---- */
.sc-heal-bar-wrap {
  margin-top: var(--hf-s-sm); height: 3px; border-radius: var(--hf-r-hair);
  background: rgba(196,138,106,0.06); overflow: hidden;
}
.sc-heal-bar {
  height: 100%; border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, #c8503c, #c48a6a, #8a8a7a);
  transition: width 1s var(--hf-ease-base);
}

/* ---- Timeline actions ---- */
.sc-timeline-actions {
  display: flex; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); justify-content: flex-end;
}
.sc-timeline-btn {
  width: 24px; height: 24px; border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), .08);
  background: transparent; color: rgba(var(--accent-rgb), .5); font-size: var(--hf-f-xs); cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: all var(--hf-motion-md);
}
.sc-timeline-btn:hover { border-color: rgba(var(--accent-rgb), .25); color: var(--sc-accent); }
.sc-timeline-btn--del:hover { border-color: rgba(var(--danger-rgb), .3); color: var(--danger); }

/* ---- Filter bar ---- */
.sc-filter-bar {
  display: flex; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-lg); position: relative; z-index: var(--hf-z-raised); flex-wrap: wrap;
}
.sc-search-box { flex: 1; min-width: 140px;
}
.sc-search-input {
  width: 100%; padding: var(--hf-s-xs) var(--hf-s-md); border: 1px solid rgba(196,138,106,0.1);
  border-radius: var(--hf-r-sm); background: rgba(196,138,106,0.03); color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-xs); font-family: inherit; outline: none; box-sizing: border-box;
}
.sc-search-input:focus { border-color: rgba(196,138,106,0.25); }
.sc-search-input::placeholder { color: rgba(196,138,106,0.2); }
.sc-filter-select {
  padding: var(--hf-s-xs) var(--hf-s-sm); border: 1px solid rgba(196,138,106,0.1); border-radius: var(--hf-r-sm);
  background: rgba(196,138,106,0.03); color: var(--text-bright); font-size: var(--hf-f-xs);
  font-family: inherit; outline: none; cursor: pointer; appearance: none;
}
.sc-filter-select:focus { border-color: rgba(196,138,106,0.25); }
.sc-filter-select option { background: #0d0b09; color: rgba(var(--text-primary-rgb), 0.85); }
.sc-severity-filter {
  display: flex; align-items: center; gap: var(--hf-s-xs);
}
.sc-sev-filter-label { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); margin-right: var(--hf-s-xxs); }
.sc-sev-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), .1);
  background: transparent; color: rgba(var(--accent-rgb), .3); font-size: var(--hf-f-xs); cursor: pointer;
  transition: all var(--hf-motion-md); font-family: inherit;

  min-height: var(--hf-ctrl-mini);
}
.sc-sev-btn.active {
  background: rgba(var(--accent-rgb), .15); color: var(--sc-accent); border-color: rgba(var(--accent-rgb), .3);
}
.sc-sev-btn:hover { border-color: rgba(var(--accent-rgb), .3); }

/* ---- Empty（已迁共享 EmptyState，原 .sc-empty/.sc-empty-hint 死 CSS 删除） ---- */

/* ---- Healing Journey ---- */
.sc-journey-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-journey-card {
  background: rgba(var(--accent-rgb), .03); border: 1px solid rgba(var(--accent-rgb), .08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg);
}
.sc-journey-stage {
  display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-lg);
}
.sc-journey-stage-icon { font-size: var(--hf-icon-lg); flex-shrink: 0; }
.sc-journey-stage-info { flex: 1; min-width: 0; }
.sc-journey-stage-label { display: block; font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--sc-accent); }
.sc-journey-stage-desc { display: block; font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); margin-top: var(--hf-s-xxs); }
.sc-journey-stage-progress { min-width: 80px; text-align: right; }
.sc-journey-progress-value { display: block; font-size: var(--hf-f-xs); color: var(--sc-accent); font-weight: var(--hf-fw-medium); }
.sc-journey-progress-bar {
  margin-top: var(--hf-s-xs); height: 4px; border-radius: var(--hf-r-hair);
  background: rgba(196,138,106,0.08); overflow: hidden;
}
.sc-journey-progress-fill {
  height: 100%; border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, #c48a6a, #d4a070);
  transition: width var(--hf-motion-3xl) var(--hf-ease-base);
}
.sc-journey-meta {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}
.sc-journey-stat {
  text-align: center; padding: var(--hf-s-sm) var(--hf-s-xs);
  background: rgba(196,138,106,0.04); border-radius: var(--hf-r-sm);
}
.sc-journey-stat-value { display: block; font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--sc-accent); }
.sc-journey-stat-label { display: block; font-size: var(--hf-f-micro); color: rgba(196, 138, 106, 0.55); margin-top: var(--hf-s-xxs); }
.sc-journey-milestones { margin-bottom: var(--hf-s-md); }
.sc-journey-milestone-title { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); display: block; margin-bottom: var(--hf-s-sm); }
.sc-journey-milestone-list { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.sc-journey-milestone-item {
  display: flex; align-items: center; gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.5);
}
.sc-milestone--achieved { color: var(--sc-accent); }
.sc-milestone-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: rgba(196,138,106,0.15);
}
.sc-milestone-dot--done { background: var(--sc-accent); }
.sc-milestone-name { font-size: var(--hf-f-xs); }
.sc-journey-next { }
.sc-journey-next-title { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); display: block; margin-bottom: var(--hf-s-xs); }
.sc-journey-next-list {
  margin: 0; padding-left: var(--hf-s-lg); list-style: disc;
  font-size: var(--hf-f-xs); color: rgba(196,138,106,0.5); line-height: 1.7;
}

/* ---- Narrative Enhancement ---- */
.sc-narrative-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}

/* ---- Scar Visualization (INCR-161) ---- */
.sc-viz-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.sc-narrative-card {
  background: rgba(var(--accent-rgb), .03); border: 1px solid rgba(var(--accent-rgb), .08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg);
}
.sc-narrative-mode {
  display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md);
}
.sc-narrative-mode-icon { font-size: var(--hf-icon-lg); flex-shrink: 0; }
.sc-narrative-mode-info { flex: 1; min-width: 0; }
.sc-narrative-mode-label { display: block; font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--sc-accent); }
.sc-narrative-mode-score { display: block; font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); margin-top: var(--hf-s-xxs); }
.sc-narrative-meta {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.sc-narrative-stat {
  text-align: center; padding: var(--hf-s-sm) var(--hf-s-xs);
  background: rgba(196,138,106,0.04); border-radius: var(--hf-r-sm);
}
.sc-narrative-stat-label { display: block; font-size: var(--hf-f-micro); color: rgba(196, 138, 106, 0.55); margin-bottom: var(--hf-s-xs); }
.sc-narrative-stat-value { display: block; font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--sc-accent); }
.sc-narrative-themes { margin-bottom: var(--hf-s-md); }
.sc-narrative-themes-label { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); display: block; margin-bottom: var(--hf-s-sm); }
.sc-narrative-theme-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.sc-narrative-theme-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md);
  background: rgba(196,138,106,0.08); color: rgba(196,138,106,0.6);
  font-size: var(--hf-f-xs);
}
.sc-narrative-arc { margin-bottom: var(--hf-s-md); }
.sc-narrative-arc-label { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); display: block; margin-bottom: var(--hf-s-sm); }
.sc-narrative-arc-flow {
  display: flex; align-items: center; gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.sc-arc-node {
  flex: 1; text-align: center;
  padding: var(--hf-s-sm) var(--hf-s-xs); background: rgba(196,138,106,0.04); border-radius: var(--hf-r-sm);
}
.sc-arc-node-label { display: block; font-size: var(--hf-f-micro); color: rgba(196, 138, 106, 0.5); margin-bottom: var(--hf-s-xs); }
.sc-arc-node-text { display: block; font-size: var(--hf-f-xs); color: rgba(196,138,106,0.7); font-weight: var(--hf-fw-medium); }
.sc-arc-connector { color: rgba(196,138,106,0.2); font-size: var(--hf-f-base); flex-shrink: 0; }
.sc-arc-type {
  display: inline-block; padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md);
  font-size: var(--hf-f-micro); background: rgba(196,138,106,0.08); color: rgba(196,138,106,0.5);
}
.sc-arc-type--rising { background: rgba(196,138,106,0.12); color: #c48a6a; }
.sc-arc-type--falling-then-rising { background: rgba(180,130,100,0.12); color: #b48264; }
.sc-arc-type--hero-journey { background: rgba(200,150,120,0.12); color: #c89678; }
.sc-arc-type--transformation { background: rgba(160,110,80,0.12); color: #a06e50; }
.sc-arc-type--redemption { background: rgba(180,120,90,0.12); color: #b4785a; }
.sc-narrative-suggestions { }
.sc-narrative-suggestions-label { font-size: var(--hf-f-xs); color: rgba(196, 138, 106, 0.55); display: block; margin-bottom: var(--hf-s-sm); }
.sc-narrative-suggestion-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.sc-narrative-suggestion-item {
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  background: rgba(196,138,106,0.04); border: 1px solid rgba(196,138,106,0.06);
}
.sc-suggestion--high { border-left: 3px solid #c8503c; }
.sc-suggestion--medium { border-left: 3px solid #c48a6a; }
.sc-suggestion--low { border-left: 3px solid rgba(196,138,106,0.3); }
.sc-suggestion-type {
  display: inline-block; padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro); background: rgba(196,138,106,0.1); color: rgba(196,138,106,0.5);
  margin-bottom: var(--hf-s-xs);
}
.sc-suggestion-title { display: block; font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--sc-accent); margin-bottom: var(--hf-s-xs); }
.sc-suggestion-advice { margin: 0; font-size: var(--hf-f-xs); color: rgba(196,138,106,0.5); line-height: 1.5; }

/* ---- Responsive ---- */
@media (max-width: 860px) {
  .sc { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
}
@media (max-width: 639px) {
  .sc { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .sc-title { font-size: var(--hf-f-xl); }
  .header-kicker { font-size: var(--hf-f-xs); }
  .sc-stats { grid-template-columns: repeat(2, 1fr); }
  .sc-form-row { flex-direction: column; align-items: stretch; }
  .sc-severity-group { justify-content: center; }
  .sc-type-group { justify-content: center; flex-wrap: wrap; }
  .sc-filter-bar { flex-direction: column; align-items: stretch; }
  .sc-filter-select { width: 100%; }
  .sc-severity-filter { justify-content: center; flex-wrap: wrap; }
  .sc-anvil-wrap { width: 120px; height: 60px; }
}

/* W2: sc-stat-label clay alpha 0.62 fails on both themes (deep 3.19/light 1.73).
   Deep alpha raised to 0.85; light keeps deep-ink 0.9 (zero regression on other classes). */
[data-bg='light'] .sc-stat-label { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

/* W2: sc-severity-btn base clay alpha 0.3 failed both themes (1.62/1.29); base to 0.85, light deep-ink 0.9. Active uses --sc-accent, untouched. */
[data-bg="light"] .sc-severity-btn:not(.active) { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .sc-severity-label,
[data-bg="light"] .sc-type-label { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>