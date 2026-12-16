<template>
  <section class="pmp-panel" aria-label="人格建模">
    <div class="hf-panel-head pmp-head">
      <span class="hf-panel-title pmp-title">🧬 人格建模</span>
      <span class="hf-panel-sub pmp-sub">概览 · 风格 · 价值观 · 成长阶段 · 轨迹 · 报告 · 预测 · 用词 · 演化 · 洞察 · 留声</span>
    </div>
    <div class="hf-panel-status pmp-badge">
      <span>{{ styleProfiles.length }} 画像</span>
      <span>{{ reports.length }} 报告</span>
      <span>{{ predictions.length }} 预测</span>
    </div>

    <!-- 空态 -->
    <div v-if="isEmpty" class="pmp-empty">
      <p class="pmp-empty-title">暂无人格画像</p>
      <p class="pmp-empty-hint">积累至少 {{ model.config.value.minDialoguesForStyle }} 条自我对话后，即可开始分析沟通风格与价值观</p>
    </div>

    <template v-else>
      <!-- 概览：单一来源（人格引擎），含 P5 并入的来源房间/长对话 -->
      <div class="pmp-overview">
        <div class="pmp-ov-item"><b>{{ overview.userCount }}</b><span>次留声</span></div>
        <div class="pmp-ov-item"><b>{{ overview.totalWords }}</b><span>字沉淀</span></div>
        <div class="pmp-ov-item"><b>{{ overview.daySpan }}</b><span>覆盖天数</span></div>
        <div class="pmp-ov-item"><b>{{ overview.recent7 }}</b><span>近7天</span></div>
        <template v-if="stOv">
          <div class="pmp-ov-item"><b>{{ stOv.sourceCount }}</b><span>来源房间</span></div>
          <div class="pmp-ov-item"><b>{{ stOv.richCount }}</b><span>长对话</span></div>
        </template>
      </div>

      <!-- 档案健康（P5 并入原 SelfTalkArchivePanel，仅提供 talks 时可见） -->
      <div v-if="stHealth" class="pmp-score">
        <span class="pmp-score-label">档案健康</span>
        <div class="pmp-score-bar"><span class="pmp-score-fill" :style="{ width: stHealth.score + '%' }"></span></div>
        <span class="pmp-score-num">{{ stHealth.score }}/100</span>
        <span class="pmp-score-tone" :class="healthTone">{{ stHealth.label }}</span>
      </div>

      <!-- 标签导航 -->
      <nav class="pmp-tabs">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          class="pmp-tab"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          <span class="pmp-tab-icon">{{ tab.icon }}</span>
          <span class="pmp-tab-label">{{ tab.label }}</span>
        </button>
      </nav>

      <!-- 风格 Tab（P4：以实时 portrait.styleRows 为准，附高低标签；快照独有信息作补充块） -->
      <div v-if="activeTab === 'style'" class="pmp-body">
        <div class="pmp-actions">
          <button class="hf-btn" @click="runAnalyzeStyle">分析风格</button>
          <span v-if="styleHint" class="pmp-hint">{{ styleHint }}</span>
          <span class="pmp-hint">实时随对话更新 · 按钮可固化快照</span>
        </div>
        <div class="pmp-block">
          <span class="pmp-block-label">人格风格</span>
          <ul class="pmp-bar-list">
            <li v-for="s in styleRows" :key="s.dimension" class="pmp-bar-item">
              <span class="pmp-bar-label">{{ s.label }}</span>
              <span class="pmp-bar"><span class="pmp-bar-fill" :style="{ width: Math.round(s.score * 100) + '%' }"></span></span>
              <span class="pmp-bar-val-text">{{ styleAssignment(s) }}</span>
            </li>
          </ul>
          <p v-if="styleRows.every((s) => s.score < 0.25)" class="pmp-empty-hint">特质尚在显影，多留几分思绪便会明亮起来。</p>
        </div>
        <template v-if="latestStyle">
          <div class="pmp-chips">
            <span v-for="s in latestStyle.dominantStyles" :key="s" class="pmp-chip">{{ s }}</span>
          </div>
          <div class="pmp-block">
            <span class="pmp-block-label">表达偏好 · 平均 {{ latestStyle.lengthPreference.averageLength }} 字 · {{ lengthTrendLabel }}</span>
            <div class="pmp-words">
              <span v-for="w in latestStyle.frequentWords.slice(0, 12)" :key="w.word" class="pmp-word">{{ w.word }}<i>{{ w.count }}</i></span>
            </div>
          </div>
        </template>
      </div>

      <!-- 价值观 Tab（P4：以实时 portrait.valueRows 为准，附描述与原话佐证；快照独有信息作补充块） -->
      <div v-if="activeTab === 'values'" class="pmp-body">
        <div class="pmp-actions">
          <button class="hf-btn" @click="runAnalyzeValues">分析价值观</button>
          <span v-if="valuesHint" class="pmp-hint">{{ valuesHint }}</span>
          <span class="pmp-hint">实时随对话更新 · 按钮可固化快照</span>
        </div>
        <template v-if="valueRows.length">
          <div class="pmp-block">
            <span class="pmp-block-label">价值观取向</span>
            <ul class="pmp-bar-list">
              <li v-for="v in valueRows" :key="v.dimension" class="pmp-bar-item">
                <span class="pmp-bar-label">{{ v.label }}</span>
                <span class="pmp-bar"><span class="pmp-bar-fill pmp-fill-core" :style="{ width: Math.round(v.score * 100) + '%' }"></span></span>
                <span class="pmp-bar-val">{{ Math.round(v.score * 100) }}%</span>
              </li>
            </ul>
          </div>
          <div class="pmp-block">
            <span class="pmp-block-label">取向说明与原话佐证</span>
            <ul class="pmp-list">
              <li v-for="v in valueRows" :key="v.dimension" class="pmp-item">
                <span class="pmp-item-main">
                  <span class="pmp-item-title">{{ v.label }}</span>
                  <span class="pmp-item-desc">{{ v.description }}</span>
                  <span v-if="v.evidence.length" class="pmp-item-tags">「{{ v.evidence[0] }}」</span>
                </span>
              </li>
            </ul>
          </div>
        </template>
        <p v-else class="pmp-empty-hint">暂未沉淀出明确的价值观取向</p>
        <template v-if="latestValues">
          <div class="pmp-block">
            <span class="pmp-block-label">核心价值观（快照）</span>
            <div class="pmp-chips">
              <span v-for="v in latestValues.coreValues" :key="v.dimension" class="pmp-chip pmp-chip-core">{{ v.label }}</span>
            </div>
          </div>
          <div v-if="latestValues.conflicts.length" class="pmp-block">
            <span class="pmp-block-label">内在冲突（快照）</span>
            <ul class="pmp-list">
              <li v-for="(c, i) in latestValues.conflicts" :key="i" class="pmp-item pmp-item-warn">{{ c.description }}</li>
            </ul>
          </div>
        </template>
      </div>

      <!-- 轨迹 Tab（P3：以实时 portrait.trajectory 为准；P4：前置成长阶段卡） -->
      <div v-if="activeTab === 'trajectory'" class="pmp-body">
        <div class="pmp-actions">
          <button class="hf-btn" @click="runBuildTrajectory">构建成长轨迹</button>
          <span class="pmp-hint">实时随对话更新 · 按钮可固化快照</span>
        </div>
        <div v-if="growth" class="pmp-block">
          <span class="pmp-block-label">成长阶段</span>
          <div class="pmp-growth">
            <span class="pmp-growth-icon">{{ growth.icon }}</span>
            <div class="pmp-growth-body">
              <span class="pmp-item-title">{{ growth.label }}</span>
              <p class="pmp-item-desc">{{ growth.description }}</p>
              <p class="pmp-item-tags">{{ growth.rationale }}</p>
            </div>
          </div>
        </div>
        <template v-if="latestTrajectory">
          <div class="pmp-meta">
            <span>{{ latestTrajectory.startDate }} → {{ latestTrajectory.lastDate }}</span>
            <span>变化量 {{ (latestTrajectory.totalChange * 100).toFixed(0) }}%</span>
            <span>稳定性 {{ (latestTrajectory.stabilityScore * 100).toFixed(0) }}%</span>
          </div>
          <div class="pmp-block">
            <span class="pmp-block-label">成长阶段 · {{ latestTrajectory.nodes.length }} 节点</span>
            <ul class="pmp-list">
              <li v-for="n in latestTrajectory.nodes" :key="n.date" class="pmp-item">
                <span class="pmp-item-icon">{{ PHASE_META[n.phase]?.icon }}</span>
                <span class="pmp-item-main">
                  <span class="pmp-item-title">{{ PHASE_META[n.phase]?.label }} · {{ n.date }}</span>
                  <span class="pmp-item-desc">{{ n.phaseLabel }}<template v-if="n.keyEvents.length"> · {{ n.keyEvents.join(' · ') }}</template></span>
                </span>
              </li>
            </ul>
          </div>
          <div v-if="latestTrajectory.turningPointCount" class="pmp-block">
            <span class="pmp-block-label">关键转折点</span>
            <ul class="pmp-list">
              <li class="pmp-item pmp-item-warn">{{ latestTrajectory.turningPointCount }} 个转折点</li>
            </ul>
          </div>
        </template>
        <p v-else class="pmp-empty-hint">积累更多对话后，这里将呈现你的成长轨迹</p>
      </div>

      <!-- 报告 Tab（P3：以实时 portrait.report 为准） -->
      <div v-if="activeTab === 'report'" class="pmp-body">
        <div class="pmp-actions">
          <button class="hf-btn" @click="runGenerateReport">生成自我认知报告</button>
          <span class="pmp-hint">实时随对话更新 · 按钮可固化快照</span>
        </div>
        <template v-if="latestReport">
          <p class="pmp-summary">{{ latestReport.summary }}</p>
          <div class="pmp-block">
            <span class="pmp-block-label">六维分析</span>
            <ul class="pmp-list">
              <li v-for="d in latestReport.dimensions" :key="d.key" class="pmp-item">
                <span class="pmp-item-main">
                  <span class="pmp-item-title">{{ d.label }} · 置信度 {{ (d.confidence * 100).toFixed(0) }}%</span>
                  <span class="pmp-item-desc">{{ d.content }}</span>
                </span>
              </li>
            </ul>
          </div>
          <div class="pmp-block">
            <span class="pmp-block-label">个性化建议</span>
            <ul class="pmp-list">
              <li v-for="(r, i) in latestReport.recommendations" :key="i" class="pmp-item">💡 {{ r }}</li>
            </ul>
          </div>
        </template>
        <p v-else class="pmp-empty-hint">积累更多对话后，这里将呈现你的自我认知报告</p>
      </div>

      <!-- 预测 Tab -->
      <div v-if="activeTab === 'prediction'" class="pmp-body">
        <div class="pmp-actions">
          <select v-model="horizon" class="pmp-select">
            <option value="1_month">1 个月</option>
            <option value="3_months">3 个月</option>
            <option value="6_months">6 个月</option>
            <option value="1_year">1 年</option>
          </select>
          <button class="hf-btn" @click="runPredict">生成演化预测</button>
        </div>
        <template v-if="latestPrediction">
          <div class="pmp-meta">
            <span>置信度 {{ (latestPrediction.overallConfidence * 100).toFixed(0) }}%</span>
            <span>时间范围 {{ horizonLabel }}</span>
          </div>
          <div class="pmp-block">
            <span class="pmp-block-label">风格演化</span>
            <ul class="pmp-list">
              <li v-for="p in latestPrediction.stylePredictions.slice(0, 8)" :key="p.dimension" class="pmp-item">
                <span class="pmp-item-title">{{ STYLE_META[p.dimension]?.label }}：{{ (p.current * 100).toFixed(0) }}% → {{ (p.predicted * 100).toFixed(0) }}%</span>
                <span class="pmp-item-tags">{{ directionLabel(p.direction) }} · 置信 {{ (p.confidence * 100).toFixed(0) }}%</span>
              </li>
            </ul>
          </div>
          <div class="pmp-block">
            <span class="pmp-block-label">可能的发展路径</span>
            <ul class="pmp-list">
              <li v-for="path in latestPrediction.possiblePaths" :key="path.label" class="pmp-item">
                <span class="pmp-item-main">
                  <span class="pmp-item-title">{{ path.label }} · {{ (path.probability * 100).toFixed(0) }}%</span>
                  <span class="pmp-item-desc">{{ path.description }}</span>
                </span>
              </li>
            </ul>
          </div>
          <div v-if="latestPrediction.basis.length" class="pmp-block">
            <span class="pmp-block-label">预测依据</span>
            <ul class="pmp-list">
              <li v-for="(b, i) in latestPrediction.basis" :key="i" class="pmp-item">{{ b }}</li>
            </ul>
          </div>
        </template>
        <p v-else class="pmp-empty-hint">需要至少 2 次风格与价值观画像快照才能预测演化</p>
      </div>

      <!-- 用词画像（统一引擎 portrait 域，随 model.portrait 提供） -->
      <div v-if="activeTab === 'vocabulary'" class="pmp-body">
        <div class="pmp-meta">
          <span>共分析 {{ dialogues.length }} 条自我对话</span>
        </div>
        <div v-if="vocabulary.words.length" class="pmp-block">
          <span class="pmp-block-label">惯用词</span>
          <div class="pmp-vocab-words">
            <span
              v-for="(w, i) in vocabulary.words"
              :key="i"
              class="pmp-vocab-word"
              :style="{ opacity: vocabWordOpacity(i) }"
              :title="`${w.word} · 出现 ${w.count} 次`"
            >{{ w.word }}<em>{{ w.count }}</em></span>
          </div>
        </div>
        <div v-if="vocabulary.patterns.length" class="pmp-block">
          <span class="pmp-block-label">常用句式</span>
          <ul class="pmp-list">
            <li v-for="(p, i) in vocabulary.patterns" :key="i" class="pmp-item">
              <span class="pmp-item-title">{{ p.pattern }}</span>
              <span class="pmp-item-desc">占 {{ (p.frequency * 100).toFixed(0) }}% 的发言</span>
            </li>
          </ul>
        </div>
        <p v-if="!vocabulary.words.length && !vocabulary.patterns.length" class="pmp-empty-hint">
          对话还太少，多说几句就能看出你的用词习惯
        </p>
      </div>

      <!-- 演化 Tab（P3 合并 PersonalityPortraitPanel 的只读实时画像） -->
      <div v-if="activeTab === 'evolution'" class="pmp-body">
        <div class="pmp-meta">
          <span>置信 {{ Math.round(evolution.overallConfidence * 100) }}%</span>
        </div>
        <div v-if="evolution.styleChanges.some((c) => c.direction !== 'stable')" class="pmp-block">
          <span class="pmp-block-label">风格演化</span>
          <ul class="pmp-list">
            <li v-for="c in evolution.styleChanges" :key="c.dimension" class="pmp-item">
              <span class="pmp-item-title">{{ c.label }}：{{ directionLabel(c.direction) }}</span>
              <span class="pmp-item-tags">基线 {{ (c.current * 100).toFixed(0) }}%</span>
            </li>
          </ul>
        </div>
        <div class="pmp-block">
          <span class="pmp-block-label">可能的发展路径</span>
          <ul class="pmp-list">
            <li v-for="p in evolution.possiblePaths" :key="p.label" class="pmp-item">
              <span class="pmp-item-main">
                <span class="pmp-item-title">{{ p.label }}</span>
                <span class="pmp-item-desc">{{ p.description }}</span>
              </span>
            </li>
          </ul>
        </div>
        <p v-if="!evolution.styleChanges.some((c) => c.direction !== 'stable') && !evolution.possiblePaths.length" class="pmp-empty-hint">
          当前各维度趋于平稳，暂无明显迁移方向。
        </p>
      </div>

      <!-- 洞察 Tab（P4：两套措辞分区并存） -->
      <div v-if="activeTab === 'insights'" class="pmp-body">
        <div class="pmp-block">
          <span class="pmp-block-label">成长洞察</span>
          <ul class="pmp-list">
            <li v-for="ins in insights" :key="ins.title" class="pmp-item">
              <span class="pmp-item-title">✦ {{ ins.title }}</span>
              <span class="pmp-item-desc">{{ ins.detail }}</span>
            </li>
          </ul>
        </div>
        <div class="pmp-block">
          <span class="pmp-block-label">档案洞察</span>
          <ul class="pmp-list">
            <li v-for="ins in archiveInsights" :key="ins.title" class="pmp-item">
              <span class="pmp-item-title">· {{ ins.title }}</span>
              <span class="pmp-item-desc">{{ ins.detail }}</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- 留声 Tab（P5 并入原 SelfTalkArchivePanel：节律/来源/温和回看，仅提供 talks 时存在） -->
      <div v-if="activeTab === 'rhythm'" class="pmp-body">
        <div class="pmp-block">
          <span class="pmp-block-label">近 14 天留声</span>
          <div class="pmp-bars">
            <div v-for="d in stDaily" :key="d.date" class="pmp-bar-col" :title="`${d.date} · ${d.count} 条`">
              <span class="pmp-bar2-fill" :style="{ height: stBarHeight(d.count) + '%' }"></span>
              <span class="pmp-bar2-date">{{ d.date }}</span>
            </div>
          </div>
          <div v-if="stRhythm" class="pmp-rhythm">
            <span v-if="stRhythm.streakDays">连续 {{ stRhythm.streakDays }} 天留声</span>
            <span v-if="stRhythm.lastGapDays">距上次 {{ stRhythm.lastGapDays }} 天</span>
            <span v-if="stRhythm.peakSlot">常于「{{ stRhythm.peakSlot }}」留声</span>
          </div>
        </div>
        <div v-if="stSources.length" class="pmp-block">
          <span class="pmp-block-label">来自哪里的自己</span>
          <div class="pmp-sources">
            <div v-for="s in stSources" :key="s.key" class="pmp-source">
              <span class="pmp-source-label">{{ s.label }}</span>
              <div class="pmp-source-track"><span class="pmp-source-fill" :style="{ width: s.pct + '%' }"></span></div>
              <span class="pmp-source-pct">{{ s.count }} · {{ s.pct }}%</span>
            </div>
          </div>
        </div>
        <div v-if="stInsights.length" class="pmp-block">
          <span class="pmp-block-label">温和回看</span>
          <ul class="pmp-list">
            <li v-for="(i, idx) in stInsights" :key="idx" class="pmp-item">· {{ i }}</li>
          </ul>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  usePersonality,
  selfCognitionInsights,
  STYLE_DIMENSION_META,
  GROWTH_PHASE_META,
} from '../modules/mirror/personality-model'
import type { EvolutionPrediction, StyleDimensionRow } from '../modules/mirror/personality-model'
import type { DialogueEntry } from '../modules/mirror/types'
import type { SelfTalk } from '../modules/self'
import {
  selfTalkOverview,
  selfTalkDailyRows,
  selfTalkSourceRows,
  selfTalkRhythm,
  selfTalkHealth,
  selfTalkInsights,
  type SelfTalkSourceRow,
} from '../modules/self/self-talk-analytics'

