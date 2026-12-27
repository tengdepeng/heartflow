<template>
  <section class="gsc" data-testid="gsc-panel" aria-label="种子库闭环">
    <header class="hf-panel-head gsc-head">
      <span class="gsc-kicker">🌱 种子库闭环</span>
      <span class="hf-panel-status gsc-badge">默认关 · 本地私有</span>
    </header>

    <div v-if="!enabled" class="gsc-off">
      <p class="gsc-desc">
        把逸趣阁的心情种子播种为心流花园的花株；每株真专注满 75 分钟结籽，再收成新种子。
        只在本机流转，不联网、不上报。
      </p>
      <button type="button" class="hf-btn" data-testid="gsc-enable" @click="setEnabled(true)">开启种子库闭环</button>
    </div>

    <template v-else>
      <div class="gsc-bar">
        <span class="gsc-note">种子 {{ seeds.length }} 颗 · 每株满 75 分钟结籽</span>
        <button type="button" class="hf-btn hf-btn--ghost" data-testid="gsc-disable" @click="setEnabled(false)">关闭</button>
      </div>

      <div class="gsc-grid">
        <!-- 播种：种子 → 花株 -->
        <div class="gsc-card">
          <h3 class="gsc-card-title">播种（种子 → 花园）</h3>
          <ul v-if="seeds.length" class="gsc-list">
            <li v-for="seed in seeds" :key="seed.id" class="gsc-item" :data-testid="`gsc-seed-${seed.id}`">
              <div class="gsc-item-main">
                <span class="gsc-mood">{{ moodLabels[seed.mood] ?? seed.mood }}</span>
                <span class="gsc-content" :title="seed.content">{{ seed.content }}</span>
              </div>
              <div class="gsc-sow-row" role="group" :aria-label="`播种 ${seed.content}`">
                <button
                  v-for="slotId in slotIds"
                  :key="slotId"
                  type="button"
                  class="gsc-sow"
                  :data-testid="`gsc-sow-${seed.id}-${slotId}`"
                  :title="`播种到 ${slotLabels[slotId] ?? slotId}`"
                  :aria-label="`播种到 ${slotLabels[slotId] ?? slotId}`"
                  @click="sow(seed, slotId)"
                >{{ slotShort[slotId] ?? slotId }}</button>
              </div>
            </li>
          </ul>
          <p v-else class="gsc-empty" data-testid="gsc-empty">种子库还是空的。专注完成后收获第一颗吧。</p>
        </div>

        <!-- 收获：花株 → 种子（与首页花园共用同一份长期生长档案） -->
        <div class="gsc-card">
          <h3 class="gsc-card-title">收获（花园 → 种子）</h3>
          <ul class="gsc-list">
            <li v-for="row in rows" :key="row.id" class="gsc-item">
              <div class="gsc-item-main">
                <span class="gsc-variety">{{ row.label }}</span>
                <span class="gsc-content">{{ row.varietyLabel }} · {{ row.percent }}%{{ row.isActive ? ' · 照料中' : '' }}</span>
              </div>
              <button
                type="button"
                class="gsc-harvest"
                :class="{ 'gsc-harvest--ready': row.ready }"
                :disabled="!row.ready"
                :data-testid="`gsc-harvest-${row.id}`"
                @click="harvest(row.id)"
              >{{ row.ready ? '收成种子' : `还差 ${row.remaining} 分钟` }}</button>
            </li>
          </ul>
          <p class="gsc-note">收成后这株本轮生长归零，累计分钟与开花次数保留。</p>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { makeHarvestSeed, MOOD_TO_VARIETY, useGardenSeedCycle } from '../modules/garden/seed-cycle'
import { usePlaySeeds, type TimeSeed } from '../modules/play/seeds'
import { PLANT_SLOT_IDS, useGardenPlantCustom } from '../modules/emotion/use-garden-plant-custom'
import { PLANT_VARIETIES } from '../modules/emotion/garden-plants'
import {
  GARDEN_CYCLE_TARGET_MINUTES,
  GARDEN_SLOT_LABELS,
  gardenCyclePercent,
  gardenSlotReady,
  harvestGardenSlot,
  useGardenPlantGrowth,
} from '../modules/garden/plant-growth'

const { enabled, setEnabled } = useGardenSeedCycle()
const playSeeds = usePlaySeeds()
const garden = useGardenPlantCustom()
const { growth, activeSlot } = useGardenPlantGrowth()
playSeeds.load()

