<template>
  <div class="gpp-panel" data-test="garden-plant-panel">
    <!-- 首页三株展示开关：默认开、可关、持久化（宪法第二条内核）。
         与下方「品种自定义」解耦：关掉只是回到无花园的旧首页，不影响品种配置。 -->
    <div
      class="toggle-row"
      role="switch"
      :aria-checked="showcase"
      tabindex="0"
      data-test="garden-showcase-toggle"
      @click="setShowcase(!showcase)"
      @keydown.enter="setShowcase(!showcase)"
      @keydown.space.prevent="setShowcase(!showcase)"
    >
      <div class="toggle-info">
        <span class="toggle-label">首页展示三株花园</span>
        <span class="toggle-desc">{{ showcase ? '已显示：首页计时器下方展示荷/兰/竹三株，随专注进度生长' : '已隐藏：首页回到无花园的布局，品种配置仍保留' }}</span>
      </div>
      <span class="switch" :class="{ on: showcase }" aria-hidden="true">
        <span class="switch-knob"></span>
      </span>
    </div>

    <!-- 总开关：关闭时零 DOM，专注花园配置不生效（宪法第二条：默认关 = 零行为变化） -->
    <div
      class="toggle-row"
      role="switch"
      data-test="garden-custom-toggle"
      :aria-checked="enabled"
      tabindex="0"
      @click="setEnabled(!enabled)"
      @keydown.enter="setEnabled(!enabled)"
      @keydown.space.prevent="setEnabled(!enabled)"
    >
      <div class="toggle-info">
        <span class="toggle-label">专注花园 · 植物自定义</span>
        <span class="toggle-desc">{{ enabled ? '已开启：可逐株指定品种、画风与墨色，三株预览即时生效' : '默认关闭：情绪花房保持原样，不写入额外配置' }}</span>
      </div>
      <span class="switch" :class="{ on: enabled }" aria-hidden="true">
        <span class="switch-knob"></span>
      </span>
    </div>

    <div v-if="enabled" class="gpp-body">
      <p class="gpp-intro">
        三株植物的<strong>形态由专注进度决定</strong>（芽 → 苞 → 半开 → 盛放 → 结籽，语义锁定不可改）；
        这里只换<strong>品种、画风、墨色</strong>——同一进度下无论怎么换主题，形态始终一致。
      </p>

      <div class="gpp-slots">
        <section
          v-for="slot in slotRows"
          :key="slot.id"
          class="gpp-slot"
          :data-slot="slot.id"
        >
          <header class="gpp-slot-head">
            <span class="gpp-slot-name">{{ slot.label }}</span>
            <span class="gpp-slot-stage" :data-stage="stageOf(demoProgress[slot.id])">{{ stageLabelOf(slot.id) }}</span>
          </header>

          <!-- 实时预览：改品种/画风/墨色立刻看到，避免孤儿面板 -->
          <div class="gpp-preview">
            <GardenFlower
              type="calm"
              :variety="slot.config.variety"
              :progress="demoProgress[slot.id]"
              :palette="slot.config.palette"
              :ink-density="slot.config.inkDensity"
              :size="112"
              :paused="true"
            />
          </div>

          <!-- 生长演示：仅本地预览，不写 KV；五档映射固定 -->
          <label class="gpp-field">
            <span class="gpp-field-label">生长演示 <em>{{ demoProgress[slot.id] }}%</em></span>
            <input
              class="gpp-range"
              type="range"
              min="0"
              max="100"
              step="1"
              :value="demoProgress[slot.id]"
              :aria-label="`${slot.label} 生长演示进度`"
              @input="onDemoInput(slot.id, $event)"
            />
          </label>

          <div class="gpp-field">
            <span class="gpp-field-label">品种</span>
            <div class="gpp-varieties" role="group" :aria-label="`${slot.label} 品种`">
              <button
                v-for="vid in varietyIds"
                :key="vid"
                type="button"
                class="gpp-variety hf-press"
                :class="{ active: slot.config.variety === vid }"
                :aria-pressed="slot.config.variety === vid"
                :aria-label="varietyLabel(vid)"
                :title="varietyLabel(vid)"
                :data-variety="vid"
                @click="setSlot(slot.id, { variety: vid })"
              >{{ varietyShort(vid) }}</button>
            </div>
          </div>

          <div class="gpp-field">
            <span class="gpp-field-label">画风</span>
            <div class="gpp-palettes" role="group" :aria-label="`${slot.label} 画风`">
              <button
                v-for="pid in paletteIds"
                :key="pid"
                type="button"
                class="gpp-palette hf-press"
                :class="{ active: slot.config.palette === pid }"
                :aria-pressed="slot.config.palette === pid"
                :data-palette="pid"
                @click="setSlot(slot.id, { palette: pid })"
              >
                <span class="gpp-swatch" :style="{ background: paletteColor(pid) }"></span>
                <span :title="paletteLabel(pid)">{{ paletteShort(pid) }}</span>
              </button>
            </div>
          </div>

          <label class="gpp-field">
            <span class="gpp-field-label">墨色浓淡 <em>{{ Math.round(slot.config.inkDensity * 100) }}%</em></span>
            <input
              class="gpp-range"
              type="range"
              min="0.35"
              max="1"
              step="0.05"
              :value="slot.config.inkDensity"
              :aria-label="`${slot.label} 墨色浓淡`"
              @input="onInkInput(slot.id, $event)"
            />
          </label>
        </section>
      </div>

      <footer class="gpp-footer">
        <button class="bg-btn" type="button" @click="reset">恢复默认（荷 / 兰 / 竹 · 跟随主题）</button>
        <span class="gpp-legend">五档：芽 0–24 · 苞 25–49 · 半开 50–74 · 盛放 75–99 · 结籽 100</span>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import GardenFlower from './GardenFlower.vue'