const props = defineProps<{ dialogues: DialogueEntry[]; talks?: SelfTalk[] }>()

const model = usePersonality(() => props.dialogues)

const styleProfiles = model.styleProfiles
const reports = model.reports
const predictions = model.predictions

// 快照域（存储画像，需点击分析才会产生；用于表达偏好/高频词/核心价值观/冲突/预测）
const latestStyle = computed(() => model.getLatestStyleProfile())
const latestValues = computed(() => model.getLatestValueProfile())
const latestPrediction = computed(() => model.getLatestPrediction())

// 实时画像域（P3~P5：概览/风格/价值观/成长阶段/轨迹/报告/用词/演化/洞察统一由 portrait 提供）
const overview = computed(() => model.portrait.value.overview)
const styleRows = computed(() => model.portrait.value.styleRows)
const valueRows = computed(() => model.portrait.value.valueRows)
const growth = computed(() => model.portrait.value.growth)
const latestTrajectory = computed(() => model.portrait.value.trajectory)
const latestReport = computed(() => model.portrait.value.report)
const vocabulary = computed(() => model.portrait.value.vocabulary)
const evolution = computed(() => model.portrait.value.evolution)
const insights = computed(() => model.portrait.value.insights)
// 原 PersonalityArchivePanel 的洞察措辞（P4 保留：同触发不同文案）
const archiveInsights = computed(() => selfCognitionInsights(props.dialogues))

