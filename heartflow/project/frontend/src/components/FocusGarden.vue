<template>
  <!-- 心流花园：三株为首页核心视觉，默认可见（宪法第二条内核：默认开/可关）。
       展示开关 ui:home-garden-showcase 可关掉回到旧首页；品种/画风自定义另由总开关控制。 -->
  <section v-if="showcase" class="fg" data-test="focus-garden" aria-label="心流花园">
    <div class="fg-head">
      <span class="fg-kicker">心流花园</span>
      <span class="fg-progress-note">{{ poeticLine }}</span>
    </div>
    <div class="fg-plants">
      <div
        v-for="row in rows"
        :key="row.id"
        class="fg-plant"
        :data-slot="row.id"
      >
        <GardenFlower
          type="calm"
          :variety="row.config.variety"
          :progress="progressPercent"
          :palette="row.config.palette"
          :ink-density="row.config.inkDensity"
          :size="flowerSize"
          :paused="true"
        />
        <span class="fg-soil" aria-hidden="true"></span>
        <span class="fg-label">{{ row.label }}</span>
        <span class="fg-progress" role="progressbar" :aria-valuenow="progressPercent" aria-valuemin="0" aria-valuemax="100" :aria-label="`${row.label}进度`">
          <span class="fg-progress-fill" :style="{ width: progressPercent + '%' }"></span>
        </span>
        <span class="fg-stage">{{ isPhone ? `${progressPercent}%` : `${row.stage} · ${progressPercent}%` }}</span>
      </div>
    </div>
    <p class="fg-footnote">
      {{ footnoteText }}<span v-if="posterMode" class="fg-seal" aria-hidden="true">印</span>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GardenFlower from './GardenFlower.vue'
import { useBreakpoint } from '../composables/useBreakpoint'

// 手机端植株缩小（固定 150px 在 390px 三列会挤压、文字叠在一起）；小屏降级保构图不丢（2026-12-16）
const { isPhone } = useBreakpoint()
const flowerSize = computed(() => isPhone.value ? 96 : 150)
import { STAGE_LABELS, stageOf } from '../modules/emotion/garden-plants'
import {
  DEFAULT_PLANT_SLOTS,
  PLANT_SLOT_IDS,
  useGardenPlantCustom,
} from '../modules/emotion/use-garden-plant-custom'

/** 三株对应效果图的三项专注任务 */
const SLOT_LABELS: Record<string, string> = {
  novel: '写小说',
  reading: '读论文',
  calligraphy: '练字',
}

const props = withDefaults(defineProps<{
  /** 当前专注进度 0-100（真实数据，来自 timer.progress*100）；三株同步生长 */
  progress?: number
  /** 首页样图复刻模式：仅此模式换样图诗句+印，默认 false 零行为变化 */
  posterMode?: boolean
}>(), { progress: 0, posterMode: false })

/** 样图诗句：poster 模式显示样图原文+印，其余保持原组件文案 */
const footnoteText = computed(() =>
  props.posterMode ? '深入春日，每一寸时光都珍贵' : '读书不觉已春深，一寸光阴一寸金'
)

const { showcase, slots } = useGardenPlantCustom()

const progressPercent = computed(() => {
  const p = Number(props.progress)
  return Number.isFinite(p) ? Math.min(100, Math.max(0, Math.round(p))) : 0
})

/**
 * 展示态画风：默认三株用暖金水墨（对应产品库参考图的赭石暖调），
 * 而非 theme（会跟随冷色 accent 变成冷紫线稿，与意境不符）。
 * 用户在面板里显式选过品种/画风则完全尊重，不覆盖。
 */
const DEFAULT_SHOWCASE_PALETTE = 'gold'
const rows = computed(() => PLANT_SLOT_IDS.map(id => {
  const base = slots.value[id] ?? DEFAULT_PLANT_SLOTS[id]
  const def = DEFAULT_PLANT_SLOTS[id]
  const untouched = base.variety === def?.variety && base.palette === 'theme'
  return {
    id,
    label: SLOT_LABELS[id] ?? id,
    config: untouched ? { ...base, palette: DEFAULT_SHOWCASE_PALETTE as typeof base.palette } : base,
    stage: STAGE_LABELS[stageOf(progressPercent.value)],
  }
}))