import {
  GARDEN_PALETTES,
  GARDEN_PALETTE_IDS,
  PLANT_VARIETIES,
  PLANT_VARIETY_IDS,
  STAGE_LABELS,
  stageOf,
} from '../modules/emotion/garden-plants'
import {
  PLANT_SLOT_IDS,
  useGardenPlantCustom,
} from '../modules/emotion/use-garden-plant-custom'
import type { TPlantVariety, TGardenPalette } from '../modules/emotion/garden-plants'

const { enabled, showcase, slots, setEnabled, setShowcase, setSlot, reset } = useGardenPlantCustom()

/** 三株对应原图的三项任务；演示进度沿用原图 60/40/75，不写 KV */
const SLOT_LABELS: Record<string, string> = {
  novel: '写小说',
  reading: '读文献',
  calligraphy: '练书法',
}
const INITIAL_DEMO: Record<string, number> = { novel: 60, reading: 40, calligraphy: 75 }
const demoProgress = reactive<Record<string, number>>({ ...INITIAL_DEMO })

const varietyIds = PLANT_VARIETY_IDS
const paletteIds = GARDEN_PALETTE_IDS

const slotRows = computed(() => PLANT_SLOT_IDS.map(id => ({
  id,
  label: SLOT_LABELS[id] ?? id,
  config: slots.value[id],
})))

function varietyLabel(v: TPlantVariety): string {
  return PLANT_VARIETIES[v]?.label ?? v
}
/** 窄卡片按钮用双字简称，全称放 aria-label/title，避免中文挤成竖排 */
function varietyShort(v: TPlantVariety): string {
  const short: Partial<Record<TPlantVariety, string>> = {
    chrysanthemum: '菊', osmanthus: '桂', ginkgo: '银杏',
    waterlily: '睡莲', dandelion: '蒲公英', vine: '藤蔓',
  }
  return short[v] ?? varietyLabel(v)
}
function paletteLabel(p: TGardenPalette): string {
  return GARDEN_PALETTES[p]?.label ?? p
}
function paletteShort(p: TGardenPalette): string {
  return p === 'theme' ? '主题' : paletteLabel(p)
}
function paletteColor(p: TGardenPalette): string {
  return GARDEN_PALETTES[p]?.color ?? 'var(--accent)'
}
function stageLabelOf(id: string): string {
  return STAGE_LABELS[stageOf(demoProgress[id] ?? 0)]
}
function onDemoInput(id: string, ev: Event): void {
  const v = Number((ev.target as HTMLInputElement).value)
  if (Number.isFinite(v)) demoProgress[id] = Math.min(100, Math.max(0, v))
}
function onInkInput(id: string, ev: Event): void {
  const v = Number((ev.target as HTMLInputElement).value)
  if (Number.isFinite(v)) setSlot(id, { inkDensity: v })
}
</script>

