<template>
  <section class="rpp" aria-label="读书进度曲线">
    <div class="hf-panel-head rpp-head">
      <div class="rpp-title-wrap">
        <span class="hf-panel-title rpp-title">📈 读书进度曲线</span>
        <span class="hf-panel-sub rpp-sub">按会话聚合的本地真实记录</span>
      </div>
      <label class="rpp-pick">
        <span>选书</span>
        <select v-model="bookId" class="rpp-select" aria-label="选择查看进度的书">
          <option value="">— 选择一本书 —</option>
          <option v-for="b in books" :key="b.id" :value="b.id">{{ b.title }}</option>
        </select>
      </label>
    </div>

    <p v-if="!bookId" class="rpp-empty">选一本书查看它的阅读页数与时长曲线。</p>
    <template v-else>
      <div v-if="!points.length" class="rpp-empty">这本书还没有阅读会话记录。在书架点「记进度」录入后即可看到曲线。</div>
      <template v-else>
        <div class="rpp-summary">
          <span class="rpp-cell"><b>{{ lastPage }}</b><span>当前页</span></span>
          <span class="rpp-cell"><b>{{ lastMinutes }}</b><span>累计分钟</span></span>
          <span class="rpp-cell"><b>{{ sessionCount }}</b><span>会话数</span></span>
          <span class="rpp-cell"><b>{{ totalPages }}</b><span>总页数</span></span>
        </div>

        <div class="rpp-charts">
          <div class="rpp-chart">
            <span class="rpp-chart-title">阅读页数</span>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="rpp-svg" role="img" aria-label="阅读页数进度曲线">
              <polyline :points="pagePoints" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" />
              <circle v-for="(p, i) in dotPoints(pagePoints)" :key="'p'+i" :cx="p.x" :cy="p.y" r="1.6" fill="var(--accent)" vector-effect="non-scaling-stroke" />
            </svg>
            <div class="rpp-axis"><span>{{ points[0]?.date }}</span><span>{{ points[points.length-1]?.date }}</span></div>
          </div>
          <div class="rpp-chart">
            <span class="rpp-chart-title">累计时长（分钟）</span>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="rpp-svg" role="img" aria-label="累计阅读时长曲线">
              <polyline :points="minutePoints" fill="none" stroke="#8a9a7a" stroke-width="2" vector-effect="non-scaling-stroke" />
              <circle v-for="(p, i) in dotPoints(minutePoints)" :key="'m'+i" :cx="p.x" :cy="p.y" r="1.6" fill="#8a9a7a" vector-effect="non-scaling-stroke" />
            </svg>
            <div class="rpp-axis"><span>{{ points[0]?.date }}</span><span>{{ points[points.length-1]?.date }}</span></div>
          </div>
        </div>

        <div class="rpp-log">
          <span class="rpp-log-title">会话记录</span>
          <div v-for="s in sessionsForBook" :key="s.id" class="rpp-row">
            <span class="rpp-date">{{ s.date }}</span>
            <span class="rpp-pages">{{ s.startPage }} → {{ s.endPage }} 页</span>
            <span class="rpp-dur">{{ s.duration }} 分</span>
            <span v-if="s.note" class="rpp-note">{{ s.note }}</span>
          </div>
        </div>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useReadingHall } from '../modules/reading/hall'
import { buildProgressCurve, curveToPoints } from '../modules/reading/reading-progress'

const hall = useReadingHall()
const books = hall.books
const bookId = ref('')

const sessionsForBook = computed(() =>
  bookId.value ? hall.sessions.value.filter(s => s.bookId === bookId.value).slice().sort((a, b) => a.date.localeCompare(b.date)) : [],
)
const points = computed(() => bookId.value ? buildProgressCurve(hall.sessions.value, bookId.value) : [])
const lastPage = computed(() => points.value.length ? points.value[points.value.length - 1].page : 0)
const lastMinutes = computed(() => points.value.length ? points.value[points.value.length - 1].minutes : 0)
const sessionCount = computed(() => points.value.reduce((n, p) => n + p.sessions, 0))
const totalPages = computed(() => books.value.find(b => b.id === bookId.value)?.totalPages ?? 0)
const pagePoints = computed(() => curveToPoints(points.value, 'page', totalPages.value || undefined))
const minutePoints = computed(() => curveToPoints(points.value, 'minutes'))

function dotPoints(pts: string): { x: number; y: number }[] {
  return pts.split(' ').filter(Boolean).map(p => {
    const [x, y] = p.split(',')
    return { x: Number(x), y: Number(y) }
  })
}
</script>

<style scoped>
.rpp { display: flex; flex-direction: column; gap: var(--hf-s-md); padding: var(--hf-s-lg); border-radius: var(--hf-r-lg); border: 1px solid rgba(var(--accent-rgb), 0.08); background: var(--card-bg); }
.rpp-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.rpp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rpp-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.85); }
.rpp-sub { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rpp-pick { display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rpp-select { padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.18); background: var(--hf-overlay-black-8); color: var(--text-high); font-family: inherit; font-size: var(--hf-f-xs); }
.rpp-empty { margin: 0; padding: var(--hf-s-lg) 0; text-align: center; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rpp-summary { display: flex; flex-wrap: wrap; gap: var(--hf-s-lg); }
.rpp-cell { display: inline-flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rpp-cell b { font-size: var(--hf-f-lg); color: var(--accent-text); }
.rpp-cell span { font-size: var(--hf-f-micro); color: var(--text-secondary); }
.rpp-charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--hf-s-md); }
.rpp-chart { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--bg-card-rgb), 0.5); }
.rpp-chart-title { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rpp-svg { width: 100%; height: 120px; overflow: visible; }
.rpp-axis { display: flex; justify-content: space-between; font-size: var(--hf-f-micro); color: var(--text-secondary); }
.rpp-log { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.rpp-log-title { font-size: var(--hf-f-sm); color: var(--accent-text); }
.rpp-row { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.4); font-size: var(--hf-f-xs); color: var(--text-high); }
.rpp-date { color: var(--text-secondary); }
.rpp-dur { color: var(--accent-text); }
.rpp-note { flex-basis: 100%; color: var(--text-secondary); font-size: var(--hf-f-micro); }
</style>