// P5 并入（原 SelfTalkArchivePanel）：自我对话档案域。
// 仅众生象提供 talks（含 roomContext）时可用；镜我路由无 talks，故不显示这些块与「留声」tab。
const now = new Date()
const stHasData = computed(() => (props.talks?.length ?? 0) > 0)
const stOv = computed(() => (stHasData.value ? selfTalkOverview(props.talks ?? [], now) : null))
const stDaily = computed(() => (stHasData.value ? selfTalkDailyRows(props.talks ?? [], now, 14) : []))
const stSources = computed<SelfTalkSourceRow[]>(() => (stHasData.value ? selfTalkSourceRows(props.talks ?? []) : []))
const stRhythm = computed(() => (stHasData.value ? selfTalkRhythm(props.talks ?? [], now) : null))
const stHealth = computed(() => (stHasData.value ? selfTalkHealth(props.talks ?? [], now) : null))
const stInsights = computed(() => (stHasData.value ? selfTalkInsights(props.talks ?? [], now, 4) : []))
const healthTone = computed(() => {
  const s = stHealth.value?.score ?? 0
  return s >= 70 ? 'good' : s >= 45 ? 'mid' : 'low'
})
function stBarHeight(count: number): number {
  const max = Math.max(1, ...stDaily.value.map((d) => d.count))
  return Math.round((count / max) * 100)
}

