<script setup lang="ts">
/**
 * 六爻 / 八卦面板（超级自定义 · 双开关默认关闭 · 零行为变化）
 * 六爻为梅花时间起卦，八卦为先天/后天方位对照；均为本地纯函数，只呈现不评判。
 */
import { computed, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import { useNow } from '../utils/clock'
import { liuyaoOf } from '../modules/almanac/liuyao'
import { baguaCompare, type BaguaMode } from '../modules/almanac/bagua'

const LIUYAO_KEY = 'hf:almanac:liuyao-on'
const BAGUA_KEY = 'hf:almanac:bagua-on'
const tab = ref<'liuyao' | 'bagua'>('liuyao')
const liuyaoOn = ref(getKV<boolean>(LIUYAO_KEY, false))
const baguaOn = ref(getKV<boolean>(BAGUA_KEY, false))
const baguaMode = ref<BaguaMode>('先天')
watch(liuyaoOn, (v) => setKV(LIUYAO_KEY, v))
watch(baguaOn, (v) => setKV(BAGUA_KEY, v))

const now = useNow()
const chart = computed(() => liuyaoOf(now.value))
const baguas = computed(() => baguaCompare())
const hexTypeLabel = (t: { isSixClash: boolean; isSixCombine: boolean }): string =>
  t.isSixClash ? '六冲' : t.isSixCombine ? '六合' : '常'
</script>

<template>
  <section class="div-panel" data-test="divination-panel">
    <header class="dp-head">
      <h3 class="dp-title">术数参照</h3>
      <div class="dp-tabs" role="tablist" aria-label="术数类型">
        <button
          type="button" class="dp-tab" :class="{ 'is-on': tab === 'liuyao' }"
          role="tab" :aria-selected="tab === 'liuyao'" data-test="dp-tab-liuyao"
          @click="tab = 'liuyao'"
        >六爻</button>
        <button
          type="button" class="dp-tab" :class="{ 'is-on': tab === 'bagua' }"
          role="tab" :aria-selected="tab === 'bagua'" data-test="dp-tab-bagua"
          @click="tab = 'bagua'"
        >八卦</button>
      </div>
    </header>

    <template v-if="tab === 'liuyao'">
      <div class="dp-bar">
        <label class="dp-toggle">
          <input v-model="liuyaoOn" type="checkbox" data-test="dp-liuyao-toggle" />
          <span>启用六爻</span>
        </label>
        <span class="dp-note">时间起卦 · 只呈现不判吉凶</span>
      </div>
      <template v-if="liuyaoOn">
        <div class="dp-meta" data-test="dp-liuyao-meta">
          <span>本卦 <b>{{ chart.benGua }}</b></span>
          <span>变卦 <b>{{ chart.bianGua }}</b></span>
          <span>动爻 <b>第 {{ chart.movingAt }} 爻</b></span>
          <span data-test="dp-palace">卦宫 <b>{{ chart.palace }} · {{ chart.palaceType }}</b></span>
          <span data-test="dp-xunkong">旬空 <b>{{ chart.xunkong.xun }} {{ chart.xunkong.branches.join('') }}</b></span>
        </div>
        <div class="dp-hex-type" data-test="dp-hex-type">
          <span>卦型 <b>{{ hexTypeLabel(chart.hexagramType) }}</b></span>
          <span v-if="chart.hexagramType.changed">之卦 <b>{{ hexTypeLabel(chart.hexagramType.changed) }}</b></span>
          <span>爻冲 {{ chart.pairRelations.filter((r) => r.kind === 'clash').length }} · 爻合 {{ chart.pairRelations.filter((r) => r.kind === 'combine').length }}</span>
        </div>
        <div class="dp-yaos" data-test="dp-yaos">
          <div
            v-for="y in [...chart.yao].reverse()"
            :key="y.n"
            class="dp-yao"
            :class="{ 'is-moving': y.moving, 'is-world': y.world, 'is-xunkong': y.xunkong }"
            :data-test="'dp-yao-' + y.n"
            :title="y.xunkong ? '旬空' : undefined"
          >
            <span class="dp-yao-n">{{ y.n }}</span>
            <span class="dp-yao-line">{{ y.yang ? '━━━' : '━ ━' }}</span>
            <span class="dp-yao-tag">{{ y.moving ? '动' : '' }}{{ y.world ? '世' : y.response ? '应' : '' }}{{ y.xunkong ? '空' : '' }}</span>
            <span class="dp-yao-na">{{ y.naJia }}</span>
            <span class="dp-yao-qin">{{ y.sixQin }}</span>
            <span class="dp-yao-god">{{ y.sixGod }}</span>
          </div>
        </div>
        <div class="dp-fushen" data-test="dp-fushen">
          <span class="dp-fushen-label">伏神</span>
          <template v-if="chart.hiddenSpirits.length">
            <span
              v-for="h in chart.hiddenSpirits" :key="h.sixQin"
              class="dp-fushen-item" data-test="dp-fushen-item"
              :title="`伏${h.position}爻·飞神${h.flyingGod}·${h.naJia}`"
            >{{ h.sixQin }}<small>伏{{ h.position }}</small></span>
          </template>
          <span v-else class="dp-fushen-none">六亲俱全·无伏神</span>
        </div>
        <ul class="dp-notes"><li v-for="(n, i) in chart.notes" :key="i">{{ n }}</li></ul>
      </template>
      <p v-else class="dp-off" data-test="dp-liuyao-off">开启后按当前时刻本地起卦，不联网、不上传。</p>
    </template>

    <template v-else>
      <div class="dp-bar">
        <label class="dp-toggle">
          <input v-model="baguaOn" type="checkbox" data-test="dp-bagua-toggle" />
          <span>启用八卦</span>
        </label>
        <div class="dp-seg" role="group" aria-label="八卦方位体系">
          <button
            v-for="m in (['先天', '后天'] as BaguaMode[])" :key="m" type="button"
            class="dp-seg-btn" :class="{ 'is-on': baguaMode === m }"
            :aria-pressed="baguaMode === m" :data-test="'dp-bagua-' + m"
            @click="baguaMode = m"
          >{{ m }}</button>
        </div>
      </div>
      <template v-if="baguaOn">
        <div class="dp-bagua-grid" data-test="dp-bagua-grid">
          <div v-for="b in baguas" :key="b.name" class="dp-gua" :data-test="'dp-gua-' + b.name">
            <span class="dp-gua-sym">{{ b.symbol }}</span>
            <span class="dp-gua-name">{{ b.name }} · {{ b.image }}</span>
            <span class="dp-gua-dir">{{ baguaMode === '先天' ? b.xiantian : b.houtian }}</span>
            <small class="dp-gua-alt">另一套：{{ baguaMode === '先天' ? b.houtian : b.xiantian }}</small>
          </div>
        </div>
      </template>
      <p v-else class="dp-off" data-test="dp-bagua-off">开启后对照先天/后天八卦方位，不联网。</p>
    </template>
  </section>
</template>

<style scoped>
.div-panel {
  padding: var(--hf-s-lg);
  border: 1px solid var(--card-border, var(--border-color, rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.14)));
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  color: var(--text-primary);
}
.dp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.dp-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--sr-accent-text, var(--text-primary)); }
.dp-tabs, .dp-seg { display: inline-flex; gap: 4px; }
.dp-tab, .dp-seg-btn {
  padding: 3px 12px; font-size: 11px; cursor: pointer;
  border: 1px solid var(--border-color); border-radius: var(--hf-r-pill, 999px);
  background: transparent; color: var(--text-secondary);
}
.dp-tab.is-on, .dp-seg-btn.is-on {
  border-color: var(--sr-accent, var(--accent));
  color: var(--sr-accent-text, var(--accent-text));
}
.dp-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 10px 0; }
.dp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
.dp-toggle input { accent-color: var(--sr-accent, var(--accent)); }
.dp-note, .dp-off { font-size: 11px; color: var(--text-secondary); }
.dp-off { margin: 10px 0 0; }
.dp-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 10px; font-size: 11px; color: var(--text-secondary); }
.dp-meta b { color: var(--sr-accent-text, var(--accent-text)); }
.dp-hex-type { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0 0 10px; font-size: var(--hf-f-micro); color: var(--text-secondary); }
.dp-hex-type b { color: var(--sr-accent-text, var(--accent-text)); }
.dp-yaos { display: flex; flex-direction: column; gap: 3px; }
.dp-yao {
  display: grid; grid-template-columns: 18px 52px 30px 1fr 1fr 1fr;
  align-items: center; gap: 6px; padding: 4px 8px;
  border: 1px solid var(--card-border, var(--border-color));
  border-radius: var(--hf-r-md, 8px); font-size: 11px;
}
.dp-yao.is-moving { background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1); }
.dp-yao.is-xunkong { opacity: 0.6; }
.dp-yao-n { color: var(--text-secondary); }
.dp-yao-line { font-size: 13px; letter-spacing: 1px; color: var(--text-primary); }
.dp-yao-tag { font-size: var(--hf-f-micro); color: var(--sr-accent-text, var(--accent-text)); }
.dp-yao-na, .dp-yao-qin, .dp-yao-god { color: var(--text-secondary); }
.dp-bagua-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.dp-gua {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 8px 4px; border: 1px solid var(--card-border, var(--border-color));
  border-radius: var(--hf-r-md, 8px); text-align: center;
}
.dp-gua-sym { font-size: 22px; line-height: 1.1; color: var(--sr-accent-text, var(--accent-text)); }
.dp-gua-name { font-size: 11px; color: var(--text-primary); }
.dp-gua-dir { font-size: var(--hf-f-micro); color: var(--text-secondary); }
.dp-gua-alt { font-size: var(--hf-f-micro); color: var(--text-secondary); opacity: 0.8; }
.dp-fushen { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 10px; font-size: 11px; }
.dp-fushen-label { color: var(--sr-accent-text, var(--accent-text)); font-weight: 600; }
.dp-fushen-item { padding: 2px 6px; border: 1px solid var(--card-border, var(--border-color)); border-radius: var(--hf-r-pill, 999px); color: var(--text-primary); }
.dp-fushen-item small { margin-left: 3px; font-size: var(--hf-f-micro); color: var(--text-secondary); }
.dp-fushen-none { color: var(--text-secondary); }
.dp-notes { margin: 10px 0 0; padding-left: 16px; font-size: var(--hf-f-micro); line-height: 1.6; color: var(--text-secondary); }
@media (max-width: 560px) {
  .dp-yao { grid-template-columns: 16px 44px 24px 1fr 1fr; }
  .dp-yao-god { display: none; }
  .dp-bagua-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
