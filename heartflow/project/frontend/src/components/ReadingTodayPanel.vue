<template>
  <section class="rtp" aria-label="阅读今日台">
    <div class="rtp-head">
      <div>
        <h3 class="rtp-title">阅读今日台</h3>
        <p class="rtp-sub">今天读什么、复习什么、又沉淀了什么，一眼看完</p>
      </div>
      <span class="rtp-date">{{ dateLabel }}</span>
    </div>

    <!-- 今日四数 -->
    <div class="rtp-stats">
      <div class="rtp-stat"><strong>{{ s.todayMinutes }}</strong><span>今日分钟</span></div>
      <div class="rtp-stat"><strong>{{ s.todayPages }}</strong><span>今日页数</span></div>
      <div class="rtp-stat"><strong>{{ s.streak }}</strong><span>连续天数</span></div>
      <div class="rtp-stat"><strong>{{ s.speed }}</strong><span>页 / 分</span></div>
    </div>

    <!-- 正在读 + 近 7 天 -->
    <div class="rtp-main">
      <div class="rtp-current" data-test="rtp-current">
        <span class="rtp-kicker">正在读</span>
        <template v-if="s.currentBook">
          <div class="rtp-current-title">{{ s.currentBook.title }}</div>
          <div class="rtp-bar"><i :style="{ width: s.currentPercent + '%' }"></i></div>
          <div class="rtp-current-foot">
            <span>{{ s.currentPosition }}/{{ s.currentBook.totalPages }} 页 · {{ s.currentPercent }}%</span>
            <button type="button" class="rtp-go" data-test="rtp-open-book" @click="openCurrent">接着读</button>
          </div>
        </template>
        <template v-else>
          <p class="rtp-current-empty">还没有在读的书，从书架挑一本开始。</p>
          <button type="button" class="rtp-go" @click="emit('goto', 'shelf')">去书架</button>
        </template>
      </div>

      <div class="rtp-week" data-test="rtp-week">
        <div class="rtp-kicker">近 7 天 · {{ activeDays }} 天有阅读</div>
        <div class="rtp-week-cells">
          <div
            v-for="d in s.week"
            :key="d.key"
            class="rtp-week-cell"
            :title="`${d.label} · ${d.minutes} 分钟`"
          >
            <i :style="{ height: barHeight(d.minutes) + '%' }"></i>
            <span>{{ d.label }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 今日待处理：三个快捷入口 -->
    <div class="rtp-todo">
      <button type="button" class="rtp-todo-item" data-test="rtp-goto-inbox" @click="emit('goto', 'inbox')">
        <span class="rtp-todo-icon">📥</span><span>待读箱</span><b>{{ s.pendingInbox }}</b>
      </button>
      <button type="button" class="rtp-todo-item" data-test="rtp-goto-review" @click="emit('goto', 'review')">
        <span class="rtp-todo-icon">🔁</span><span>待复习</span><b>{{ s.dueReviews }}</b>
        <small v-if="s.overdueReviews">逾期 {{ s.overdueReviews }}</small>
      </button>
      <button type="button" class="rtp-todo-item" data-test="rtp-goto-excerpts" @click="emit('goto', 'excerpts')">
        <span class="rtp-todo-icon">✍️</span><span>今日摘录</span><b>{{ s.quotesToday }}</b>
      </button>
    </div>

    <!-- Heartflow 自身路线：读完之后沉淀成什么 -->
    <div class="rtp-deposit" data-test="rtp-deposit">
      <div class="rtp-deposit-head">
        <span class="rtp-kicker">读完之后，留下了什么</span>
        <span class="rtp-deposit-sum">年轮 {{ s.rings }} · 藏书 {{ s.totalBooks }} · 已读完 {{ s.finishedBooks }}</span>
      </div>
      <p class="rtp-deposit-copy">摘录转成知识年轮，到期重逢后沉淀为金句与叙事——读过的东西，才真的留下来。</p>
      <div class="rtp-deposit-links">
        <button type="button" data-test="rtp-deposit-excerpts" @click="emit('goto', 'excerpts')">看摘录</button>
        <button type="button" data-test="rtp-deposit-quote" @click="emit('goto', 'quote')">金句墙</button>
        <button type="button" data-test="rtp-deposit-narrative" @click="emit('goto', 'narrative')">阅读叙事</button>
        <button type="button" data-test="rtp-deposit-review" @click="emit('goto', 'review')">去复习</button>
      </div>
    </div>

    <!-- 读后成习：书 + 视频 → 幕僚提议 → 一键排成日常仪式 -->
    <PracticeSeedPanel />

    <!-- 全部模块入口：横向滑动小卡片，不再铺成多行网格 -->
    <div class="rtp-entries">
      <div class="rtp-entries-head">全部入口 <span>{{ tabs.length }} 个模块 · 左右滑动</span></div>
      <div class="rtp-entry-grid">
        <button
          v-for="t in tabs"
          :key="t.key"
          type="button"
          class="rtp-entry"
          :class="{ active: active === t.key }"
          :data-test="`rtp-entry-${t.key}`"
          @click="emit('goto', t.key)"
        >{{ t.label }}</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useReadingToday } from '../modules/reading/reading-today'
import PracticeSeedPanel from './PracticeSeedPanel.vue'