const isEmpty = computed(() => props.dialogues.length === 0)

type TabId = 'style' | 'values' | 'trajectory' | 'report' | 'prediction' | 'vocabulary' | 'evolution' | 'insights' | 'rhythm'
const BASE_TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'style', label: '风格', icon: '💬' },
  { id: 'values', label: '价值观', icon: '💎' },
  { id: 'trajectory', label: '轨迹', icon: '🌱' },
  { id: 'report', label: '报告', icon: '📋' },
  { id: 'prediction', label: '预测', icon: '🔮' },
  { id: 'vocabulary', label: '用词', icon: '🗒️' },
  { id: 'evolution', label: '演化', icon: '🌊' },
  { id: 'insights', label: '洞察', icon: '💡' },
]
// 「留声」tab 仅在提供 talks 的路由出现（镜我无 talks）
const TABS = computed<{ id: TabId; label: string; icon: string }[]>(() =>
  stHasData.value ? [...BASE_TABS, { id: 'rhythm', label: '留声', icon: '📅' }] : BASE_TABS,
)
const activeTab = ref<TabId>('style')
const horizon = ref<EvolutionPrediction['horizon']>('3_months')

/** 风格维度的高/中/低定档（原 ArchivePanel 的高低标签） */
function styleAssignment(s: StyleDimensionRow): string {
  return s.score >= 0.5 ? s.highLabel : s.score >= 0.25 ? '中庸' : s.lowLabel
}

