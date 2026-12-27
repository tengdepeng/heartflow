<template>
  <Teleport to="body">
    <Transition name="gps-fade">
      <div
        v-if="open"
        class="gps-backdrop"
        role="presentation"
        data-testid="garden-plant-sheet-backdrop"
        @pointerdown.self="close"
      >
        <section
          class="gps-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gps-title"
          data-testid="garden-plant-sheet"
        >
          <header class="gps-head">
            <span class="gps-kicker">心流花园 · {{ label }}</span>
            <button class="gps-close" type="button" aria-label="收起花园小笺" data-testid="gps-close" @click="close">
              <svg viewBox="0 0 14 14" width="11" height="11" aria-hidden="true">
                <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" />
              </svg>
            </button>
          </header>

          <div class="gps-hero">
            <div class="gps-ring" :style="{ '--gps-p': percent + '%' }" aria-hidden="true">
              <span>{{ percent }}%</span>
            </div>
            <div class="gps-hero-text">
              <h2 id="gps-title" class="gps-title">{{ stageText }} · {{ varietyLabel }}</h2>
              <p class="gps-desc">{{ meta.desc }}</p>
            </div>
          </div>

          <div class="gps-stats">
            <div class="gps-stat">
              <span class="gps-stat-k">本轮</span>
              <strong class="gps-stat-v">{{ effectiveMinutes }}<small>/{{ target }} 分</small></strong>
            </div>
            <div class="gps-stat">
              <span class="gps-stat-k">累计</span>
              <strong class="gps-stat-v">{{ entry?.lifetimeMinutes ?? 0 }}<small> 分</small></strong>
            </div>
            <div class="gps-stat">
              <span class="gps-stat-k">今日</span>
              <strong class="gps-stat-v">{{ entry?.todayMinutes ?? 0 }}<small> 分</small></strong>
            </div>
            <div class="gps-stat">
              <span class="gps-stat-k">开花</span>
              <strong class="gps-stat-v">{{ entry?.blooms ?? 0 }}<small> 次</small></strong>
            </div>
          </div>

          <p v-if="ready" class="gps-ready" data-testid="gps-ready">这株已经结籽，可以收成种子了。</p>

          <div class="gps-actions">
            <button
              v-if="isActive"
              class="gps-btn"
              :class="{ 'gps-btn--primary': !ready && focusState !== 'busy' }"
              type="button"
              :disabled="focusState === 'busy'"
              data-testid="gps-start-focus"
              @click="startFocus"
            >{{ startFocusLabel }}</button>
            <button
              v-else
              class="gps-btn"
              :class="{ 'is-current': isActive }"
              type="button"
              :disabled="locked"
              data-testid="gps-select"
              @click="selectThis"
            >{{ locked ? '本轮专注中 · 结束后可换株' : '设为正在照料' }}</button>
            <button
              v-if="ready"
              class="gps-btn gps-btn--primary"
              type="button"
              data-testid="gps-harvest"
              @click="doHarvest"
            >收成种子</button>
          </div>
          <p v-if="isActive && focusState === 'running'" class="gps-focus-live" data-testid="gps-focus-live">
            这一轮专注正在长进这株，结束后自动落账。
          </p>
          <p v-else-if="isActive && focusState === 'paused'" class="gps-focus-live" data-testid="gps-focus-live">
            这一轮已暂停，继续后仍会记在这株。
          </p>

          <div class="gps-seeds">
            <div class="gps-seeds-head">
              <span>种子库</span>
              <span>{{ seeds.length }} 颗</span>
            </div>
            <ul v-if="seeds.length" class="gps-seed-list">
              <li v-for="seed in seeds" :key="seed.id" class="gps-seed">
                <span class="gps-seed-main">
                  <span class="gps-seed-mood">{{ moodLabels[seed.mood] ?? seed.mood }}</span>
                  <span class="gps-seed-content">{{ seed.content }}</span>
                </span>
                <button type="button" class="gps-sow" data-testid="gps-sow" @click="doSow(seed)">播进这株</button>
              </li>
            </ul>
            <p v-else class="gps-empty">还没有种子。把这株照料到 100% 并收成，就能得到第一颗。</p>
          </div>

          <p v-if="notice" class="gps-notice" role="status" data-testid="gps-notice">{{ notice }}</p>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { PLANT_VARIETIES, STAGE_LABELS, stageOf } from '../modules/emotion/garden-plants'
import { useGardenPlantCustom } from '../modules/emotion/use-garden-plant-custom'
import {
  MOOD_TO_VARIETY,
  makeHarvestSeed,
} from '../modules/garden/seed-cycle'
import {
  GARDEN_CYCLE_TARGET_MINUTES,
  GARDEN_SLOT_LABELS,
  gardenSlotReady,
  setActiveGardenSlot,
  useGardenPlantGrowth,
} from '../modules/garden/plant-growth'
import { usePlaySeeds } from '../modules/play/seeds'

