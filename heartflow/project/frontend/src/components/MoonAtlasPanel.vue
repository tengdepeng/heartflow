<script setup lang="ts">
// ============================================================
// 星空 · 月面地名导览面板（INCR-512）
// 正交投影把月面地名（月海/环形山/山脉…）绘到单位月盘上，
// 支持按类型筛选 / 关键词搜索 / 按直径排序 / 悬停查看详情。
// 数据纯本地静态库，零网络。
// ============================================================
import { ref, computed } from 'vue'
import {
  LUNAR_FEATURES,
  FEATURE_TYPE_LABEL,
  FEATURE_TYPE_ORDER,
  featuresByType,
  searchFeatures,
  sortByDiameter,
  projectToDisc,
  discRadius,
  isFarSide,
} from '../modules/sky/moon-atlas'
import type { LunarFeature, LunarFeatureType } from '../modules/sky/moon-atlas'

const cx = 150
const cy = 150
const R = 132

const type = ref<LunarFeatureType | ''>('')
const query = ref('')
const desc = ref(true)
const hover = ref<LunarFeature | null>(null)
const selected = ref<LunarFeature | null>(null)

const list = computed<LunarFeature[]>(() => {
  const base = searchFeatures(query.value)
  const byType = featuresByType(type.value).filter((f) => base.includes(f))
  return sortByDiameter(byType, desc.value)
})

const nearSideCount = computed(() => list.value.filter((f) => !isFarSide(f)).length)

interface Plotted {
  feature: LunarFeature
  x: number
  y: number
  r: number
  visible: boolean
  far: boolean
}

const plotted = computed<Plotted[]>(() =>
  list.value.map((f) => {
    const p = projectToDisc(f.lat, f.lon)
    return {
      feature: f,
      x: cx + p.x * R,
      y: cy - p.y * R,
      r: Math.max(2.5, discRadius(f.diameter) * R),
      visible: p.visible,
      far: isFarSide(f),
    }
  }),
)

const active = computed<LunarFeature | null>(() => hover.value ?? selected.value)

function typeLabel(t: LunarFeatureType): string {
  return FEATURE_TYPE_LABEL[t]
}

function pick(f: LunarFeature): void {
  selected.value = selected.value?.id === f.id ? null : f
}
</script>