/** 惯用词按排名递减透明度（首词最实，末词最淡），纯展示 */
function vocabWordOpacity(index: number): number {
  const n = vocabulary.value.words.length
  if (n <= 1) return 1
  return Math.round((1 - (index / (n - 1)) * 0.6) * 100) / 100
}

const STYLE_META = STYLE_DIMENSION_META
const PHASE_META = GROWTH_PHASE_META

const styleHint = computed(() =>
  props.dialogues.length < model.config.value.minDialoguesForStyle
    ? `还需 ${model.config.value.minDialoguesForStyle - props.dialogues.length} 条对话`
    : '',
)
const valuesHint = computed(() =>
  props.dialogues.length < model.config.value.minDialoguesForValues
    ? `还需 ${model.config.value.minDialoguesForValues - props.dialogues.length} 条对话`
    : '',
)

const lengthTrendLabel = computed(() => {
  const map: Record<string, string> = { increasing: '趋详实', stable: '平稳', decreasing: '趋精简' }
  return map[latestStyle.value?.lengthPreference.trend ?? 'stable'] ?? '平稳'
})

const horizonLabel = computed(() => {
  const map: Record<string, string> = { '1_month': '1 个月', '3_months': '3 个月', '6_months': '6 个月', '1_year': '1 年' }
  return map[horizon.value] ?? horizon.value
})

