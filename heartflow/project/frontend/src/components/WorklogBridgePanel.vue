<template>
  <section class="wbp" data-test="worklog-bridge-panel" aria-label="更漏·桥接总览">
    <header class="hf-panel-head wbp-head">
      <div class="wbp-head-text">
        <h3 class="hf-panel-title wbp-title">🧭 更漏·桥接总览</h3>
        <p class="hf-panel-sub wbp-sub">工作日志 · 统计 · 节律 — 一处放眼时间织机的运转</p>
      </div>
      <div class="hf-panel-status wbp-badge" data-test="wbp-badge">
        <span class="wbp-badge-dot" :class="statusKey" data-test="wbp-status"></span>
        <span class="wbp-badge-label">{{ statusLabel }}</span>
      </div>
    </header>

    <!-- 概览 -->
    <div class="wbp-block" data-test="wbp-summary">
      <span class="wbp-block-label">概览</span>
      <div class="wbp-grid">
        <div class="wbp-cell" data-test="wbp-cell">
          <b class="wbp-cell-value">{{ summary.totalEntries }}</b>
          <span class="wbp-cell-label">总条目</span>
        </div>
        <div class="wbp-cell" data-test="wbp-cell">
          <b class="wbp-cell-value" :class="summary.todayEntries > 0 ? 'is-hot' : ''">{{ summary.todayEntries }}</b>
          <span class="wbp-cell-label">今日条目</span>
        </div>
        <div class="wbp-cell" data-test="wbp-cell">
          <b class="wbp-cell-value">{{ summary.weekEntries }}</b>
          <span class="wbp-cell-label">本周条目</span>
        </div>
        <div class="wbp-cell" data-test="wbp-cell">
          <b class="wbp-cell-value">{{ summary.streakDays }}<i>天</i></b>
          <span class="wbp-cell-label">连续天数</span>
        </div>
        <div class="wbp-cell" data-test="wbp-cell">
          <b class="wbp-cell-value">{{ fmtDay(summary.mostProductiveDay) }}</b>
          <span class="wbp-cell-label">最有效率日</span>
        </div>
        <div class="wbp-cell" data-test="wbp-cell">
          <b class="wbp-cell-value">{{ fmtHour(summary.mostProductiveHour) }}</b>
          <span class="wbp-cell-label">最有效率时</span>
        </div>
      </div>
    </div>

    <!-- 最近记录 -->
    <div v-if="recent.length > 0" class="wbp-block" data-test="wbp-recent">
      <span class="wbp-block-label">最近记录</span>
      <ul class="wbp-recent-list">
        <li v-for="e in recent" :key="e.id" class="wbp-recent-item" data-test="wbp-recent-item">
          <span class="wbp-recent-title">{{ e.title }}</span>
          <span class="wbp-recent-meta">{{ typeLabel(e.type) }} · {{ fmtTime(e.createdAt) }}</span>
        </li>
      </ul>
    </div>

    <p v-if="isIdle" class="wbp-empty" data-test="wbp-empty">
      更漏还没记下第一篇日志。当工作与价值被写入，统计与节律将在这里显影。
    </p>
  </section>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useWorklogModuleBridge } from '../modules/worklog/worklog-module-bridge'

const bridge = useWorklogModuleBridge()
const summary = computed(() => bridge.summary.value)

const recent = computed(() => bridge.filteredEntries.value.slice(0, 5))

const isIdle = computed(() => summary.value.totalEntries === 0)

const statusKey = computed(() => {
  if (summary.value.todayEntries > 0) return 'today'
  if (summary.value.totalEntries > 0) return 'echo'
  return 'idle'
})
const statusLabel = computed(() => {
  if (summary.value.todayEntries > 0) return `今日 ${summary.value.todayEntries} 条`
  if (summary.value.totalEntries > 0) return `共 ${summary.value.totalEntries} 条`
  return '待记录'
})