const props = withDefaults(defineProps<{
  open: boolean
  slotId: string
  livePercent?: number
  liveMinutes?: number
  /** 当前计时器状态：idle 可开始照料；running/paused 锁定当前照料花株；busy=其他计时占着 */
  focusState?: 'idle' | 'running' | 'paused' | 'busy'
}>(), { livePercent: 0, liveMinutes: 25, focusState: 'idle' })

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'start-focus', slotId: string): void
}>()

const SLOT_META: Record<string, { label: string; desc: string }> = {
  novel: { label: GARDEN_SLOT_LABELS.novel, desc: '写小说这一件事的专注，会一寸一寸长进这株。' },
  reading: { label: GARDEN_SLOT_LABELS.reading, desc: '读论文这一件事的专注，会一寸一寸长进这株。' },
  calligraphy: { label: GARDEN_SLOT_LABELS.calligraphy, desc: '练字这一件事的专注，会一寸一寸长进这株。' },
}
const moodLabels: Record<string, string> = {
  happy: '喜', calm: '静', sad: '幽', excited: '跃', tired: '倦',
}
const target = GARDEN_CYCLE_TARGET_MINUTES

const { growth, activeSlot, harvest } = useGardenPlantGrowth()
const { slots, setSlot } = useGardenPlantCustom()
const playSeeds = usePlaySeeds()
const { seeds } = playSeeds

const meta = computed(() => SLOT_META[props.slotId] ?? { label: props.slotId, desc: '这一株的专注。' })
const label = computed(() => meta.value.label)
const entry = computed(() => growth.value[props.slotId])
const isActive = computed(() => activeSlot.value === props.slotId)
const locked = computed(() => props.focusState !== 'idle')
const variety = computed(() => slots.value[props.slotId]?.variety ?? 'lotus')
const varietyLabel = computed(() => PLANT_VARIETIES[variety.value]?.label ?? variety.value)

const livePercent = computed(() => {
  const p = Number(props.livePercent)
  return Number.isFinite(p) ? Math.min(100, Math.max(0, p)) : 0
})
const liveMinutes = computed(() => {
  const m = Number(props.liveMinutes)
  return Number.isFinite(m) && m > 0 ? Math.min(240, m) : 25
})
const startFocusLabel = computed(() => {
  if (props.focusState === 'running') return '正在照料中 · 收起小笺'
  if (props.focusState === 'paused') return '继续这一轮照料'
  if (props.focusState === 'busy') return '其他计时进行中'
  return `开始照料 · ${liveMinutes.value} 分钟`
})
/** 展示值：已落盘本轮 + 正在照料这株时的实时增量（不写盘） */
const effectiveMinutes = computed(() => {
  const base = entry.value?.cycleMinutes ?? 0
  const liveAdd = isActive.value ? (livePercent.value / 100) * liveMinutes.value : 0
  return Math.min(target, Math.round(base + liveAdd))
})
const percent = computed(() => Math.min(100, Math.max(0, Math.round((effectiveMinutes.value / target) * 100))))
const ready = computed(() => gardenSlotReady(entry.value))
const stageText = computed(() => ready.value ? '可收成' : STAGE_LABELS[stageOf(percent.value)])

const notice = ref('')
let noticeTimer: number | null = null
function say(text: string): void {
  notice.value = text
  if (noticeTimer !== null) window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { notice.value = ''; noticeTimer = null }, 2600)
}

function close(): void {
  emit('update:open', false)
}

function selectThis(): void {
  if (locked.value) return
  setActiveGardenSlot(props.slotId)
  say(`已把这株设为照料中 · 点开始就可落笔`)
}

function startFocus(): void {
  if (!isActive.value) return
  emit('start-focus', props.slotId)
}

function doHarvest(): void {
  if (!ready.value) return
  const ok = harvest(props.slotId)
  if (!ok) return
  const seed = makeHarvestSeed(variety.value, varietyLabel.value)
  playSeeds.save([seed, ...seeds.value])
  say(`收成了 1 颗${varietyLabel.value}种子`)
}

function doSow(seed: (typeof seeds.value)[number]): void {
  const nextVariety = MOOD_TO_VARIETY[seed.mood]
  if (!nextVariety) return
  setSlot(props.slotId, { variety: nextVariety })
  playSeeds.save(seeds.value.filter(s => s.id !== seed.id))
  say(`已把「${seed.content}」播进${label.value}`)
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && props.open) {
    e.stopPropagation()
    close()
  }
}

watch(() => props.open, (open) => {
  if (open) notice.value = ''
})

useBodyScrollLock(() => props.open)
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  if (noticeTimer !== null) window.clearTimeout(noticeTimer)
})
</script>