function directionLabel(d: string): string {
  const map: Record<string, string> = { increasing: '上升', decreasing: '下降', stable: '平稳' }
  return map[d] ?? d
}

function runAnalyzeStyle() {
  model.analyzeStyle()
  activeTab.value = 'style'
}
function runAnalyzeValues() {
  model.analyzeValues()
  activeTab.value = 'values'
}
function runBuildTrajectory() {
  model.buildTrajectory()
  activeTab.value = 'trajectory'
}
function runGenerateReport() {
  model.generateReport()
  activeTab.value = 'report'
}
function runPredict() {
  model.predictEvolution(horizon.value)
  activeTab.value = 'prediction'
}
</script>

<style scoped>
.pmp-panel {
  margin: var(--hf-s-2xl) auto 0;
  max-width: 760px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.pmp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pmp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high);
}
.pmp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.pmp-badge {
  display: flex;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-sm) 0 var(--hf-s-md);
  flex-wrap: wrap;
}
.pmp-badge span {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  color: var(--warning);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
}
.pmp-empty {
  padding: var(--hf-s-xl) 0;
  text-align: center;
}
.pmp-empty-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
  color: var(--text-medium);
}
.pmp-empty-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
/* P4 · 概览（P5 增来源房间/长对话，flex-wrap 适配 6 格） */
.pmp-overview {
  display: flex;
  gap: var(--hf-s-sm);
  margin: 0 0 var(--hf-s-md);
  flex-wrap: wrap;
}
.pmp-ov-item {
  flex: 1;
  min-width: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(140, 154, 122, 0.08);
  border: 1px solid rgba(140, 154, 122, 0.18);
}
.pmp-ov-item b {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.pmp-ov-item span {
  font-size: var(--hf-f-micro);
  color: var(--text-dim);
}
/* P5 · 档案健康条（并入原 SelfTalkArchivePanel） */
.pmp-score {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
}
.pmp-score-label {
  color: var(--text-dim);
}
.pmp-score-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  overflow: hidden;
}
.pmp-score-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), #b89a6a);
}
.pmp-score-num {
  width: 56px;
  text-align: right;
  color: var(--text-dim);
}
.pmp-score-tone {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  font-size: var(--hf-f-xs);
}
.pmp-score-tone.good { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.pmp-score-tone.mid { color: var(--warning); }
.pmp-score-tone.low { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.pmp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin: 0 0 var(--hf-s-md);
  border-bottom: 1px solid var(--border);
  padding-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pmp-tab {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.pmp-tab.active {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
  color: var(--warning);
}
.pmp-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pmp-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.pmp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
  color: var(--warning);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.pmp-btn:hover {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.26);
}
.pmp-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.pmp-select {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--border);
  background: var(--card-bg);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
}
.pmp-chips {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.pmp-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
}
.pmp-chip-core {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
  color: var(--warning);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.35);
}
.pmp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.pmp-block-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.pmp-bar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pmp-bar-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.pmp-bar-label {
  flex: 0 0 90px;
  color: var(--text-medium);
}
.pmp-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: rgba(140, 154, 122, 0.12);
  overflow: hidden;
}
.pmp-bar-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-xs);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), var(--warning));
}
.pmp-fill-core {
  background: linear-gradient(90deg, var(--warning), rgb(var(--hf-ink-warm-196-106-90-rgb)));
}
.pmp-bar-val {
  flex: 0 0 40px;
  text-align: right;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
}
.pmp-bar-val-text {
  flex: 0 0 56px;
  text-align: right;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
}
.pmp-words {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.pmp-word {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(140, 154, 122, 0.08);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.pmp-word i {
  margin-left: var(--hf-s-xs);
  font-style: normal;
  color: var(--text-dim);
  font-size: var(--hf-f-micro);
}
.pmp-vocab-words {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
}
.pmp-vocab-word {
  display: inline-flex;
  align-items: baseline;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.1);
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.25);
}
.pmp-vocab-word em {
  font-style: normal;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.pmp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pmp-item {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(140, 154, 122, 0.06);
  font-size: var(--hf-f-xs);
}
.pmp-item-warn {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
}
.pmp-item-icon {
  flex: 0 0 20px;
  font-size: var(--hf-icon-micro);
}
.pmp-item-main {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.pmp-item-title {
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.pmp-item-desc {
  color: var(--text-medium);
  line-height: 1.5;
}
.pmp-item-tags {
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
}
.pmp-growth {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(140, 154, 122, 0.06);
}
.pmp-growth-icon {
  flex: 0 0 24px;
  font-size: var(--hf-icon-md);
  line-height: 1.2;
}
.pmp-growth-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.pmp-growth-body p {
  margin: 0;
}
/* P5 · 留声节律与来源（并入原 SelfTalkArchivePanel） */
.pmp-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 56px;
}
.pmp-bar-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-xxs);
  height: 100%;
}
.pmp-bar2-fill {
  display: block;
  width: 100%;
  min-height: 2px;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.45);
}
.pmp-bar2-date {
  font-size: var(--hf-f-micro);
  color: var(--text-dim);
}
.pmp-rhythm {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.pmp-sources {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pmp-source {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.pmp-source-label {
  width: 84px;
  color: var(--text-medium);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pmp-source-track {
  flex: 1;
  height: 5px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  overflow: hidden;
}
.pmp-source-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.6);
}
.pmp-source-pct {
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
}
.pmp-meta {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.pmp-summary {
  margin: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-high);
}

/* W2 all-selves 浅底清零：.pmp-badge span 的 var(--warning)=#f0c040 压浅金底 rgb(250,244,227) 仅 1.55:1
   （3 条无类名 span「0 画像/0 报告/0 预测」，父选择器 .pmp-badge span 定位）⇒ 深金 #7a5916（5.85）。深底 base 不动。 */
[data-bg="light"] .pmp-badge span { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>