<template>
  <section class="mna-panel">
    <header class="mna-head">
      <div>
        <h4 class="mna-title">🌕 月面地名导览</h4>
        <p class="mna-hint">正交投影 · 月海/环形山/山脉标注 · 近地面 {{ nearSideCount }} / 共 {{ LUNAR_FEATURES.length }}</p>
      </div>
      <button class="mna-sort" type="button" @click="desc = !desc">
        {{ desc ? '直径 ↓' : '直径 ↑' }}
      </button>
    </header>

    <div class="mna-body">
      <!-- 月盘 -->
      <div class="mna-disc-wrap">
        <svg :viewBox="`0 0 300 300`" class="mna-svg" role="img" aria-label="月面地名投影图">
          <defs>
            <radialGradient id="mnaSurface" cx="42%" cy="38%" r="72%">
              <stop offset="0%" stop-color="rgba(232,228,214,0.20)" />
              <stop offset="70%" stop-color="rgba(180,176,164,0.10)" />
              <stop offset="100%" stop-color="rgba(120,118,110,0.05)" />
            </radialGradient>
          </defs>
          <circle :cx="cx" :cy="cy" :r="R" fill="url(#mnaSurface)" stroke="rgba(214,208,190,0.4)" />
          <ellipse :cx="cx" :cy="cy" :rx="R * 0.66" :ry="R" fill="none" stroke="rgba(214,208,190,0.12)" stroke-dasharray="3 5" />
          <ellipse :cx="cx" :cy="cy" :rx="R * 0.33" :ry="R" fill="none" stroke="rgba(214,208,190,0.12)" stroke-dasharray="3 5" />

          <g v-for="p in plotted" :key="p.feature.id">
            <circle
              :cx="p.x"
              :cy="p.y"
              :r="p.r"
              class="mna-feat"
              :class="[{ 'is-far': p.far, 'is-active': active?.id === p.feature.id }, 'mna-' + p.feature.type]"
              @mouseenter="hover = p.feature"
              @mouseleave="hover = null"
              @click="pick(p.feature)"
            />
          </g>
        </svg>

        <!-- 悬停/选中详情卡 -->
        <div v-if="active" class="mna-card">
          <div class="mna-card-head">
            <b>{{ active.nameZh }}</b>
            <span class="mna-card-type">{{ typeLabel(active.type) }}</span>
          </div>
          <p class="mna-card-latin">{{ active.name }}</p>
          <p class="mna-card-meta">
            {{ active.lat >= 0 ? 'N' : 'S' }}{{ Math.abs(active.lat) }}° ·
            {{ active.lon >= 0 ? 'E' : 'W' }}{{ Math.abs(active.lon) }}° · ⌀ {{ active.diameter }} km
          </p>
          <p v-if="isFarSide(active)" class="mna-card-far">🌑 位于月面背面，正面观测不可见</p>
        </div>
      </div>

      <!-- 侧栏：筛选 + 列表 -->
      <div class="mna-side">
        <input class="mna-search" type="search" v-model="query" placeholder="搜索中/拉丁名…" aria-label="搜索月面地名" />
        <div class="mna-chips">
          <button class="mna-chip" :class="{ 'is-active': !type }" type="button" @click="type = ''">全部</button>
          <button
            v-for="t in FEATURE_TYPE_ORDER"
            :key="t"
            class="mna-chip"
            :class="{ 'is-active': type === t }"
            type="button"
            @click="type = t"
          >{{ typeLabel(t) }}</button>
        </div>

        <ul class="mna-list">
          <li
            v-for="f in list"
            :key="f.id"
            class="mna-item"
            :class="{ 'is-active': active?.id === f.id, 'is-far': isFarSide(f) }"
            role="button"
            tabindex="0"
            :aria-label="`月面地貌 ${f.name}，${typeLabel(f.type)}，直径 ${f.diameter} 公里`"
            @mouseenter="hover = f"
            @mouseleave="hover = null"
            @click="pick(f)"
            @keydown.enter.prevent.stop="pick(f)"
            @keydown.space.prevent.stop="pick(f)"
          >
            <span class="mna-dot" :class="'mna-' + f.type" />
            <span class="mna-item-name">{{ f.nameZh }}</span>
            <span class="mna-item-d">{{ f.diameter }}km</span>
          </li>
          <li v-if="list.length === 0" class="mna-empty">未找到匹配的月面地名。</li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.mna-panel {
  margin-top: var(--hf-s-lg); padding-top: var(--hf-s-md); border-top: 1px dashed var(--hf-overlay-white-9);
}
.mna-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.mna-title { margin: 0; }
.mna-hint { margin: var(--hf-s-xs) 0 var(--hf-s-md); font-size: var(--hf-f-xs); opacity: 0.62; }
.mna-sort {
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: 1px solid rgba(214, 208, 190, 0.3);
  border-radius: var(--hf-r-pill); background: var(--bg-surface); color: inherit; cursor: pointer;
}
.mna-body { display: flex; gap: var(--hf-s-lg); flex-wrap: wrap; align-items: flex-start; }
.mna-disc-wrap { position: relative; flex: 0 0 300px; max-width: 300px; }
.mna-svg { width: 100%; height: auto; display: block; }
.mna-feat {
  fill: rgba(214, 208, 190, 0.28); stroke: rgba(214, 208, 190, 0.55); stroke-width: 0.8;
  cursor: pointer; transition: fill calc(var(--hf-motion-sm) + 10ms), stroke calc(var(--hf-motion-sm) + 10ms);
}
.mna-feat.is-active { fill: rgba(138, 180, 255, 0.5); stroke: rgb(var(--hf-ink-azure-138-180-255-rgb)); }
.mna-feat.is-far { opacity: 0.35; stroke-dasharray: 2 2; }
.mna-mare, .mna-oceanus { fill: rgba(120, 140, 180, 0.30); }
.mna-sinus { fill: rgba(120, 160, 180, 0.30); }
.mna-crater { fill: rgba(200, 190, 170, 0.24); }
.mna-montes { fill: rgba(190, 150, 120, 0.32); }
.mna-basin { fill: rgba(160, 130, 190, 0.28); }
.mna-rupes { fill: rgba(220, 180, 140, 0.32); }
.mna-card {
  margin-top: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), .35);
  border-radius: var(--hf-r-md); background: rgba(14, 18, 34, 0.5);
}
.mna-card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.mna-card-head b { font-size: var(--hf-f-sm); }
.mna-card-type { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(138, 180, 255, 0.14); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); }
.mna-card-latin { margin: var(--hf-s-xxs) 0; font-size: var(--hf-f-xs); opacity: 0.6; }
.mna-card-meta { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); opacity: 0.78; }
.mna-card-far { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: var(--warning); opacity: 0.85; }
.mna-side { flex: 1 1 240px; min-width: 220px; }
.mna-search {
  width: 100%; padding: var(--hf-s-sm) var(--hf-s-md); font-size: var(--hf-f-sm); box-sizing: border-box;
  border: 1px solid rgba(148, 163, 184, 0.28); border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2); color: inherit; margin-bottom: var(--hf-s-sm);
}
.mna-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.mna-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: var(--hf-r-pill); background: transparent; color: var(--w2-mna-chip-fg, inherit); cursor: pointer; transition: all calc(var(--hf-motion-sm) + 10ms);
}
.mna-chip.is-active { border-color: rgb(var(--hf-ink-azure-138-180-255-rgb)); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); background: rgba(138, 180, 255, 0.12); }
.mna-list { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; display: grid; gap: var(--hf-s-xs); }
.mna-item {
  display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs); cursor: pointer; border: 1px solid transparent; transition: all calc(var(--hf-motion-sm) - 10ms);
}
.mna-item:hover { background: var(--hf-overlay-white-2); }
.mna-item.is-active { border-color: rgba(138, 180, 255, 0.4); background: rgba(138, 180, 255, 0.1); }
/* W2：远侧条目整行弱化（dot+name+d 一起淡）。原 0.6 × .mna-item-d 自身 0.55 = opTotal 0.33，
   探针实测深底 2.59:1 / 浅底 2.05:1；连同 .mna-item-d 非远侧态 0.55（浅底 3.74:1）一并不达标。
   现值 is-far 0.75 × d 自身 0.9：非远侧 opTotal 0.9（深底 13.1 / 浅底 11.2），
   远侧 opTotal 0.675（深底 7.6 / 浅底 5.3），双主题双态均 ≥4.5，层级弱化语义保留。 */
.mna-item.is-far { opacity: 0.75; }
.mna-item:focus-visible { outline: 2px solid rgba(138, 180, 255, 0.6); outline-offset: 2px; }
.mna-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; border: 1px solid rgba(214, 208, 190, 0.5); }
.mna-item-name { flex: 1; }
.mna-item-d { font-size: var(--hf-f-xs); opacity: 0.9; font-variant-numeric: tabular-nums; }
.mna-empty { padding: var(--hf-s-lg); text-align: center; font-size: var(--hf-f-sm); opacity: 0.9; }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .mna-chip { --w2-mna-chip-fg: #2f5fc0; }
[data-bg="light"] .mna-chip.is-active { color: #1a4fb0; } /* .is-active 硬编码 #8ab4ff 压变量，浅底 1.75→5.0 */
</style>
