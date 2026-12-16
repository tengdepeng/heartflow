<!--
  时辰宜忌面板（本地静态推算 · 零联网）

  十二时辰的值神按「时上十二神」推算：时支序号 = (日支 × 2 + 时支) mod 12，
  子起青龙轮转到十二神；时柱干支用五鼠遁。

  三条核心宪法：
   ① 本地私有 —— 纯本地推算，无任何网络请求
   ② 超级自定义 —— 可高亮当前时辰、可切换「只看黄道」
   ③ 心流第一 —— 就地展开，不弹窗、不推送

  ⚠️ 只呈现传统口径的吉凶分色，不作任何判断或建议（宪法第 3 条）。
-->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  shichenYiJi,
  shichenProgress,
  type ShichenYiJi,
  type ShichenProgress,
} from '../modules/almanac/shichen'

const props = defineProps<{
  /** 目标日期（本地零点） */
  date: Date
}>()

/** 只看黄道时辰 */
const luckyOnly = defineModel<boolean>('luckyOnly', { default: false })

const list = computed<ShichenYiJi[]>(() => shichenYiJi(props.date))

const shown = computed(() => (luckyOnly.value ? list.value.filter((s) => s.track === '黄道') : list.value))

/**
 * 当前时刻（响应式）。挂载时取一次，之后每 30s 由定时器推进，
 * 使「当前时辰高亮 / 今日进度」跨时辰边界（2 小时一格）时实时更新。
 * 30s 粒度足够细；组件卸载即清理，不泄漏（onUnmounted clearInterval）。
 */
const now = ref<Date>(new Date())
let ticker: number | undefined
onMounted(() => {
  ticker = window.setInterval(() => {
    now.value = new Date()
  }, 30_000)
})
onUnmounted(() => {
  if (ticker !== undefined) window.clearInterval(ticker)
  ticker = undefined
})

const progress = computed<ShichenProgress>(() => shichenProgress(now.value))

/** 当前时辰地支（用于高亮） */
const nowBranch = computed(() => progress.value.current?.branch ?? '')

/**
 * 是否正查看「今天」。非今天时**不高亮当前时辰、不显示进度条**——
 * 否则会给用户「这天也有个'当前时辰'」的误导（highlight 的是今天的时辰，
 * 却贴在看别的日子的列表上）。
 */
const isToday = computed(() => sameLocalDay(props.date, now.value))

const luckyCount = computed(() => list.value.filter((s) => s.track === '黄道').length)

/** 同一天（本地年月日比较） */
function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}
</script>

<template>
  <section class="sx" data-test="shichen-panel">
    <header class="hf-panel-head sx-head">
      <h5 class="hf-panel-title sx-title">时辰宜忌</h5>
      <p class="hf-panel-sub sx-sub">
        十二时辰值神 · 黄道 {{ luckyCount }} / 黑道 {{ list.length - luckyCount }} ·
        时柱用五鼠遁推得
      </p>
      <label class="sx-toggle">
        <input v-model="luckyOnly" type="checkbox" data-test="sx-lucky-only" />
        <span>只看黄道</span>
      </label>
    </header>

    <!-- 当前时辰 + 今日进度：仅当正查看「今天」时显示（非今天不显示，避免误导） -->
    <div v-if="isToday" class="sx-now" data-test="sx-now">
      <div
        class="sx-now-bar"
        role="progressbar"
        :aria-valuenow="progress.minutesSinceMidnight"
        aria-valuemin="0"
        aria-valuemax="1440"
        aria-label="今日进度"
      >
        <div class="sx-now-fill" :style="{ width: (progress.dayFraction * 100).toFixed(2) + '%' }"></div>
        <span class="sx-now-dot" :style="{ left: (progress.dayFraction * 100).toFixed(2) + '%' }"></span>
      </div>
      <p class="sx-now-text">
        现在 <b class="sx-now-clock">{{ progress.clock }}</b> ·
        {{ progress.current?.label }}时（{{ progress.current?.branch }}）·
        本时辰已过 {{ progress.intoMinutes }} 分 / 剩 {{ progress.remainMinutes }} 分
      </p>
    </div>

    <ol class="sx-list" data-test="sx-list">
      <li
        v-for="s in shown"
        :key="s.branch"
        class="sx-item"
        :class="[
          s.track === '黄道' ? 'is-lucky' : 'is-unlucky',
          { 'is-now': isToday && s.branch === nowBranch },
        ]"
        :data-test="`sx-item-${s.branch}`"
      >
        <span class="sx-branch">{{ s.branch }}</span>
        <span class="sx-range">{{ s.range }}</span>
        <span class="sx-label">{{ s.label }}</span>
        <span class="sx-gz">{{ s.ganZhi }}</span>
        <span class="sx-god">{{ s.god }}</span>
        <span class="sx-track" :class="s.track === '黄道' ? 'is-lucky' : 'is-unlucky'">
          {{ s.track }}
        </span>
      </li>
    </ol>

    <p v-if="!shown.length" class="sx-empty" data-test="sx-empty">
      当日无黄道时辰（传统口径下十二时辰皆属黑道）
    </p>

    <p class="sx-note">
      以上为传统「时上十二神」口径的呈现，各家排布有出入，仅供参考，不构成判断或建议。
    </p>
  </section>