<style scoped>
.gpp-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

/* 面板内覆写继承的 .toggle-row：窄容器下 label/desc 强制分行，避免文字重叠 */
.gpp-panel > .toggle-row {
  align-items: center;
  gap: var(--hf-s-sm);
}
.gpp-panel > .toggle-row .toggle-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.gpp-panel > .toggle-row .toggle-label,
.gpp-panel > .toggle-row .toggle-desc {
  display: block;
  white-space: normal;
  line-height: 1.5;
}
.gpp-panel > .toggle-row .switch {
  flex: 0 0 auto;
}

.gpp-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background:
    radial-gradient(circle at 12% 8%, rgba(var(--accent-rgb), 0.07), transparent 55%),
    linear-gradient(135deg, rgba(var(--accent-rgb), 0.03), transparent 70%);
  border: 1px solid var(--hf-border);
}

.gpp-intro {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--hf-text-muted);
}
.gpp-intro strong {
  color: var(--hf-text);
  font-weight: 600;
}

.gpp-slots {
  display: grid;
  /* 设置页两栏布局下内容区通常仅 ~666px，三列会把按钮挤成竖排；默认两列 */
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hf-s-sm);
}

.gpp-slot {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  min-width: 0;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-border);
  background: var(--hf-bg);
}

.gpp-slot-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-xs);
}
.gpp-slot-name {
  font-size: var(--hf-f-sm);
  font-weight: 600;
  color: var(--hf-text);
}
.gpp-slot-stage {
  font-size: var(--hf-f-xs);
  color: var(--accent);
  white-space: nowrap;
}

.gpp-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 118px;
  border-radius: var(--hf-r-xs);
  background:
    radial-gradient(ellipse at 50% 100%, rgba(var(--accent-rgb), 0.07), transparent 70%);
}

.gpp-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.gpp-field-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.gpp-field-label em {
  font-style: normal;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}

.gpp-range {
  width: 100%;
  box-sizing: border-box;
  accent-color: var(--accent);
  height: 20px;
  min-width: 0;
}

.gpp-varieties {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.gpp-variety {
  min-width: 0;
  padding: 5px 0;
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-border);
  background: var(--hf-surface);
  color: var(--hf-text-muted);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: border-color var(--hf-motion-sm), color var(--hf-motion-sm), background var(--hf-motion-sm);
}
.gpp-variety:hover,
.gpp-variety.active {
  border-color: var(--accent);
  color: var(--hf-text);
  background: rgba(var(--accent-rgb), 0.1);
}

.gpp-palettes {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}
.gpp-palette span:last-child {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gpp-palette {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 0;
  padding: 5px 0;
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-border);
  background: var(--hf-surface);
  color: var(--hf-text-muted);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  transition: border-color var(--hf-motion-sm), color var(--hf-motion-sm);
}
.gpp-palette:hover,
.gpp-palette.active {
  border-color: var(--accent);
  color: var(--hf-text);
}
.gpp-swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.28);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}

.gpp-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-xs);
}
.gpp-legend {
  font-size: var(--hf-f-micro);
  color: var(--hf-text-muted);
  opacity: 0.8;
}

@media (min-width: 1600px) {
  .gpp-slots { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 639px) {
  .gpp-slots { grid-template-columns: minmax(0, 1fr); }
}
</style>
