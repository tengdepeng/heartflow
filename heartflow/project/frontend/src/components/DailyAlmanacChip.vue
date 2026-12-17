<script setup lang="ts">
// ============================================================
// 每日七曜 / 二十八宿 · 联动卡片
//
// 跨房间复用的薄组件：任何房间想展示「某日七曜+值宿」都可直接挂
//   <DailyAlmanacChip />            // 今日
//   <DailyAlmanacChip :date="memorialDate" />   // 指定日（如根脉之庭纪念日对照）
// 数据经 useLuminary() 取，不重复计算历法；双体系对照默认收起（show-dual）。
//
// 宪法：只呈现不评判；不写吉凶。各房间是否挂载、是否展开双体系由房间自己决定。
// ============================================================
import { computed, ref } from 'vue'
import { useLuminary } from '../modules/almanac/use-luminary'
import { useAlmanacDayCardEnabled } from '../modules/almanac/use-almanac-prefs'

const props = withDefaults(
  defineProps<{
    /** 指定日期（默认今日） */
    date?: Date
    /** 是否默认展开值宿双体系对照 */
    showDual?: boolean
    /** 紧凑模式（更小字号，适合走廊/侧栏） */
    compact?: boolean
    /** 外边距（默认上下留白 + 水平居中；各房可传自己的间距语义） */
    margin?: string
  }>(),
  { date: undefined, showDual: false, compact: false, margin: 'var(--hf-s-2xl) auto' },
)

const dateRef = computed(() => props.date)
const info = useLuminary(dateRef)
const expanded = ref(props.showDual)

/** 超级自定义：今日历面总开关（组件级门控 —— 一处开关管住全部跨房接入点） */
const dayCardEnabled = useAlmanacDayCardEnabled()
</script>

<template>
  <section
    v-if="dayCardEnabled"
    class="daily-luminary"
    :class="{ 'is-compact': compact }"
    :style="{ margin }"
    data-enter
    data-test="daily-luminary"
    :aria-label="`${info.luminary}曜 · 值宿${info.mansion}`"
  >
    <div class="dl-main">
      <span class="dl-luminary" :title="`${info.luminary}曜日 · ${info.en}`">{{ info.luminary }}曜</span>
      <span class="dl-planet">{{ info.planet }}</span>
    </div>
    <div class="dl-mansion">
      <span class="dl-mansion-label">值宿</span>
      <span class="dl-mansion-val" :title="info.mansion">{{ info.mansion }}</span>
    </div>

    <button
      v-if="!expanded"
      type="button"
      class="dl-toggle"
      data-test="dl-toggle"
      @click="expanded = true"
    >
      两派对照
    </button>

    <div v-if="expanded" class="dl-dual" data-test="dl-dual">
      <div class="dl-dual-row">
        <span class="dl-dual-tag">连缀轮值</span>
        <span class="dl-dual-val">{{ info.mansionDual.formula }}</span>
      </div>
      <div class="dl-dual-row">
        <span class="dl-dual-tag">三合口诀</span>
        <span class="dl-dual-val">{{ info.mansionDual.koujue || '—' }}</span>
      </div>
      <p class="dl-dual-note">
        两派排布规则不同，多数日期结论不一致；仅作呈现，不作取舍判断。
      </p>
    </div>
  </section>
</template>

<style scoped>
.daily-luminary {
  --dl-ink: var(--text-primary, #e8e0d8);
  --dl-dim: var(--text-medium, rgba(232, 224, 216, 0.6));
  --dl-gold: var(--sr-gold, var(--accent, #d4a574));
  --dl-line: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.12);
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  width: fit-content;
  margin: var(--hf-s-2xl) auto;
  flex-direction: column;
  gap: 6px;
  padding: var(--hf-s-sm) 12px;
  border-radius: var(--hf-r-md);
  border: 1px solid var(--dl-line);
  background: rgba(var(--hf-white-rgb), 0.03);
  color: var(--dl-ink);
  max-width: 240px;
}
.dl-main {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.dl-luminary {
  font-size: var(--hf-f-lg, 16px);
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--dl-gold);
}
.dl-planet {
  font-size: var(--hf-f-xs, 11px);
  color: var(--dl-dim);
}
.dl-mansion {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.dl-mansion-label {
  font-size: var(--hf-f-micro);
  color: var(--dl-dim);
}
.dl-mansion-val {
  font-size: var(--hf-f-sm, 13px);
  color: var(--dl-ink);
}
.dl-toggle {
  align-self: flex-start;
  padding: 1px 8px;
  border-radius: var(--hf-r-hair);
  border: 1px solid var(--dl-line);
  background: transparent;
  color: var(--dl-dim);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  cursor: pointer;
}
.dl-toggle:hover { border-color: var(--dl-gold); color: var(--dl-gold); }
.dl-dual {
  margin-top: 2px;
  padding-top: 6px;
  border-top: 1px solid var(--dl-line);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dl-dual-row {
  display: flex;
  gap: 8px;
  align-items: baseline;
  font-size: var(--hf-f-xs, 11px);
}
.dl-dual-tag {
  font-size: var(--hf-f-micro);
  color: var(--dl-dim);
  border: 1px solid rgba(var(--hf-ink-warm-232-224-216-rgb), 0.16);
  border-radius: var(--hf-r-hair);
  padding: 0 4px;
  white-space: nowrap;
}
.dl-dual-val { color: var(--dl-ink); }
.dl-dual-note {
  margin: 2px 0 0;
  font-size: var(--hf-f-micro);
  line-height: 1.6;
  color: var(--dl-dim);
  opacity: 0.85;
}

/* 紧凑模式（走廊/侧栏）：缩小字号与内边距，保持单行可排 */
.daily-luminary.is-compact {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 4px 10px;
  max-width: none;
}
.daily-luminary.is-compact .dl-luminary { font-size: var(--hf-f-base, 14px); }
.daily-luminary.is-compact .dl-dual {
  flex-basis: 100%;
  border-top: none;
  padding-top: 0;
  margin-top: 0;
}
</style>