defineProps<{
  tabs: readonly { key: string; label: string }[]
  active: string
}>()
const emit = defineEmits<{
  (e: 'goto', key: string): void
  (e: 'open-book', id: string): void
}>()

const { snapshot } = useReadingToday()
const s = computed(() => snapshot.value)
const activeDays = computed(() => s.value.week.filter(d => d.minutes > 0).length)
const maxMinutes = computed(() => Math.max(1, ...s.value.week.map(d => d.minutes)))
const dateLabel = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })

function barHeight(minutes: number): number {
  return minutes <= 0 ? 6 : Math.max(14, Math.round((minutes / maxMinutes.value) * 100))
}
function openCurrent(): void {
  const b = s.value.currentBook
  if (b) emit('open-book', b.id)
}
</script>

<style scoped>
.rtp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--card-bg);
}
.rtp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-sm); }
.rtp-title { margin: 0; font-size: var(--hf-f-md); color: var(--text-high); letter-spacing: 0.5px; }
.rtp-sub { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rtp-date { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); white-space: nowrap; }
.rtp-kicker { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); letter-spacing: 0.5px; }

.rtp-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--hf-s-sm); }
.rtp-stat { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-md) var(--hf-s-xs); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.55); border: 1px solid rgba(var(--accent-rgb), 0.08); }
.rtp-stat strong { font-size: var(--hf-f-xl); color: var(--text-high); line-height: 1.1; }
.rtp-stat span { font-size: var(--hf-f-xs); color: var(--text-low); }

.rtp-main { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: var(--hf-s-sm); }
.rtp-current, .rtp-week { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-md); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.55); border: 1px solid rgba(var(--accent-rgb), 0.08); }
.rtp-current-title { font-size: var(--hf-f-md); color: var(--text-high); }
.rtp-bar { height: 6px; border-radius: 99px; background: var(--hf-overlay-black-8); overflow: hidden; }
.rtp-bar i { display: block; height: 100%; border-radius: 99px; background: var(--accent); }
.rtp-current-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rtp-current-empty { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rtp-go { min-height: 44px; border: 1px solid rgba(var(--accent-rgb), 0.35); background: rgba(var(--accent-rgb), 0.12); color: var(--accent-text); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); font-family: inherit; padding: var(--hf-s-xxs) var(--hf-s-sm); cursor: pointer; }
.rtp-go:hover { background: rgba(var(--accent-rgb), 0.2); }
.rtp-week-cells { display: flex; align-items: flex-end; gap: var(--hf-s-xxs); height: 74px; }
.rtp-week-cell { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; height: 100%; min-width: 0; }
.rtp-week-cell i { display: block; width: 100%; max-width: 22px; min-height: 4px; border-radius: 4px 4px 2px 2px; background: rgba(var(--accent-rgb), 0.55); }
.rtp-week-cell span { font-size: var(--hf-f-xs); color: var(--text-low); white-space: nowrap; }

.rtp-todo { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--hf-s-sm); }
.rtp-todo-item { min-height: 44px; display: flex; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.08); background: rgba(var(--bg-card-rgb), 0.55); color: var(--text-low); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: border-color var(--hf-motion-md); }
.rtp-todo-item:hover { border-color: rgba(var(--accent-rgb), 0.5); }
.rtp-todo-item b { margin-left: auto; font-size: var(--hf-f-md); color: var(--text-high); }
.rtp-todo-item small { color: rgba(var(--accent-rgb), 0.85); }
.rtp-todo-icon { font-size: var(--hf-f-md); }

.rtp-deposit { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.14); background: rgba(var(--accent-rgb), 0.05); }
.rtp-deposit-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-xs); flex-wrap: wrap; }
.rtp-deposit-sum { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rtp-deposit-copy { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; }
.rtp-deposit-links { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.rtp-deposit-links button { min-height: 44px; border: 0; background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text); border-radius: var(--hf-r-sm); padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.rtp-deposit-links button:hover { background: rgba(var(--accent-rgb), 0.2); }

.rtp-entries { display: flex; flex-direction: column; gap: var(--hf-s-xs); min-width: 0; }
.rtp-entries-head { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rtp-entries-head span { margin-left: var(--hf-s-xs); color: rgba(var(--accent-rgb), 0.85); }
.rtp-entry-grid { display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity; scrollbar-width: none; padding: 2px 2px 4px; }
.rtp-entry-grid::-webkit-scrollbar { display: none; }
.rtp-entry { min-height: 44px; flex: 0 0 auto; min-width: 88px; border: 1px solid rgba(var(--accent-rgb), 0.1); background: rgba(var(--bg-card-rgb), 0.5); color: var(--text-low); border-radius: 999px; padding: 0 var(--hf-s-md); font-size: var(--hf-f-xs); font-family: inherit; white-space: nowrap; scroll-snap-align: start; cursor: pointer; transition: all var(--hf-motion-md); }
.rtp-entry:hover, .rtp-entry.active { border-color: rgba(var(--accent-rgb), 0.55); color: var(--accent-text); background: rgba(var(--accent-rgb), 0.1); }

@media (max-width: 720px) {
  .rtp-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rtp-main { grid-template-columns: minmax(0, 1fr); }
  .rtp-todo { grid-template-columns: minmax(0, 1fr); }
}
</style>