function fmtDay(day: string): string {
  return day && day.length > 0 ? day : '—'
}
function fmtHour(hour: number): string {
  if (summary.value.totalEntries === 0) return '—'
  return `${hour}时`
}
function fmtTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function typeLabel(t: string): string {
  const map: Record<string, string> = { work: '工作', journal: '日志', idea: '灵感', milestone: '里程碑' }
  return map[t] || t
}
</script>
<style scoped>
.wbp {
  width: 264px;
  background: linear-gradient(165deg, rgba(26, 24, 30, 0.9), rgba(14, 13, 18, 0.94));
  border: 1px solid rgba(180, 170, 200, 0.14);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  color: rgba(215, 205, 235, 0.86);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.3);
}
.wbp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.wbp-title {
  margin: 0;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.02em;
}
.wbp-sub {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  opacity: 0.8; /* W2 第九批-A：原 0.55 在近黑卡上被稀释至约 3.6:1 → 抬至 0.8（值守恒例外，深/浅双主题同受益） */
}
.wbp-badge {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(180, 170, 200, 0.1);
}
.wbp-badge-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.wbp-badge-dot.idle { background: #95a5a6; }
.wbp-badge-dot.echo { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.wbp-badge-dot.today { background: #d0b269; }
.wbp-badge-label { font-size: var(--hf-f-xs); opacity: 0.85; }
.wbp-block { margin-top: var(--hf-s-md); }
.wbp-block:first-of-type { margin-top: 0; }
.wbp-block-label {
  display: inline-block;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: 0.8; /* W2 第九批-A：原 0.55 → 0.8（同上，值守恒例外） */
  margin-bottom: var(--hf-s-sm);
}
.wbp-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-xs);
}
.wbp-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(180, 170, 200, 0.05);
  border: 1px solid rgba(180, 170, 200, 0.08);
}
.wbp-cell-value {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}
.wbp-cell-value i { font-size: var(--hf-f-micro); font-style: normal; opacity: 0.8; margin-left: var(--hf-s-xxs); } /* W2 第九批-A：原 0.6 → 0.8（同上，值守恒例外；深底 4.02 → ~6.1:1） */
.wbp-cell-value.is-hot { color: #d0b269; }
.wbp-cell-label {
  font-size: var(--hf-f-micro);
  opacity: 0.8; /* W2 第九批-A：原 0.6 → 0.8（同上，值守恒例外） */
}
.wbp-recent-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wbp-recent-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(14, 13, 18, 0.3);
  border: 0.5px solid transparent;
}
.wbp-recent-title {
  font-size: var(--hf-f-xs);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wbp-recent-meta { font-size: var(--hf-f-micro); opacity: 0.8; flex-shrink: 0; } /* W2 第九批-A：原 0.55 → 0.8（同上，值守恒例外；当前 n=0 不渲染，属推算+同模式预防性收编） */
.wbp-empty { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); opacity: 0.8; line-height: 1.6; } /* W2 第九批-A：原 0.55 → 0.8（同上，值守恒例外） */

/* W2 第九批-A：浅底主题下的对比度收编。
   本段仅在浅底生效（data-bg 挂在 documentElement 上，故必须用后代选择器；
   裸 [data-bg="light"] 会被 Vue scoped 编译成 [data-bg="light"][data-v-x] 而永不匹配）。

   ⚠️【硬约束 · 禁止再引入深字覆写】
   .wbp 卡片的「暗」来自 background-image 渐变
   （linear-gradient(165deg, rgba(26,24,30,.9), rgba(14,13,18,.94))），
   其 backgroundColor 恒为 rgba(0,0,0,0)，且该渐变在深/浅两个主题下完全一致
   ⇒ 卡片在深底与浅底都是近黑 ⇒ 卡片内文字在两个主题下都必须保持「亮字」，禁止翻成深墨。
   另注：v5 探针只读 backgroundColor、读不到渐变，会误落到页面底，
        因此历史上任何在 .wbp 内部算出的对比度比值一律作废、不得据此改色。

   2026-10-30 修正：删除 5 条把文字翻成深墨的错误覆写
   （.wbp-sub / .wbp-badge-label / .wbp-block-label / .wbp-cell-label / .wbp-empty）——
   它们继承的亮字本是正确的，对比度不足的真正原因是基础 opacity 稀释，
   故改为抬高基础 opacity（双主题同时改善，适用「值守恒」例外）。 */
[data-bg="light"] .wbp { color: rgba(var(--hf-white-rgb), 0.95); } /* 恒白通道：卡片为硬编码深色，浅底同样须白字 */
</style>