/** 诗意进度文案：替代「随本轮专注生长 X%」的技术腔，对应参考图的意境 */
const poeticLine = computed(() => {
  const p = progressPercent.value
  if (p <= 0) return '静待落笔'
  if (p < 25) return '新芽初绽'
  if (p < 50) return '含苞待放'
  if (p < 75) return '花开半盏'
  if (p < 100) return '繁花渐盛'
  return '一寸时光已种下'
})
</script>

<style scoped>
.fg {
  width: 100%;
  max-width: 760px;
  margin: var(--hf-s-md, 16px) auto 0;
  padding: 0 var(--hf-s-md, 16px);
}

.fg-head {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: var(--hf-s-md, 16px);
  margin-bottom: var(--hf-s-sm, 8px);
}

.fg-kicker {
  font-size: 0.95rem;
  letter-spacing: 0.12em;
  color: var(--accent-text, var(--accent));
}

.fg-progress-note {
  font-size: 0.8rem;
  letter-spacing: 0.08em;
  color: var(--text-muted, rgba(255, 255, 255, 0.6));
}

/* 三株直接立在水墨底上，横向等距铺开，不用卡片框（对齐产品库参考图构图） */
.fg-plants {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(12px, 4vw, 40px);
  align-items: end;
}

.fg-plant {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 0;
}

/* 水墨土壤：半透明的暖赭晕染团，落在植株根部（对应参考图的墨色土堆） */
.fg-soil {
  width: 76%;
  height: 8px;
  margin-top: -12px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(176, 122, 60, 0.42) 0%, rgba(176, 122, 60, 0.18) 45%, transparent 72%);
  filter: blur(2px);
}

.fg-label {
  margin-top: var(--hf-s-xxs, 2px);
  font-size: 0.9rem;
  letter-spacing: 0.06em;
  color: var(--text-primary, #f4ede0);
  white-space: nowrap;
}

/* 进度条：参考图每株下方的水墨刻度，宽度绑真实进度，不造假 */
.fg-progress {
  display: block;
  width: 72%;
  height: 3px;
  margin-top: 3px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb, 176, 122, 60), 0.18);
  overflow: hidden;
}
.fg-progress-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(176, 122, 60, 0.7), var(--accent-text, var(--accent)));
  transition: width var(--hf-motion-xl, 240ms) var(--hf-ease-base, ease);
}

.fg-stage {
  font-size: 0.72rem;
  color: var(--text-muted, rgba(255, 255, 255, 0.55));
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.fg-footnote {
  margin: var(--hf-s-md, 16px) 0 0;
  font-size: 0.82rem;
  letter-spacing: 0.18em;
  color: var(--text-muted, rgba(255, 255, 255, 0.6));
}

/* 样图诗句末尾的红色篆刻印：只在 poster 模式渲染（粉底白字方框） */
.fg-seal {
  display: inline-block;
  margin-left: 0.7em;
  padding: 1px 4px;
  border-radius: 3px;
  background: #b0412e;
  color: #fdf3e4;
  font-size: 0.8em;
  letter-spacing: 0;
  line-height: 1.35;
  vertical-align: 1px;
  box-shadow: inset 0 0 0 1px rgba(253, 243, 228, 0.4);
}

/* 窄屏三列会挤：降到 480px 时缩小植株与字号，避免中文竖排 */
@media (max-width: 480px) {
  .fg-plants { gap: 4px; }
  .fg-label { font-size: 0.78rem; }
  .fg-stage { font-size: var(--hf-f-micro); }
  .fg-footnote { font-size: 0.72rem; letter-spacing: 0.1em; }
}
</style>
