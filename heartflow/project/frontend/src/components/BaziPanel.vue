<script setup lang="ts">
/**
 * 四柱排盘 · 视图层
 *
 * 宪法口径：只呈现不评判。展示年/月/日/时四柱干支、纳音与干支本气五行分布，
 * **不输出**身强身弱、喜用神、忌神等判断（各家分歧大且属评判范畴）。
 *
 * 数据来源：modules/almanac/bazi.ts（年柱立春换年 / 月柱五虎遁 / 日柱儒略日 /
 *          时柱五鼠遁，纳音复用 index.ts 同一张表）。
 */
import { computed } from 'vue'
import { baziOf, FIVE_ELEMENTS, type BaziChart, type FiveElement } from '../modules/almanac/bazi'

const props = withDefaults(
  defineProps<{
    /** 目标时刻（时柱由小时决定） */
    date: Date
  }>(),
  {},
)

const chart = computed<BaziChart>(() => baziOf(props.date))

/** 四柱（顺序：年 → 月 → 日 → 时） */
const pillars = computed(() => [
  { key: 'year', label: '年柱', p: chart.value.year },
  { key: 'month', label: '月柱', p: chart.value.month },
  { key: 'day', label: '日柱', p: chart.value.day },
  { key: 'hour', label: '时柱', p: chart.value.hour },
])

/** 五行分布（按固定顺序 木火土金水） */
const elements = computed(() =>
  FIVE_ELEMENTS.map((e: FiveElement) => ({ element: e, count: chart.value.elements[e] })),
)

/** 日柱在八字中称「日元 / 日主」，此处仅标注称呼，不作强弱评判 */
const dayMaster = computed(() => `${chart.value.day.stem}${chart.value.day.stemElement}`)
</script>

<template>
  <div class="bz" data-test="bazi-panel">
    <div class="bz-head">
      <p class="bz-title">四柱排盘</p>
      <p class="bz-sub">{{ chart.hour.range ? `时柱取${chart.hour.branch}时（${chart.hour.range}）` : '' }}</p>
    </div>

    <div class="bz-pillars">
      <div
        v-for="item in pillars"
        :key="item.key"
        class="bz-pillar"
        :class="{ 'is-day': item.key === 'day' }"
      >
        <p class="bz-pillar-label">{{ item.label }}</p>
        <p class="bz-pillar-gz">{{ item.p.ganzhi }}</p>
        <p class="bz-pillar-el">{{ item.p.stemElement }} · {{ item.p.branchElement }}</p>
        <p class="bz-pillar-nayin">{{ item.p.nayin }}</p>
      </div>
    </div>

    <div class="bz-elements">
      <p class="bz-el-label">干支本气五行分布（8 字，不含藏干）</p>
      <div class="bz-el-tags">
        <span v-for="e in elements" :key="e.element" class="bz-el-tag" :data-el="e.element">
          {{ e.element }}　{{ e.count }}
        </span>
      </div>
    </div>

    <p class="bz-daymaster">日元（日主）：{{ dayMaster }}</p>

    <div class="bz-notes">
      <p v-for="(n, i) in chart.notes" :key="i" class="bz-note">{{ n }}</p>
    </div>
  </div>
</template>

<style scoped>
.bz {
  margin: 0 0 var(--hf-s-md);
  padding: var(--hf-s-sm) 10px;
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
}
.bz-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.bz-title {
  margin: 0;
  font-size: 11px;
  color: var(--ac-gold, var(--accent-text));
}
.bz-sub {
  margin: 0;
  font-size: var(--hf-f-micro);
  color: var(--ac-dim, rgba(var(--text-primary-rgb), 0.6));
}
.bz-pillars {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: calc(var(--hf-s-xs) + 2px);
}
.bz-pillar {
  padding: calc(var(--hf-s-xs) + 2px) var(--hf-s-xs);
  text-align: center;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--text-primary-rgb), 0.12);
  background: var(--hf-overlay-white-1);
}
.bz-pillar.is-day {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.08);
}
.bz-pillar-label {
  margin: 0 0 3px;
  font-size: var(--hf-f-micro);
  color: var(--ac-dim, rgba(var(--text-primary-rgb), 0.6));
}
.bz-pillar-gz {
  margin: 0;
  font-size: calc(var(--hf-f-lg) + 1px);
  line-height: 1.25;
  color: var(--ac-ink, var(--text-primary));
}
.bz-pillar-el {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-micro);
  color: var(--ac-dim, rgba(var(--text-primary-rgb), 0.6));
}
.bz-pillar-nayin {
  margin: 1px 0 0;
  font-size: var(--hf-f-micro);
  color: var(--w2-bz-pillar-nayin-fg, rgba(var(--text-primary-rgb), 0.6));
}
.bz-elements { margin-top: var(--hf-s-sm); }
.bz-el-label {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--ac-dim, rgba(var(--text-primary-rgb), 0.6));
}
.bz-el-tags {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--hf-s-xs) + 1px);
}
.bz-el-tag {
  font-size: 11px;
  line-height: 1.5;
  padding: 2px var(--hf-s-sm);
  border-radius: var(--hf-r-hair);
  border: 1px solid rgba(var(--text-primary-rgb), 0.14);
  color: var(--ac-ink, var(--text-primary));
  white-space: nowrap;
}
.bz-daymaster {
  margin: var(--hf-s-sm) 0 0;
  font-size: 11px;
  color: var(--ac-dim, rgba(var(--text-primary-rgb), 0.6));
}
.bz-notes {
  margin-top: var(--hf-s-sm);
  padding-top: calc(var(--hf-s-xs) + 2px);
  border-top: 1px solid rgba(var(--text-primary-rgb), 0.08);
}
.bz-note {
  margin: 0 0 3px;
  font-size: var(--hf-f-micro);
  line-height: 1.6;
  color: var(--w2-bz-note-fg, rgba(var(--text-primary-rgb), 0.6));
}

/* ---- 中式氛围（.ac-traditional 门控 · 超级自定义 · 默认开）----
   朱砂点睛（标题） · 描金辅（日柱）。仅改配色，不改布局，不引入重叠。 */
.ac-traditional .bz-title { color: var(--ac-trad-accent); }
.ac-traditional .bz-pillar.is-day {
  border-color: rgba(var(--ac-trad-gold-rgb), 0.5);
  background: rgba(var(--ac-trad-gold-rgb), 0.1);
}
.ac-traditional .bz-pillar.is-day .bz-pillar-gz { color: var(--ac-trad-gold); }

/* 包3 · 中式字体：仅干支大字（19px）套宋体栈；标签/纳音等 10px 小字保持原字体，
   避免小字号点阵糊与字宽变化带来的折行/重叠风险。字体为系统栈，不打包任何字体文件。 */
.ac-traditional.ac-gold .bz-pillar-gz { font-family: var(--ac-trad-font); letter-spacing: 0.04em; }

/* 包3 · 日柱干支描金呼吸（关键帧在 design-tokens.css 全局定义，此处仅引用） */
.ac-traditional.ac-gold .bz-pillar.is-day .bz-pillar-gz {
  animation: ac-gold-breathe var(--ac-trad-shine, 5s) var(--hf-ease-base) infinite;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .bz-pillar-nayin { --w2-bz-pillar-nayin-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .bz-note { --w2-bz-note-fg: rgba(31, 27, 22, 0.9); }
</style>
