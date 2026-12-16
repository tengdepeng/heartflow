<template>
  <section class="bap">
    <div class="hf-panel-head bap-head">
      <span class="hf-panel-title bap-title">🗃 收藏气象</span>
      <span class="bap-tag">{{ health.label }}</span>
    </div>

    <!-- 今日最值得打开 -->
    <div class="bap-suggest">
      <p class="bap-suggest-kicker">今日最值得重新打开</p>
      <div v-if="suggestion" class="bap-suggest-main">
        <span class="bap-suggest-icon">{{ iconFor(suggestion.bookmark) }}</span>
        <div class="bap-suggest-body">
          <span class="bap-suggest-title">{{ suggestion.bookmark.title || suggestion.bookmark.url }}</span>
          <span class="bap-suggest-reason">{{ suggestion.reason }}</span>
        </div>
        <button class="bap-open" @click="$emit('open', suggestion.bookmark)">打开 ↗</button>
      </div>
      <p v-else class="bap-suggest-empty">所有收藏都被好好对待过了——或架上还空着，收一条想要留住的东西。</p>
    </div>

    <!-- 健康三轴 -->
    <div class="bap-health">
      <div class="bap-health-row"><span>已读率</span><div class="bap-bar"><i :style="{ width: health.readRate + '%' }"></i></div><b>{{ health.readRate }}%</b></div>
      <div class="bap-health-row"><span>回访率</span><div class="bap-bar"><i :style="{ width: health.revisitRate + '%' }"></i></div><b>{{ health.revisitRate }}%</b></div>
      <div class="bap-health-row"><span>整理度</span><div class="bap-bar"><i :style="{ width: health.tidyRate + '%' }"></i></div><b>{{ health.tidyRate }}%</b></div>
    </div>

    <!-- 概览指标 -->
    <div class="bap-metrics">
      <div class="bap-metric"><b>{{ ov.unread }}</b><span>待读</span></div>
      <div class="bap-metric"><b>{{ ov.folderCount }}</b><span>分类</span></div>
      <div class="bap-metric"><b>{{ ov.tagCount }}</b><span>标签</span></div>
      <div class="bap-metric"><b>{{ readingHours }}</b><span>小时</span></div>
      <div class="bap-metric"><b>{{ ov.total }}</b><span>全部</span></div>
    </div>

    <!-- 收藏节奏（collectionRhythm 此前已计算却从未渲染） -->
    <div class="bap-rhythm">
      <p class="bap-subkicker">收藏节奏（近 7 天）</p>
      <div class="bap-metrics">
        <div class="bap-metric"><b>{{ rh.addedThisWeek }}</b><span>本周新收</span></div>
        <div class="bap-metric"><b>{{ rh.visitedThisWeek }}</b><span>本周回访</span></div>
        <div class="bap-metric"><b>{{ rh.dormantCount }}</b><span>蒙尘</span></div>
        <div class="bap-metric"><b>{{ rh.avgAgeDays }}</b><span>均龄(天)</span></div>
        <div class="bap-metric"><b>{{ topContentTypeLabel }}</b><span>常收</span></div>
      </div>
    </div>

    <!-- 内容类型分布 -->
    <div v-if="hasContent" class="bap-types">
      <div v-for="ct in typeRows" :key="ct.key" class="bap-type">
        <span class="bap-type-icon">{{ typeIcon[ct.key] }}</span>
        <span class="bap-type-label">{{ typeLabel[ct.key] }}</span>
        <span class="bap-type-bar"><i :style="{ width: ct.pct + '%' }"></i></span>
        <span class="bap-type-num">{{ ct.count }}</span>
      </div>
    </div>

    <!-- 温和洞察 -->
    <ul v-if="insights.length" class="bap-insights">
      <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { Bookmark } from '../modules/bookmarks'
import {
  collectionOverview,
  collectionRhythm,
  collectionHealth,
  revisitSuggestion,
  collectionInsights,
} from '../modules/bookmarks/bookmarks-analytics'

const props = defineProps<{ bookmarks: Bookmark[] }>()
defineEmits<{ (e: 'open', b: Bookmark): void }>()

const typeIcon: Record<string, string> = { article: '📄', video: '🎬', image: '🖼', audio: '🎧', other: '📎' }
const typeLabel: Record<string, string> = { article: '文章', video: '视频', image: '图片', audio: '音频', other: '其他' }
const typeOrder = ['article', 'video', 'image', 'audio', 'other']