</template>

<style scoped>
.sx {
  --sx-ink: var(--text-primary, #e8e0d8);
  --sx-dim: var(--text-medium, rgba(232, 224, 216, 0.6));
  --sx-gold: var(--sr-gold, var(--accent, #d4a574));
  --sx-line: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.12);
  --sx-line2: rgba(var(--sr-gold-rgb), 0.18);

  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--sx-line);
}

.sx-head { position: relative; margin-bottom: var(--hf-s-sm); }
.sx-title {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--sx-ink);
  letter-spacing: 0.06em;
}
.sx-sub {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--sx-dim);
}
.sx-toggle {
  position: absolute;
  top: 0;
  right: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--sx-dim);
  cursor: pointer;
  user-select: none;
}
.sx-toggle input { accent-color: var(--sx-gold); }

/* 当前时辰 + 今日进度条 */
.sx-now { margin: 0 0 var(--hf-s-sm); }
.sx-now-bar {
  position: relative;
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-white-rgb), 0.06);
}
.sx-now-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgba(var(--sr-gold-rgb), 0.3), var(--sx-gold));
}
.sx-now-dot {
  position: absolute;
  top: 50%;
  width: 10px;
  height: 10px;
  margin-left: -5px;
  border-radius: 50%;
  background: var(--sx-gold);
  box-shadow: 0 0 6px rgba(var(--sr-gold-rgb), 0.55);
  transform: translateY(-50%);
}
.sx-now-text {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--sx-dim);
}
.sx-now-clock { color: var(--sx-gold); font-variant-numeric: tabular-nums; }

.sx-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: var(--hf-s-xs);
}

.sx-item {
  display: grid;
  grid-template-columns: auto auto auto 1fr;
  grid-template-areas:
    'branch range label gz'
    'god god god track';
  align-items: baseline;
  gap: var(--hf-s-xxs) var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--sx-line2);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  font-size: var(--hf-f-xs);
}
.sx-item.is-now {
  border-color: var(--sx-gold);
  box-shadow: 0 0 0 1px rgba(var(--sr-gold-rgb), 0.25) inset;
}

.sx-branch {
  grid-area: branch;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--sx-gold);
  white-space: nowrap;
}
.sx-range { grid-area: range; color: var(--sx-dim); font-variant-numeric: tabular-nums; }
.sx-label { grid-area: label; color: var(--sx-dim); }
.sx-gz {
  grid-area: gz;
  justify-self: end;
  color: var(--sx-ink);
  font-variant-numeric: tabular-nums;
}
.sx-god {
  grid-area: god;
  color: var(--sx-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

/* 卡片内所有单元格都不换行（值神名 2-3 字，换行会撑高卡片） */
.sx-item > * { white-space: nowrap; }
.sx-track {
  grid-area: track;
  justify-self: end;
  /* 徽章只有 2 个汉字：横向内边距不足会被压成竖排。
     令牌化的 --hf-s-xs(4px) 比原先 5px 窄，故此处保留语义值并显式 nowrap。 */
  white-space: nowrap;
  padding: 0 5px;
  border-radius: var(--hf-r-pill);
  font-size: 10px;
  line-height: 16px;
}
.sx-track.is-lucky { color: var(--text-primary); background: rgba(var(--sr-gold-rgb), 0.28); }
.sx-track.is-unlucky { color: var(--sx-unlucky-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.62)); background: rgba(var(--hf-white-rgb), 0.05); }

.sx-empty {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--sx-dim);
}

.sx-note {
  margin: var(--hf-s-sm) 0 0;
  font-size: 10px;
  line-height: 1.7;
  color: var(--sx-dim);
  opacity: 0.8;
}

/* 浅底：凶徽标文字 alpha 0.62 → 0.72。
   暖墨通道浅底值 59,51,43 压在白叠加底（实测合成 rgb(243,242,240)）上，
   alpha 0.62 实测仅 3.72:1（need 4.5）；提至 0.72 后实测达标。
   深底走 var() fallback（232,224,216 @0.62）⇒ 逐字节不变。 */
[data-bg='light'] .sx-track.is-unlucky { --sx-unlucky-fg: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.72); }
</style>