<template>
  <section class="cga-panel" aria-label="星盘档案">
    <div class="hf-panel-head cga-head">
      <span class="hf-panel-title cga-title">✦ 星盘档案</span>
      <span class="hf-panel-sub cga-sub">星座 · 落点 · 引力</span>
    </div>

    <!-- 星座档案 -->
    <div class="cga-block">
      <h3 class="cga-block-title">星座档案</h3>
      <div class="cga-grid">
        <div class="cga-cell"><b>{{ constellations.length }}</b><span>星座</span></div>
        <div class="cga-cell"><b>{{ starTotal }}</b><span>星点</span></div>
        <div class="cga-cell"><b>{{ activeCount }}</b><span>激活</span></div>
      </div>

      <button class="hf-btn" :disabled="discovering" @click="discover">✦ 从结晶自动生成星座</button>

      <p v-if="constellations.length === 0" class="cga-empty">
        暂无星座 · 点击上方按键，让聚集的结晶自动形成星图
      </p>
      <div v-else class="cga-list">
        <div v-for="c in constellations" :key="c.id" class="cga-row">
          <div class="cga-row-top">
            <i class="cga-dot" :style="{ background: c.lineColor }"></i>
            <span class="cga-row-name">{{ c.name }}</span>
            <span class="hf-panel-status cga-badge" :class="c.active ? 'on' : 'off'">{{ c.active ? '已激活' : '已停用' }}</span>
          </div>
          <p v-if="c.description" class="cga-row-desc">{{ c.description }}</p>
          <div class="cga-row-meta">{{ c.starIds.length }} 颗星 · {{ fmtDate(c.createdAt) }}</div>
          <div class="cga-row-ops">
            <button class="cga-text-btn" @click="toggle(c.id)">{{ c.active ? '停用' : '激活' }}</button>
            <button class="cga-text-btn cga-del" @click="remove(c.id)">删除</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 落点足迹 -->
    <div class="cga-block">
      <h3 class="cga-block-title">落点足迹</h3>
      <p v-if="recentLandings.length === 0" class="cga-empty">
        暂无结晶落点记录 · 专注完成、结晶落定引力场时会留下足迹
      </p>
      <div v-else class="cga-list">
        <div v-for="l in recentLandings" :key="l.id" class="cga-row">
          <div class="cga-row-top">
            <i class="cga-dot" :style="{ background: l.color }"></i>
            <span class="cga-row-name">结晶落点</span>
          </div>
          <div class="cga-row-meta">{{ l.crystalId || '—' }} · {{ fmtTime(l.landedAt) }}</div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useCanvasGravityEngine } from '../modules/canvas'
import type { CanvasCrystal } from '../modules/canvas'
import type { TimeCrystal } from '../types'
import { storage } from '../engine/storage'

const gravity = useCanvasGravityEngine()
const constellations = gravity.constellations
const recentLandings = gravity.recentLandings
const discovering = ref(false)

const starTotal = computed(() =>
  constellations.value.reduce((sum, c) => sum + c.starIds.length, 0),
)
const activeCount = computed(() =>
  constellations.value.filter(c => c.active).length,
)

/** 用紧致网格为结晶推算坐标，保证聚集结晶稳定聚簇成星座（自动发现） */
function buildCanvasCrystal(tc: TimeCrystal, index: number, total: number): CanvasCrystal {
  const cols = Math.max(1, Math.ceil(Math.sqrt(total)))
  const col = index % cols
  const row = Math.floor(index / cols)
  return {
    crystal: tc,
    x: 200 + col * 60,
    y: 200 + row * 60,
    targetX: 0,
    targetY: 0,
    scale: 0.5,
    opacity: 0.7,
    floatPhase: (index * 0.7) % (Math.PI * 2),
  }
}

function discover() {
  discovering.value = true
  try {
    const crystals = storage.getCrystals().map((c, i) => buildCanvasCrystal(c, i, storage.getCrystals().length))
    gravity.discoverConstellations(crystals)
  } finally {
    discovering.value = false
  }
}

function toggle(id: string) {
  gravity.toggleConstellation(id)
}

function remove(id: string) {
  gravity.deleteConstellation(id)
}

function fmtDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fmtTime(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.cga-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  color: #e8e0d8;
  font-size: var(--hf-f-sm);
  line-height: 1.5;
}

.cga-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.cga-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.5px;
}
.cga-sub {
  font-size: var(--hf-f-xs);
  color: #8a8a80;
}

.cga-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cga-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #c8aa5a;
  letter-spacing: 0.5px;
}

.cga-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.cga-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.cga-cell b {
  font-size: var(--hf-f-lg);
  color: #e8e0d8;
}
.cga-cell span {
  font-size: var(--hf-f-xs);
  color: #8a8a80;
}

.cga-btn {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--hf-overlay-white-8);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-3);
  color: #e8e0d8;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background var(--hf-motion-md);
}
.cga-btn:hover:not(:disabled) {
  background: var(--hf-overlay-white-7);
}
.cga-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.cga-empty {
  margin: 0;
  padding: var(--hf-s-xs) var(--hf-s-xxs);
  color: #8a8a80;
  font-size: var(--hf-f-xs);
}

.cga-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cga-row {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.cga-row-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cga-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
}
.cga-row-name {
  font-weight: var(--hf-fw-medium);
  color: #e8e0d8;
}
.cga-badge {
  margin-left: auto;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
}
.cga-badge.on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
  color: #a8b79a;
}
.cga-badge.off {
  background: var(--hf-overlay-white-6);
  color: #8a8a80;
}
.cga-row-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #9a9588;
}
.cga-row-meta {
  font-size: var(--hf-f-xs);
  color: #8a8a80;
}
.cga-row-ops {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xxs);
}
.cga-text-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: none;
  background: none;
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.cga-text-btn:hover {
  color: var(--accent-text);
}
.cga-text-btn.cga-del {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
</style>