<style scoped>
.gps-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(32, 22, 10, 0.42);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}
.gps-card {
  width: min(430px, calc(100vw - 28px));
  max-height: min(82dvh, 620px);
  overflow-y: auto;
  padding: 18px 18px 16px;
  border-radius: 20px;
  border: 1px solid rgba(201, 168, 119, 0.72);
  background: linear-gradient(165deg, #fbf3e2 0%, #f3e5cc 100%);
  box-shadow: 0 24px 60px rgba(46, 29, 10, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.55);
  color: #3d2b18;
}
.gps-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.gps-kicker {
  font-size: 0.76rem;
  letter-spacing: 0.1em;
  color: #7a5630;
}
.gps-close {
  appearance: none;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(122, 74, 19, 0.24);
  background: rgba(255, 250, 240, 0.7);
  color: #6b4216;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.gps-close:focus-visible,
.gps-btn:focus-visible,
.gps-sow:focus-visible {
  outline: 2px solid #9c6a2f;
  outline-offset: 2px;
}
.gps-hero {
  display: flex;
  align-items: center;
  gap: 14px;
}
.gps-ring {
  --gps-p: 0%;
  flex: none;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: conic-gradient(#9c6a2f var(--gps-p), rgba(122, 74, 19, 0.14) 0);
  display: grid;
  place-items: center;
  position: relative;
}
.gps-ring::before {
  content: '';
  position: absolute;
  inset: 6px;
  border-radius: 50%;
  background: #fbf3e2;
}
.gps-ring span {
  position: relative;
  font-size: 0.82rem;
  font-weight: 600;
  color: #6b4216;
  font-variant-numeric: tabular-nums;
}
.gps-hero-text { min-width: 0; }
.gps-title {
  margin: 0;
  font-size: 1.22rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: #3d2b18;
}
.gps-desc {
  margin: 5px 0 0;
  font-size: 0.78rem;
  line-height: 1.55;
  color: #6b5638;
}
.gps-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  margin-top: 14px;
}
.gps-stat {
  padding: 8px 4px;
  border-radius: 12px;
  border: 1px solid rgba(122, 74, 19, 0.14);
  background: rgba(255, 251, 241, 0.72);
  text-align: center;
}
.gps-stat-k {
  display: block;
  font-size: 0.66rem;
  color: #7a5630;
  margin-bottom: 2px;
}
.gps-stat-v {
  display: block;
  font-size: 0.9rem;
  font-weight: 600;
  color: #4a3118;
  font-variant-numeric: tabular-nums;
}
.gps-stat-v small {
  font-size: 0.62rem;
  font-weight: 500;
  color: #7a5630;
}
.gps-ready {
  margin: 12px 0 0;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(156, 106, 47, 0.3);
  background: rgba(228, 188, 120, 0.24);
  font-size: 0.76rem;
  color: #6b4216;
}
.gps-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.gps-btn {
  appearance: none;
  flex: 1 1 130px;
  min-height: 38px;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid rgba(122, 74, 19, 0.3);
  background: rgba(255, 250, 240, 0.68);
  color: #5c3d19;
  font-size: 0.8rem;
  cursor: pointer;
}
.gps-btn.is-current {
  border-color: rgba(122, 74, 19, 0.5);
  background: rgba(122, 74, 19, 0.1);
  color: #6b4216;
}
.gps-btn:disabled {
  opacity: 0.58;
  cursor: not-allowed;
}
.gps-focus-live {
  margin: 8px 0 0;
  font-size: 0.72rem;
  line-height: 1.55;
  color: #7a5630;
}
.gps-btn--primary {
  border-color: #7a4a13;
  background: #7a4a18;
  color: #fff6e6;
}
.gps-seeds {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid rgba(122, 74, 19, 0.16);
}
.gps-seeds-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
  color: #6b5638;
  margin-bottom: 6px;
}
.gps-seed-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 5px;
  max-height: 142px;
  overflow-y: auto;
}
.gps-seed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid rgba(122, 74, 19, 0.12);
  background: rgba(255, 251, 241, 0.6);
}
.gps-seed-main {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}
.gps-seed-mood {
  flex: none;
  font-size: 0.68rem;
  color: #7a5630;
}
.gps-seed-content {
  font-size: 0.74rem;
  color: #4a3118;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.gps-sow {
  appearance: none;
  flex: none;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(122, 74, 19, 0.28);
  background: transparent;
  color: #6b4216;
  font-size: 0.7rem;
  cursor: pointer;
}
.gps-empty {
  margin: 0;
  font-size: 0.74rem;
  line-height: 1.6;
  color: #7a6447;
}
.gps-notice {
  margin: 10px 0 0;
  font-size: 0.74rem;
  color: #8a4a1e;
}
.gps-fade-enter-active,
.gps-fade-leave-active {
  transition: opacity 180ms ease;
}
.gps-fade-enter-from,
.gps-fade-leave-to {
  opacity: 0;
}
@media (max-width: 380px) {
  .gps-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>