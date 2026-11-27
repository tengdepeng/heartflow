<script setup lang="ts">
/**
 * 文明根系 · 术数聚合面板（超级自定义 · 总开关默认关闭 · 零行为变化）
 *
 * 把大六壬 / 奇门 / 六爻 / 八卦四术收进一个二级 tab 入口；四套引擎均为本地纯函数，
 * 只呈现客观盘面结构，不判吉凶、不联网、不上传。旧的三处独立面板保留不动。
 */
import { computed, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import { useNow } from '../utils/clock'
import { liurenOf } from '../modules/almanac/liuren'
import { qimenOf, relationTagsOf } from '../modules/almanac/qimen'
import { liuyaoOf } from '../modules/almanac/liuyao'
import { baguaCompare } from '../modules/almanac/bagua'

const ON_KEY = 'hf:almanac:culture-divination-on'
const on = ref(getKV<boolean>(ON_KEY, false))
watch(on, (v) => setKV(ON_KEY, v))

type SuiteTab = 'liuren' | 'qimen' | 'liuyao' | 'bagua'
const SUITE_TABS: ReadonlyArray<readonly [SuiteTab, string]> = [
  ['liuren', '大六壬'], ['qimen', '奇门'], ['liuyao', '六爻'], ['bagua', '八卦'],
]
const tab = ref<SuiteTab>('liuren')

const now = useNow()
const liuren = computed(() => liurenOf(now.value))
const qimen = computed(() => qimenOf(now.value))
const liuyao = computed(() => liuyaoOf(now.value))
const baguas = computed(() => baguaCompare())
</script>

<template>
  <section class="dsuite" data-test="divination-suite">
    <header class="dsuite-head">
      <div class="dsuite-title-wrap">
        <h4 class="dsuite-title">术数参照</h4>
        <span class="dsuite-sub">四盘并列 · 只呈现盘面结构，不判吉凶</span>
      </div>
      <label class="dsuite-toggle">
        <input v-model="on" type="checkbox" data-test="dsuite-toggle" />
        <span>启用</span>
      </label>
    </header>

    <template v-if="on">
      <nav class="dsuite-tabs" role="tablist" aria-label="术数类型" data-test="dsuite-tabs">
        <button
          v-for="t in SUITE_TABS" :key="t[0]" type="button" class="dsuite-tab"
          :class="{ 'is-on': tab === t[0] }" role="tab" :aria-selected="tab === t[0]"
          :data-test="'dsuite-tab-' + t[0]" @click="tab = t[0]"
        >{{ t[1] }}</button>
      </nav>

      <div class="dsuite-body" data-test="dsuite-body">
        <!-- 大六壬：天地盘 / 四课 / 三传 / 旬空；partial 课体如实标注细则简化 -->
        <div v-if="tab === 'liuren'" class="ds-sec" data-test="dsuite-liuren">
          <div class="ds-meta" data-test="ds-liuren-meta">
            <span>月将 {{ liuren.monthGod }}</span>
            <span>占时 {{ liuren.hourBranch }}</span>
            <span>{{ liuren.dayNight }}</span>
            <span>日 {{ liuren.dayGanzhi }}</span>
            <span>贵人 {{ liuren.nobleAt }}</span>
            <span>旬空 {{ liuren.emptyBranches.join('') || '—' }}</span>
          </div>
          <div class="ds-liuren-grid" data-test="ds-liuren-palaces">
            <div
              v-for="p in liuren.palaces" :key="p.earth" class="ds-palace"
              data-test="ds-liuren-palace"
            >
              <span class="ds-palace-heaven">{{ p.heaven }}</span>
              <span class="ds-palace-earth">{{ p.earth }}</span>
              <span class="ds-palace-general">{{ p.general }}</span>
            </div>
          </div>
          <div class="ds-courses" data-test="ds-liuren-courses">
            <span v-for="c in liuren.courses" :key="c.n" class="ds-course" data-test="ds-liuren-course">
              <b>{{ c.n }}课</b> {{ c.lower }}上{{ c.god }}
            </span>
          </div>
          <div class="ds-passes" data-test="ds-liuren-passes">
            <b>三传</b> {{ liuren.threePasses.join(' → ') }}
            <em class="ds-method">{{ liuren.passMethod }}</em>
            <em v-if="liuren.passStatus === 'partial'" class="ds-partial" title="该课体取传细则简化，三传仅供参考">·细则简化</em>
          </div>
        </div>

        <!-- 奇门：九宫 + 关系量角标（共享 relationTagsOf 口径） -->
        <div v-else-if="tab === 'qimen'" class="ds-sec" data-test="dsuite-qimen">
          <div class="ds-meta">
            <span>{{ qimen.term }}</span>
            <span>{{ qimen.mode }}{{ qimen.ju }}局·{{ qimen.yuan }}</span>
            <span>值符 {{ qimen.zhiFu }} · 值使 {{ qimen.zhiShi }}</span>
            <span>旬空 {{ qimen.xunkong.branches.join('') }}</span>
          </div>
          <div class="ds-grid">
            <div
              v-for="c in qimen.cells" :key="c.n" class="ds-cell"
              :class="{ mid: c.n === 5 }" :style="{ gridRow: c.row, gridColumn: c.col }"
              :data-test="'ds-qcell-' + c.n"
            >
              <span class="ds-cell-top">{{ c.name }} <small>{{ c.god || '中' }}</small></span>
              <span class="ds-cell-stem">{{ c.heavenStem }}<small>{{ c.earthStem }}</small></span>
              <span class="ds-cell-sub">{{ c.star }}{{ c.gate ? ' · ' + c.gate : '' }}</span>
              <span v-if="relationTagsOf(c.relations).length" class="ds-cell-rel">{{ relationTagsOf(c.relations).join('/') }}</span>
            </div>
          </div>
        </div>

        <!-- 六爻：京房卦宫 + 六爻 + 伏神 -->
        <div v-else-if="tab === 'liuyao'" class="ds-sec" data-test="dsuite-liuyao">
          <div class="ds-meta" data-test="ds-liuyao-meta">
            <span>本卦 {{ liuyao.benGua }}</span>
            <span>变卦 {{ liuyao.bianGua }}</span>
            <span>卦宫 {{ liuyao.palace }}·{{ liuyao.palaceType }}</span>
            <span>动爻 {{ liuyao.movingAt }}</span>
          </div>
          <div class="ds-yaos">
            <div
              v-for="y in [...liuyao.yao].reverse()" :key="y.n" class="ds-yao"
              :class="{ moving: y.moving }" data-test="ds-yao"
            >
              <span>{{ y.n }}</span><span>{{ y.yang ? '━━━' : '━ ━' }}</span>
              <span>{{ y.moving ? '动' : '' }}{{ y.world ? '世' : y.response ? '应' : '' }}</span>
              <span>{{ y.naJia }}</span><span>{{ y.sixQin }}</span><span>{{ y.sixGod }}</span>
            </div>
          </div>
          <div class="ds-fushen" data-test="ds-fushen">
            <b>伏神</b>
            <template v-if="liuyao.hiddenSpirits.length">
              <span v-for="h in liuyao.hiddenSpirits" :key="h.sixQin" :title="`伏${h.position}爻·飞神${h.flyingGod}`">
                {{ h.sixQin }}·伏{{ h.position }}
              </span>
            </template>
            <span v-else>六亲俱全</span>
          </div>
        </div>

        <!-- 八卦：先天/后天方位对照 -->
        <div v-else class="ds-sec" data-test="dsuite-bagua">
          <div class="ds-bagua-grid">
            <div v-for="b in baguas" :key="b.name" class="ds-gua" data-test="ds-gua">
              <span class="ds-gua-sym">{{ b.symbol }}</span>
              <span>{{ b.name }} · {{ b.image }}</span>
              <small>先天 {{ b.xiantian }} / 后天 {{ b.houtian }}</small>
            </div>
          </div>
        </div>
      </div>
    </template>
    <p v-else class="dsuite-off" data-test="dsuite-off">开启后在本地排列四盘（干支 / 节气 / 农历推算），不联网、不上传。</p>
  </section>
</template>

<style scoped>
.dsuite {
  --sr-accent-text: var(--accent-text, var(--text-primary));
  padding: var(--hf-s-md);
  border: 1px solid var(--cv-line, var(--border-color));
  border-radius: var(--hf-r-md, 8px);
}
.dsuite-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.dsuite-title-wrap { display: flex; flex-direction: column; gap: 2px; }
.dsuite-title { margin: 0; font-size: var(--hf-f-sm, 15px); font-weight: 600; color: var(--sr-accent-text); }
.dsuite-sub, .dsuite-off { font-size: var(--hf-f-xs, 11px); color: var(--text-secondary); }
.dsuite-off { margin: 8px 0 0; }
.dsuite-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: var(--hf-f-xs, 12px); cursor: pointer; }
.dsuite-toggle input { accent-color: var(--accent); }
.dsuite-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 10px 0; }
.dsuite-tab {
  padding: 3px 10px; font-size: var(--hf-f-xs, 11px); cursor: pointer;
  border: 1px solid var(--border-color); border-radius: var(--hf-r-pill, 999px);
  background: transparent; color: var(--text-secondary);
}
.dsuite-tab.is-on { border-color: var(--accent); color: var(--sr-accent-text); }
.dsuite-body { min-width: 0; }
.ds-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--hf-f-xs, 11px); color: var(--text-secondary); }
.ds-liuren-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; margin: 10px 0; }
.ds-palace {
  display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 5px 2px;
  border: 1px solid var(--cv-line, var(--border-color)); border-radius: var(--hf-r-sm, 6px);
}
.ds-palace-heaven { font-size: var(--hf-f-sm, 15px); font-weight: 700; color: var(--sr-accent-text); }
.ds-palace-earth { font-size: var(--hf-f-xs, 11px); color: var(--text-primary); }
.ds-palace-general { font-size: var(--hf-f-xs, 10px); color: var(--text-secondary); }
.ds-courses, .ds-passes { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: var(--hf-f-xs, 11px); color: var(--text-secondary); }
.ds-passes { margin-top: 6px; align-items: baseline; }
.ds-method { font-style: normal; }
.ds-partial { font-style: normal; color: var(--sr-accent-text); }
.ds-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin-top: 10px; }
.ds-cell {
  display: flex; flex-direction: column; gap: 1px; min-height: 62px; padding: 5px 6px;
  border: 1px solid var(--cv-line, var(--border-color)); border-radius: var(--hf-r-sm, 6px);
  background: rgba(var(--accent-rgb), 0.05); overflow: hidden;
}
.ds-cell.mid { background: rgba(var(--accent-rgb), 0.1); }
.ds-cell-top { font-size: var(--hf-f-xs, 11px); color: var(--text-primary); }
.ds-cell-top small { color: var(--sr-accent-text); }
.ds-cell-stem { font-size: var(--hf-f-sm, 15px); font-weight: 700; color: var(--sr-accent-text); }
.ds-cell-stem small { margin-left: 4px; font-size: var(--hf-f-xs, 11px); font-weight: 400; color: var(--text-secondary); }
.ds-cell-sub, .ds-cell-rel { font-size: var(--hf-f-xs, 10px); color: var(--text-secondary); }
.ds-cell-rel { color: var(--sr-accent-text); }
.ds-yaos { display: flex; flex-direction: column; gap: 2px; margin: 10px 0; }
.ds-yao {
  display: grid; grid-template-columns: 16px 44px 24px 1fr 1fr 1fr; gap: 4px; align-items: center;
  padding: 3px 6px; font-size: var(--hf-f-xs, 11px); color: var(--text-secondary);
  border: 1px solid var(--cv-line, var(--border-color)); border-radius: var(--hf-r-sm, 6px);
}
.ds-yao.moving { background: rgba(var(--accent-rgb), 0.1); }
.ds-fushen { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: var(--hf-f-xs, 11px); color: var(--text-secondary); }
.ds-fushen b { color: var(--sr-accent-text); }
.ds-bagua-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; margin-top: 10px; }
.ds-gua {
  display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 6px 2px;
  border: 1px solid var(--cv-line, var(--border-color)); border-radius: var(--hf-r-sm, 6px);
  font-size: var(--hf-f-xs, 11px); text-align: center; color: var(--text-secondary);
}
.ds-gua-sym { font-size: 20px; color: var(--sr-accent-text); }
.ds-gua small { font-size: var(--hf-f-xs, 9px); }
@media (max-width: 560px) {
  .ds-liuren-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .ds-bagua-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ds-yao { grid-template-columns: 14px 36px 20px 1fr 1fr; }
  .ds-yao span:last-child { display: none; }
}
</style>
