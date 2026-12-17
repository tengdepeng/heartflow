<template>
  <section class="cry-panel" aria-label="结晶画廊">
    <div class="hf-panel-head cry-panel-head">
      <span class="hf-panel-title cry-panel-title">💎 结晶画廊</span>
      <span class="hf-panel-sub cry-panel-sub">专注完成 · 凝时成晶</span>
    </div>

    <!-- 概览 -->
    <div class="cry-block">
      <span class="cry-block-label">结晶概览</span>
      <div class="cry-stats">
        <div class="cry-stat"><span class="cry-stat-num">{{ crystals.length }}</span><span class="cry-stat-label">结晶</span></div>
        <div class="cry-stat"><span class="cry-stat-num">{{ perfectCount }}</span><span class="cry-stat-label">完美之晶</span></div>
        <div class="cry-stat"><span class="cry-stat-num">{{ avgIntensity }}</span><span class="cry-stat-label">均强度</span></div>
        <div class="cry-stat"><span class="cry-stat-num">{{ todayCount }}</span><span class="cry-stat-label">今日</span></div>
      </div>
      <p v-if="crystals.length === 0" class="cry-empty">尚无结晶。完成一次专注，时间将凝结为第一颗结晶。</p>
    </div>

    <!-- 画廊 -->
    <div v-if="crystals.length" class="cry-block">
      <span class="cry-block-label">画廊 · 最近 {{ crystals.length }} 颗</span>
      <div class="cry-gallery">
        <div v-for="c in crystals" :key="c.id" class="cry-gem" :style="{ borderColor: c.color + '44' }">
          <div class="cry-gem-visual" :style="{ background: `radial-gradient(circle at 35% 30%, ${c.color}66, ${c.color}22 70%)` }">
            <span class="cry-gem-shape" :style="{ color: c.color }">{{ shapeIcon(c.shape) }}</span>
          </div>
          <div class="cry-gem-body">
            <strong class="cry-gem-name" :style="{ color: c.color }">{{ shapeLabel(c.shape) }}</strong>
            <span class="cry-gem-meta">强度 {{ Math.round(c.intensity * 100) }}% · {{ fmtDate(c.createdAt) }}</span>
            <span v-if="c.tags.length" class="cry-gem-tags">{{ c.tags.slice(0, 3).join(' · ') }}</span>
            <span v-if="c.insight" class="cry-gem-insight">{{ c.insight }}</span>
            <router-link class="cry-gem-timeline" :to="{ path: '/timeline', query: { date: localDay(c.createdAt) } }" :title="`在时间线查看 ${localDay(c.createdAt)}`">在时间线看这天 →</router-link>
          </div>
          <button class="hf-btn danger" @click="removeCrystal(c.id)" aria-label="删除这颗结晶"><UiIcon name="close" /></button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import { storage } from '../../engine/storage'
import { remove } from '../../modules/crystal'
import { getLocalDateKey } from '../../utils/time'
import type { TimeCrystal, CrystalShape } from '../../types'

const crystals = ref<TimeCrystal[]>([])

const SHAPE_META: Record<CrystalShape, { label: string; icon: string }> = {
  sphere: { label: '完美之晶', icon: '💎' },
  dodecahedron: { label: '精雕', icon: '✨' },
  octahedron: { label: '成色', icon: '💠' },
  tetrahedron: { label: '初凝', icon: '🔷' },
  irregular: { label: '残晶', icon: '🪨' },
}

const perfectCount = computed(() => crystals.value.filter(c => c.shape === 'sphere').length)
// 今日结晶：按「本地日历日」统计。createdAt 是 UTC ISO 时间戳，必须两边都取本地键，
// 否则东八区 00:00–08:00 的记录会被算到「昨天」（UTC 日期比本地早一天）。
const todayCount = computed(() => {
  const today = getLocalDateKey(new Date())
  return crystals.value.filter(c => getLocalDateKey(new Date(c.createdAt)) === today).length
})
const avgIntensity = computed(() => {
  if (!crystals.value.length) return 0
  return Math.round(crystals.value.reduce((s, c) => s + c.intensity, 0) / crystals.value.length * 100)
})

function shapeLabel(shape: CrystalShape): string {
  return SHAPE_META[shape]?.label ?? shape
}

function shapeIcon(shape: CrystalShape): string {
  return SHAPE_META[shape]?.icon ?? '💎'
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
/** 本地日历日键，与时间线的 ?date= 定位同一口径（createdAt 是 UTC ISO） */
function localDay(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

function removeCrystal(id: string) {
  remove(id)
  load()
}

function load() {
  crystals.value = [...storage.getCrystals()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

onMounted(load)
</script>

<style scoped>
.cry-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}

.cry-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.cry-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.cry-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}

.cry-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}

.cry-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}

.cry-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.cry-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}

.cry-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.cry-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}

.cry-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  text-align: center;
}

.cry-gallery {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.cry-gem {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}

.cry-gem-visual {
  width: 44px;
  height: 44px;
  border-radius: var(--hf-r-md);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.cry-gem-shape {
  font-size: var(--hf-f-xl);
}

.cry-gem-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.cry-gem-name {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
}

.cry-gem-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}

.cry-gem-tags {
  font-size: var(--hf-f-micro);
  color: var(--text-medium);
}

.cry-gem-timeline {
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  text-decoration: none;
  align-self: flex-start;
}
.cry-gem-timeline:hover {
  text-decoration: underline;
}

.cry-gem-insight {
  font-size: var(--hf-f-micro);
  line-height: 1.5;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.7);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.cry-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  background: rgba(var(--accent-rgb), 0.12);
  color: rgba(var(--accent-text-rgb), 0.9);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.cry-btn.danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
  color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.9);
}
</style>