const slotIds = PLANT_SLOT_IDS
const slotLabels = GARDEN_SLOT_LABELS
const slotShort: Record<string, string> = { novel: '写', reading: '读', calligraphy: '练' }
const moodLabels: Record<TimeSeed['mood'], string> = {
  happy: '喜', calm: '静', sad: '幽', excited: '跃', tired: '倦',
}

const seeds = computed(() => playSeeds.seeds.value)
const rows = computed(() => slotIds.map(id => {
  const variety = garden.slots.value[id]?.variety ?? 'lotus'
  const g = growth.value[id]
  const cycleMinutes = g?.cycleMinutes ?? 0
  return {
    id,
    label: slotLabels[id] ?? id,
    variety,
    varietyLabel: PLANT_VARIETIES[variety]?.label ?? variety,
    percent: gardenCyclePercent(g),
    ready: gardenSlotReady(g),
    remaining: Math.max(0, GARDEN_CYCLE_TARGET_MINUTES - cycleMinutes),
    isActive: activeSlot.value === id,
  }
}))

function sow(seed: TimeSeed, slotId: string): void {
  const variety = MOOD_TO_VARIETY[seed.mood]
  if (!variety || !slotIds.includes(slotId)) return
  // 真闭环：播种即消耗这颗种子（从种子库移除），而非只改花型
  garden.setSlot(slotId, { variety })
  playSeeds.save(seeds.value.filter(s => s.id !== seed.id))
}

function harvest(slotId: string): void {
  const row = rows.value.find(r => r.id === slotId)
  if (!row?.ready) return
  // 与花园小笺共用同一份生长档案：收成成功才发种子，避免两处双收或假收
  if (!harvestGardenSlot(slotId)) return
  playSeeds.save([makeHarvestSeed(row.variety, row.varietyLabel), ...seeds.value])
}
</script>

<style scoped>
.gsc {
  width: 100%;
  max-width: 640px;
  margin: var(--hf-s-md, 16px) auto 0;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--hf-overlay-white-10);
  background: var(--hf-surface-1, var(--card));
}
.gsc-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); flex-wrap: wrap; }
.gsc-kicker { font-size: var(--hf-f-md); font-weight: 600; }
.gsc-badge, .gsc-note { font-size: var(--hf-f-xs); opacity: 0.68; }
.gsc-off, .gsc-desc { margin: var(--hf-s-sm) 0; font-size: var(--hf-f-xs); line-height: 1.6; opacity: 0.84; }
.gsc-btn {
  appearance: none;
  border: 1px solid var(--hf-overlay-white-14);
  border-radius: var(--hf-r-pill, 8px);
  background: var(--hf-accent, rgb(240, 192, 64));
  color: var(--hf-ink-on-accent, #1a140c);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gsc-btn--ghost { background: transparent; color: var(--foreground); }
.gsc-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); margin: var(--hf-s-sm) 0; }
.gsc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--hf-s-sm); }
.gsc-card { border: 1px solid var(--hf-overlay-white-6); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); min-width: 0; }
.gsc-card-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-sm); font-weight: 600; }
.gsc-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--hf-s-xs); }
.gsc-item { display: grid; gap: 4px; padding: var(--hf-s-xs) 0; border-bottom: 1px solid var(--hf-overlay-white-6); }
.gsc-item-main { display: flex; align-items: center; gap: var(--hf-s-xs); min-width: 0; }
.gsc-mood, .gsc-variety { flex: none; font-size: var(--hf-f-xs); opacity: 0.8; }
.gsc-content { font-size: var(--hf-f-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gsc-sow-row { display: flex; gap: 4px; }
.gsc-sow, .gsc-harvest {
  appearance: none;
  border: 1px solid var(--hf-overlay-white-10);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--foreground);
  padding: 3px 8px;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gsc-harvest { justify-self: start; }
.gsc-harvest--ready { border-color: var(--hf-accent, rgb(240, 192, 64)); color: var(--hf-accent, rgb(240, 192, 64)); }
.gsc-sow:disabled, .gsc-harvest:disabled { opacity: 0.5; cursor: not-allowed; }
.gsc-sow:focus-visible,
.gsc-harvest:focus-visible,
.gsc .hf-btn:focus-visible {
  outline: 2px solid var(--hf-accent, rgb(240, 192, 64));
  outline-offset: 2px;
}
.gsc-empty { margin: 0; font-size: var(--hf-f-xs); opacity: 0.66; }
</style>
