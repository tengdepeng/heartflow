<template>
  <!-- 心流花园：专注花园三株接入心流页；总开关默认关，关闭时零 DOM（宪法第二条） -->
  <section v-if="enabled" class="fg" data-test="focus-garden" aria-label="心流花园">
    <div class="fg-head">
      <span class="fg-kicker">心流花园</span>
      <span class="fg-progress-note">随本轮专注生长 {{ progressPercent }}%</span>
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
          :size="120"
          :paused="true"
        />
        <span class="fg-soil" aria-hidden="true"></span>
        <span class="fg-label">{{ row.label }}</span>
        <span class="fg-stage">{{ row.stage }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GardenFlower from './GardenFlower.vue'
import { STAGE_LABELS, stageOf } from '../modules/emotion/garden-plants'
import { PLANT_SLOT_IDS, useGardenPlantCustom } from '../modules/emotion/use-garden-plant-custom'

/** 三株对应效果图的三项专注任务 */
const SLOT_LABELS: Record<string, string> = {
  novel: '写小说',
  reading: '读论文',
  calligraphy: '练字',
}

const props = withDefaults(defineProps<{
  /** 当前专注进度 0-100（真实数据，来自 timer.progress*100）；三株同步生长 */
  progress?: number
}>(), { progress: 0 })

const { enabled, slots } = useGardenPlantCustom()

const progressPercent = computed(() => {
  const p = Number(props.progress)
  return Number.isFinite(p) ? Math.min(100, Math.max(0, Math.round(p))) : 0
})

const rows = computed(() => PLANT_SLOT_IDS.map(id => ({
  id,
  label: SLOT_LABELS[id] ?? id,
  config: slots.value[id],
  stage: STAGE_LABELS[stageOf(progressPercent.value)],
})))
</script>

<style scoped>
.fg {
  width: 100%;
  max-width: 640px;
  margin: var(--hf-s-md, 16px) auto 0;
  padding: 0 var(--hf-s-md, 16px);
}

.fg-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm, 8px);
  margin-bottom: var(--hf-s-sm, 8px);
}

.fg-kicker {
  font-size: 0.9rem;
  letter-spacing: 0.08em;
  color: var(--accent-text, var(--accent));
}

.fg-progress-note {
  font-size: 0.76rem;
  color: var(--text-muted, rgba(255, 255, 255, 0.6));
}

.fg-plants {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-md, 16px);
}

.fg-plant {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 0;
  padding: var(--hf-s-sm, 8px) 0;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0));
}

/* 水墨土壤线：随 flex 排布自然落在植株下方，给芽档「种在土里」的意境 */
.fg-soil {
  width: 56%;
  height: 1px;
  margin-top: -6px;
  background: linear-gradient(90deg, transparent, rgba(224, 169, 109, 0.5), transparent);
}

.fg-label {
  font-size: 0.86rem;
  color: var(--text-primary, #f4ede0);
  white-space: nowrap;
}

.fg-stage {
  font-size: 0.72rem;
  color: var(--text-muted, rgba(255, 255, 255, 0.55));
  white-space: nowrap;
}

/* 窄屏三列会挤：降到 480px 时三株仍同排但缩小字号与间距，避免中文竖排 */
@media (max-width: 480px) {
  .fg-plants { gap: 4px; }
  .fg-label { font-size: 0.78rem; }
  .fg-stage { font-size: 0.68rem; }
}
</style>
