<script setup lang="ts">
/**
 * 奇门遁甲 · 九宫盘面板（超级自定义 · 默认关闭 · 零行为变化）
 *
 * 数据来自本地 qimen.ts 纯算法（拆补法），不联网、不评判吉凶。
 * 开关持久化在 hf:almanac:qimen-on；接共享时钟，时柱随辰自动换盘。
 */
import { computed, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import { useNow } from '../utils/clock'
import { qimenOf, relationTagsOf } from '../modules/almanac/qimen'

const ENABLED_KEY = 'hf:almanac:qimen-on'
const enabled = ref(getKV<boolean>(ENABLED_KEY, false))
watch(enabled, (v) => setKV(ENABLED_KEY, v))

const now = useNow()
const chart = computed(() => qimenOf(now.value))
</script>

<template>
  <section class="qimen-panel" data-test="qimen-panel">
    <header class="qp-head">
      <div class="qp-title-wrap">
        <h3 class="qp-title">奇门九宫盘</h3>
        <span class="qp-sub">拆补法 · 只呈现盘面，不判吉凶</span>
      </div>
      <label class="qp-toggle">
        <input v-model="enabled" type="checkbox" data-test="qp-toggle" />
        <span>启用</span>
      </label>
    </header>

    <template v-if="enabled">
      <div class="qp-meta" data-test="qp-meta">
        <span>{{ chart.term }}</span>
        <span class="qp-mode">{{ chart.mode }}{{ chart.ju }}局 · {{ chart.yuan }}</span>
        <span>日 {{ chart.dayGanzhi }}</span>
        <span>时 {{ chart.hourGanzhi }}</span>
        <span>旬首 {{ chart.xunShou }}</span>
        <span>值符 {{ chart.zhiFu }} · 值使 {{ chart.zhiShi }}</span>
      </div>

      <div class="qp-grid" data-test="qp-grid">
        <div
          v-for="c in chart.cells"
          :key="c.n"
          class="qp-cell"
          :class="{ 'qp-cell-mid': c.n === 5, 'qp-cell-zhifu': c.god === '值符', 'qp-cell-zhishi': c.gate === chart.zhiShi }"
          :style="{ gridRow: c.row, gridColumn: c.col }"
          :data-test="'qp-cell-' + c.n"
          :data-palace="c.name"
        >
          <div class="qp-cell-top">
            <span class="qp-palace">{{ c.name }}<small>{{ c.direction }}</small></span>
            <span class="qp-god">{{ c.god || '中宫' }}</span>
          </div>
          <div class="qp-stems">
            <span class="qp-heaven" :title="'天盘 ' + c.heavenStem">{{ c.heavenStem }}</span>
            <span class="qp-earth" :title="'地盘 ' + c.earthStem">{{ c.earthStem }}</span>
          </div>
          <div class="qp-star">{{ c.star }}</div>
          <div class="qp-gate" :class="{ 'is-key': c.gate === chart.zhiShi }">{{ c.gate || '—' }}</div>
          <div
            v-show="relationTagsOf(c.relations).length"
            class="qp-rel"
            data-test="qp-rel"
            :title="relationTagsOf(c.relations).join(' · ')"
          >{{ relationTagsOf(c.relations).join('/') }}</div>
        </div>
      </div>

      <ul class="qp-notes">
        <li v-for="(n, i) in chart.notes" :key="i">{{ n }}</li>
      </ul>
    </template>
    <p v-else class="qp-off" data-test="qp-off">开启后在本地排盘（干支 / 节气推算），不联网、不上传。</p>
  </section>
</template>

<style scoped>
.qimen-panel {
  padding: var(--hf-s-lg);
  border: 1px solid var(--card-border, var(--border-color, rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.14)));
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  color: var(--text-primary);
}
.qp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.qp-title-wrap { display: flex; flex-direction: column; gap: 2px; }
.qp-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--sr-accent-text, var(--text-primary)); }
.qp-sub { font-size: 11px; color: var(--text-secondary); }
.qp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
.qp-toggle input { accent-color: var(--sr-accent, var(--accent)); }
.qp-off { margin: 10px 0 0; font-size: 12px; color: var(--text-secondary); }
.qp-meta {
  display: flex; flex-wrap: wrap; gap: 6px 12px; margin: 12px 0;
  font-size: 11px; color: var(--text-secondary);
}
.qp-mode { color: var(--sr-accent-text, var(--accent-text)); font-weight: 600; }
.qp-grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
}
.qp-cell {
  display: flex; flex-direction: column; gap: 3px; min-height: 88px;
  padding: 7px 8px; border-radius: var(--hf-r-md, 10px);
  border: 1px solid var(--card-border, var(--border-color));
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.04);
  overflow: hidden;
}
.qp-cell-mid { background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.09); }
.qp-cell-zhifu { border-color: var(--sr-accent, var(--accent)); background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.11); }
.qp-cell-zhishi { border-style: dashed; border-color: var(--sr-accent, var(--accent)); }
.qp-gate.is-key { font-weight: 700; color: var(--sr-accent-text, var(--accent-text)); }
.qp-cell-top { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; }
.qp-palace { font-size: 12px; font-weight: 600; color: var(--text-primary); }
.qp-palace small { margin-left: 3px; font-size: var(--hf-f-micro); font-weight: 400; color: var(--text-secondary); }
.qp-god { font-size: var(--hf-f-micro); color: var(--sr-accent-text, var(--accent-text)); white-space: nowrap; }
.qp-stems { display: flex; align-items: baseline; gap: 8px; }
.qp-heaven { font-size: 22px; font-weight: 700; line-height: 1.1; color: var(--sr-accent-text, var(--accent-text)); }
.qp-earth { font-size: 13px; color: var(--text-secondary); }
.qp-star { font-size: 11px; color: var(--text-primary); }
.qp-gate { font-size: 11px; color: var(--text-secondary); }
.qp-rel {
  font-size: var(--hf-f-micro); line-height: 1.25; color: var(--sr-accent-text, var(--accent-text));
  border-top: 1px solid var(--card-border, var(--border-color)); padding-top: 2px;
}
.qp-notes { margin: 12px 0 0; padding-left: 16px; font-size: var(--hf-f-micro); line-height: 1.6; color: var(--text-secondary); }
@media (max-width: 560px) {
  .qp-cell { min-height: 78px; padding: 5px 6px; }
  .qp-heaven { font-size: 18px; }
  .qp-palace small { display: none; }
}
</style>