const ov = ref(collectionOverview([]))
const rh = ref(collectionRhythm([], new Date()))
const health = ref(collectionHealth([], new Date()))
const suggestion = ref<ReturnType<typeof revisitSuggestion>>(null)
const insights = ref<string[]>([])

function refresh() {
  const now = new Date()
  ov.value = collectionOverview(props.bookmarks)
  rh.value = collectionRhythm(props.bookmarks, now)
  health.value = collectionHealth(props.bookmarks, now)
  suggestion.value = revisitSuggestion(props.bookmarks, now)
  insights.value = collectionInsights(props.bookmarks, now, 3)
}

watch(
  () => props.bookmarks,
  () => refresh(),
  { deep: true }
)

const readingHours = computed(() => {
  const m = ov.value.totalReadingMinutes
  return Math.round((m / 60) * 10) / 10
})

const hasContent = computed(() => typeOrder.some((k) => (ov.value.byContentType[k] || 0) > 0))

const activeCount = computed(() => Math.max(1, ov.value.active))

const typeRows = computed(() =>
  typeOrder.map((key) => ({
    key,
    count: ov.value.byContentType[key] || 0,
    pct: Math.round(((ov.value.byContentType[key] || 0) / activeCount.value) * 100),
  }))
)

const topContentTypeLabel = computed(() => {
  const t = rh.value.topContentType
  return t ? (typeLabel[t] || t) : '—'
})

function iconFor(b: Bookmark): string {
  if (b.preview_image) return '🗂'
  if (b.favicon && b.favicon !== '📎') return b.favicon
  const ct = b.content_type && typeIcon[b.content_type] ? b.content_type : 'other'
  return typeIcon[ct] || '📎'
}

refresh()
</script>

<style scoped>
.bap {
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  position: relative;
  z-index: var(--hf-z-raised);
}
.bap-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-md); }
.bap-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high); letter-spacing: 1px; }
.bap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text); }
.bap-suggest {
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  margin-bottom: var(--hf-s-md);
}
.bap-suggest-kicker { font-size: var(--hf-f-xs); color: var(--text-secondary); margin: 0 0 var(--hf-s-sm); letter-spacing: 0.5px; }
.bap-suggest-main { display: flex; align-items: center; gap: var(--hf-s-sm); }
.bap-suggest-icon { font-size: var(--hf-icon-md); }
.bap-suggest-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.bap-suggest-title { font-size: var(--hf-f-sm); color: var(--text-high); font-weight: var(--hf-fw-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bap-suggest-reason { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bap-open { flex-shrink: 0; padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.25); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-xs); cursor: pointer; transition: all var(--hf-motion-md); }
.bap-open:hover { background: rgba(var(--accent-rgb), 0.18); }
.bap-suggest-empty { font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; margin: 0; }

.bap-health { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.bap-health-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bap-health-row span { width: 42px; }
.bap-bar { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: rgba(var(--accent-rgb), 0.08); overflow: hidden; }
.bap-bar i { display: block; height: 100%; border-radius: var(--hf-r-hair); background: rgba(var(--accent-rgb), 0.4); transition: width var(--hf-motion-2xl); }
.bap-health-row b { width: 34px; text-align: right; font-weight: var(--hf-fw-medium); color: var(--text-high); }

.bap-metrics { display: grid; grid-template-columns: repeat(5, 1fr); gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.bap-metric { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-xs) 0; border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.04); }
.bap-metric b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.bap-metric span { font-size: var(--hf-f-micro); color: var(--text-secondary); }

.bap-rhythm { margin-bottom: var(--hf-s-md); }
.bap-subkicker { font-size: var(--hf-f-xs); color: var(--text-secondary); margin: 0 0 var(--hf-s-sm); letter-spacing: 0.5px; }

.bap-types { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.bap-type { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bap-type-icon { width: 18px; text-align: center; }
.bap-type-label { width: 34px; }
.bap-type-bar { flex: 1; height: 5px; border-radius: var(--hf-r-hair); background: rgba(var(--accent-rgb), 0.08); overflow: hidden; }
.bap-type-bar i { display: block; height: 100%; border-radius: var(--hf-r-hair); background: rgba(var(--accent-rgb), 0.35); transition: width var(--hf-motion-2xl); }
.bap-type-num { width: 18px; text-align: right; color: var(--text-high); }

.bap-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.16); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.bap-insights li { font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; }
</style>