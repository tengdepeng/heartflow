<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance tg">
    <RoomLayout :headless="shellProps.embedded" title="蜕变回廊" kicker="记录身体与心灵的每一次蜕变" size="hero" data-enter>
      <template #meta>
        <button class="tg-btn-new" @click="openCreate">+ 记录蜕变</button>
        <p class="tg-summary" v-if="stats.totalRecords > 0">🦋 {{ stats.totalRecords }} 次蜕变 · ⏱ {{ stats.totalDurationText }} · 最近 {{ stats.lastChangeText }}</p>
      </template>

    <!-- 1. 统计概览 -->
    <section data-enter class="tg-stats-section">
      <article class="tg-stat-card">
        <span class="tg-stat-label">总记录数</span>
        <strong class="tg-stat-value">{{ stats.totalRecords }}</strong>
        <span class="stat-note">次蜕变</span>
      </article>
      <article class="tg-stat-card">
        <span class="tg-stat-label">总时长</span>
        <strong class="tg-stat-value">{{ stats.totalDurationText }}</strong>
        <span class="stat-note">累计投入</span>
      </article>
      <article class="tg-stat-card">
        <span class="tg-stat-label">变化类型</span>
        <strong class="tg-stat-value">{{ stats.typeCount }}</strong>
        <span class="stat-note">种方向</span>
      </article>
    </section>

    <!-- 蜕变势能（transform-analytics 引擎：势能/节奏/类型热度/温和洞察，INCR-225） -->
    <TransformMomentumPanel :records="records" />

    <!-- 类型分布 -->
    <section data-enter class="tg-distribution" v-if="records.length">
      <h3 class="section-title">类型分布</h3>
      <div v-for="d in typeDistribution" :key="d.type" class="tg-dist-row">
        <span class="dist-icon">{{ d.icon }}</span>
        <span class="dist-label">{{ d.label }}</span>
        <div class="dist-bar-track">
          <div class="dist-bar-fill" :style="{ width: (records.length ? (d.count / records.length) * 100 : 0) + '%', background: d.color + '66' }"></div>
        </div>
        <span class="dist-count">{{ d.count }}</span>
      </div>
    </section>

    <!-- 2. 变化类型分组 -->
    <section data-enter class="tg-type-section">
      <h3 class="section-title">变化类型</h3>
      <div class="tg-type-chips">
        <div
          v-for="group in typeGroups"
          :key="group.type"
          class="tg-type-chip"
          :class="{ active: selectedType === group.type }"
          :style="selectedType === group.type ? { borderColor: group.color, background: group.color + '18' } : {}"
          role="button"
          tabindex="0"
          :aria-pressed="selectedType === group.type"
          :aria-label="'筛选变化类型 ' + group.label"
          @click="selectedType = selectedType === group.type ? null : group.type"
          @keydown.enter.prevent="selectedType = selectedType === group.type ? null : group.type"
          @keydown.space.prevent="selectedType = selectedType === group.type ? null : group.type"
        >
          <span class="type-icon">{{ group.icon }}</span>
          <span class="type-label">{{ group.label }}</span>
          <span class="type-count" :style="{ background: group.color + '22', '--tg-type-color': group.textColor || group.color }">{{ group.count }}</span>
        </div>
      </div>
    </section>

    <!-- 搜索与排序 -->
    <section data-enter class="tg-controls">
      <input v-model="searchQuery" class="tg-search-input" placeholder="搜索蜕变记录..." aria-label="搜索蜕变记录" />
      <select v-model="sortOrder" class="tg-sort-select" aria-label="蜕变记录排序方式" >
        <option value="newest">最新优先</option>
        <option value="oldest">最早优先</option>
      </select>
    </section>

    <!-- 3. 时间线展示 -->
    <section data-enter class="tg-timeline-section">
      <h3 class="section-title">时间线</h3>
      <EmptyState
        v-if="monthGroups.length === 0"
        icon="🦋"
        title="蜕变会在合适的时候发生"
        hint="记录你的第一个变化，开始见证成长"
        :glow="false"
        cta-label=""
      />
      <div v-else v-for="mg in monthGroups" :key="mg.month" class="tg-month-group">
        <div class="month-header">
          <span class="tg-month-label">{{ mg.monthLabel }}</span>
          <span class="month-count">{{ mg.records.length }} 条记录</span>
        </div>
        <div class="record-list">
          <div
            v-for="r in mg.records"
            :key="r.id"
            class="tg-record-card"
            :style="{ borderColor: typeMap[r.type].color + '33', '--card-accent': typeMap[r.type].color }"
          >
            <button class="tg-del" @click="remove(r.id)" title="删除记录"><UiIcon name="close" /></button>
            <div class="record-body">
              <p class="record-desc">{{ r.description }}</p>
              <div class="tg-record-meta">
                <span
                  class="type-tag"
                  :style="{ background: typeMap[r.type].color + '22', color: typeMap[r.type].color }"
                >
                  {{ typeMap[r.type].icon }} {{ typeMap[r.type].label }}
                </span>
                <span class="record-duration" v-if="r.duration > 0">
                  ⏱ {{ formatDuration(r.duration) }}
                </span>
                <span class="tg-record-date">{{ fmtDate(r.createdAt) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 4. 岁时阁 · 蜕变光茧（联动成长庭院开花时刻） -->
    <section data-enter class="tg-cocoon-section" v-if="cocoons.length">
      <h3 class="section-title">🌀 岁时阁 · 蜕变光茧（{{ cocoons.length }}）</h3>
      <div class="cocoon-list">
        <div
          v-for="c in cocoonCards"
          :key="c.id"
          class="cocoon-card"
          :style="{ borderLeftColor: c.drivingColor }"
        >
          <div class="cocoon-head">
            <span class="cocoon-name">{{ c.name }}</span>
            <span class="cocoon-stage" :style="{ color: c.drivingColor }">{{ c.stage }}</span>
          </div>
          <div class="cocoon-meta">
            <span class="cocoon-driving" :style="{ background: c.drivingColor + '22', color: c.drivingColor }">{{ c.driving }}</span>
            <span v-if="c.depth != null" class="cocoon-depth">深度 {{ c.depth }}</span>
            <span v-if="c.texture" class="cocoon-texture">{{ c.texture }}</span>
            <span v-if="c.related" class="cocoon-related">🔗 关联目标</span>
          </div>
          <div class="cocoon-date">{{ c.createdAt }}</div>
        </div>
      </div>
    </section>
    <EmptyState v-else icon="🌀" title="尚未从成长庭院的开花时刻记录光茧" :glow="false" cta-label="" />

    <!-- 5. 添加记录弹窗 -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showModal" class="tg-modal-overlay" @click.self="showModal = false">
          <div class="tg-modal-card" role="dialog" aria-modal="true" aria-label="记录蜕变">
            <h3>记录蜕变</h3>
            <p class="modal-hint">记录你在某个方向上的变化，无论大小</p>

            <div class="form-group">
              <label class="form-label">变化类型</label>
              <div class="type-pick">
                <button
                  v-for="t in typeOptions"
                  :key="t.type"
                  :class="['type-btn', { active: form.type === t.type }]"
                  :style="form.type === t.type ? { borderColor: t.color, background: t.color + '18' } : {}"
                  @click="form.type = t.type"
                >
                  <span class="type-btn-icon">{{ t.icon }}</span>
                  <span class="type-btn-label">{{ t.label }}</span>
                </button>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">变化描述</label>
              <textarea
                v-model="form.description"
                class="form-input form-textarea"
                placeholder="描述你经历的变化，比如：坚持跑步一个月，体能明显提升…"
                rows="3"
              aria-label="变化描述" />
            </div>

            <div class="form-group">
              <label class="form-label">持续时间</label>
              <div class="duration-row">
                <input
                  v-model.number="form.duration"
                  type="number"
                  class="form-input duration-input"
                  placeholder="0"
                  min="0"
                aria-label="持续天数" />
                <span class="duration-unit">分钟</span>
              </div>
            </div>

            <div class="tg-modal-actions">
              <button class="tg-btn-cancel" @click="showModal = false">取消</button>
              <button
                class="tg-btn-save"
                @click="saveRecord"
                :disabled="!form.description.trim()"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, reactive, computed, onMounted } from 'vue'
import { getLocalMonthKey } from '../utils/time'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useTransformGallery } from '../modules/transform'
import { useCocoonStore } from '../modules/seasonal/cocoon-store'
import TransformMomentumPanel from '../components/TransformMomentumPanel.vue'
import {
  DRIVING_FORCE_LABELS,
  DRIVING_FORCE_COLORS,
  COCOON_STAGE_LABELS,
  COCOON_TEXTURE_LABELS,
} from '../modules/seasonal/cocoon'

/* ========== 类型定义 ========== */

type TransformType = 'body' | 'mind' | 'emotion' | 'social' | 'career'

interface Transformation {
  id: string
  type: TransformType
  description: string
  duration: number
  createdAt: string
}

/* ========== 数据持久化 ========== */

const { records, load: loadRecords, save: saveTransform } = useTransformGallery()
onMounted(loadRecords)

const { entranceRef, entranceClass } = useViewEntrance()

/* ========== 联动：岁时阁 · 蜕变光茧（持久化单一数据源） ========== */

const cocoonStore = useCocoonStore()
const cocoons = cocoonStore.cocoons

const cocoonCards = computed(() => cocoons.value.map(c => ({
  id: c.id,
  name: c.name,
  stage: COCOON_STAGE_LABELS[c.stage],
  driving: c.drivingForce ? DRIVING_FORCE_LABELS[c.drivingForce] : '未标明',
  drivingColor: c.drivingForce ? (DRIVING_FORCE_COLORS[c.drivingForce] || '#cbd5e1') : '#cbd5e1',
  depth: (c.size ?? null) as number | null,
  texture: c.texture ? COCOON_TEXTURE_LABELS[c.texture] : null,
  related: !!c.relatedGoalId,
  createdAt: fmtDate(c.createdAt),
})))

/* ========== 变化类型配置 ========== */

const typeOptions: { type: TransformType; label: string; icon: string; color: string; textColor?: string }[] = [
  { type: 'body', label: '身体', icon: '💪', color: '#5ab8a0' },
  // W2 deep: textColor is a fg-only channel; color stays for chart/background use.
  { type: 'mind', label: '心智', icon: '🧠', color: '#a07c8c', textColor: 'rgba(200, 180, 160, 0.9)' },
  { type: 'emotion', label: '情感', icon: '💖', color: '#d98c7a' },
  { type: 'social', label: '社交', icon: '🤝', color: '#f0c040' },
  { type: 'career', label: '事业', icon: '🚀', color: '#6b9fc4' },
]

const typeMap = Object.fromEntries(typeOptions.map(t => [t.type, t]))

/* ========== 类型筛选 ========== */

const selectedType = ref<TransformType | null>(null)
const searchQuery = ref('')
const sortOrder = ref('newest')

const filteredRecords = computed(() => {
  let list = records.value
  // 类型筛选
  if (selectedType.value) {
    list = list.filter(r => r.type === selectedType.value)
  }
  // 搜索过滤
  if (searchQuery.value) {
    const q = searchQuery.value.toLowerCase()
    list = list.filter(r => r.description.toLowerCase().includes(q))
  }
  // 排序
  if (sortOrder.value === 'newest') {
    list = [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  } else if (sortOrder.value === 'oldest') {
    list = [...list].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  }
  return list
})

const typeDistribution = computed(() => {
  return typeOptions.map(t => ({
    ...t,
    count: records.value.filter(r => r.type === t.type).length
  }))
})

/* ========== 统计概览 ========== */

const stats = computed(() => {
  const list = records.value
  const totalRecords = list.length

  const totalDuration = list.reduce((sum, r) => sum + (r.duration || 0), 0)
  const hours = Math.floor(totalDuration / 60)
  const mins = totalDuration % 60
  const totalDurationText = hours > 0 ? `${hours}时${mins}分` : `${mins}分`

  const typeCount = new Set(list.map(r => r.type)).size

  const lastRecord = list.length > 0
    ? list.reduce((a, b) => new Date(a.createdAt) > new Date(b.createdAt) ? a : b)
    : null
  const lastChangeText = lastRecord ? fmtDate(lastRecord.createdAt) : '暂无'

  return { totalRecords, totalDurationText, typeCount, lastChangeText }
})

/* ========== 类型分组计数 ========== */

const typeGroups = computed(() => {
  return typeOptions.map(t => ({
    ...t,
    count: records.value.filter(r => r.type === t.type).length
  }))
})

/* ========== 月份分组（时间线） ========== */

const monthGroups = computed(() => {
  const groups: Record<string, Transformation[]> = {}

  for (const r of filteredRecords.value) {
    const key = getLocalMonthKey(r.createdAt)
    if (!groups[key]) groups[key] = []
    groups[key].push(r)
  }

  return Object.entries(groups)
    .sort(([a], [b]) => sortOrder.value === 'oldest' ? a.localeCompare(b) : b.localeCompare(a))
    .map(([month, recs]) => ({
      month,
      monthLabel: formatMonthLabel(month),
      records: recs
    }))
})

function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-')
  const months = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
  return `${y}年${months[parseInt(m) - 1]}`
}

/* ========== 工具函数 ========== */

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}分钟`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}小时${m}分钟` : `${h}小时`
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/* ========== 表单状态 ========== */

const showModal = ref(false)
const form = reactive({ type: 'body' as TransformType, description: '', duration: 0 })

function openCreate() {
  form.type = 'body'
  form.description = ''
  form.duration = 0
  showModal.value = true
}

// Esc 关闭契约：记录蜕变表单（Esc = 放弃未保存草稿）
useEscapeDismiss(() => showModal.value, () => { showModal.value = false })
useBodyScrollLock(() => showModal.value)

function saveRecord() {
  if (!form.description.trim()) return
  records.value.unshift({
    id: `trans_${Date.now()}`,
    type: form.type,
    description: form.description,
    duration: form.duration || 0,
    createdAt: new Date().toISOString()
  })
  saveTransform()
  showModal.value = false
}

/* ========== 删除记录 ========== */

function remove(id: string) {
  records.value = records.value.filter(r => r.id !== id)
  saveTransform()
}
</script>

<style scoped>
/* ===== 容器 ===== */
.tg {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  min-height: 100%;
  background: transparent;
  overflow-y: auto;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .tg { max-width: var(--hf-content-width-wide, 860px); }
}
.tg::before {
  content: '';
  position: fixed;
  top: -40%;
  left: -20%;
  width: 60%;
  height: 60%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.tg::after {
  content: '';
  position: fixed;
  bottom: -30%;
  right: -20%;
  width: 50%;
  height: 50%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.tg > * {
  position: relative;
  z-index: var(--hf-z-raised);
}

.tg-btn-new {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.tg-btn-new:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.tg-summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 0.5px;
  margin-top: var(--hf-s-md);
}

/* ===== 统计概览 ===== */
.tg-stats-section {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}
.tg-stat-card {
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  transition: all var(--hf-motion-md);
}
.tg-stat-card:hover {
  border-color: rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--bg-card-rgb), 0.55);
}
.tg-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 0.5px;
}
.tg-stat-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}
.stat-note {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.9);
}

/* ===== 类型分组 ===== */
.section-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  margin-bottom: var(--hf-s-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}
.tg-type-section {
  margin-bottom: var(--hf-s-2xl);
}
.tg-type-chips {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.tg-type-chip {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--bg-card-rgb), 0.3);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  user-select: none;
}
.tg-type-chip:hover {
  background: rgba(var(--bg-card-rgb), 0.5);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.tg-type-chip:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.6);
  outline-offset: 1px;
}
.tg-type-chip.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: var(--accent);
}
.type-icon {
  font-size: var(--hf-icon-sm);
}
.type-label {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.7);
}
.type-count {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  min-width: 20px;
  text-align: center;
  color: var(--tg-type-color, rgb(160, 124, 140));
}

/* ===== 时间线 ===== */
.tg-timeline-section {
  margin-bottom: var(--hf-s-3xl);
}
.tg-month-group {
  margin-bottom: var(--hf-s-2xl);
}
.month-header {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
}
.tg-month-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.8);
}
.month-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}

.record-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.tg-record-card {
  position: relative;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  border-left: 3px solid var(--card-accent, var(--accent));
  background: var(--card-bg);
  transition: all var(--hf-motion-md);
}
.tg-record-card:hover {
  background: rgba(var(--bg-card-rgb), 0.55);
}
.tg-del {
  position: absolute;
  top: var(--hf-s-sm);
  right: var(--hf-s-sm);
  width: 22px;
  height: 22px;
  border-radius: var(--hf-r-xs);
  border: none;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.15);
  font-size: var(--hf-f-base);
  cursor: pointer;
  opacity: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-sm);
  z-index: calc(var(--hf-z-raised) + 1);
}
.tg-record-card:hover .tg-del {
  opacity: 1;
}
.tg-del:hover {
  color: var(--danger);
  background: rgba(var(--danger-rgb), 0.1);
}
.record-body {
  position: relative;
  z-index: var(--hf-z-raised);
}
.record-desc {
  font-size: var(--hf-f-base);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.85);
  margin-bottom: var(--hf-s-sm);
  word-break: break-word;
}
.tg-record-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.type-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-weight: var(--hf-fw-medium);
}
.record-duration {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.tg-record-date {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.3);
  margin-left: auto;
}


/* ===== 弹窗表单 ===== */
.tg-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(var(--hf-black-rgb), 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}
.tg-modal-card {
  background: #1a1510;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl);
  width: 380px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  max-height: 86vh;
  overflow-y: auto;
}
.tg-modal-card h3 {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.modal-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-top: -8px;
}
.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.form-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.form-input {
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-base);
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.form-input:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.form-textarea {
  resize: vertical;
  min-height: 60px;
  line-height: 1.5;
}
.duration-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.duration-input {
  width: 100px;
  text-align: center;
}
input[type="number"].duration-input::-webkit-inner-spin-button,
input[type="number"].duration-input::-webkit-outer-spin-button {
  opacity: 1;
}
.duration-unit {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.type-pick {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.type-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.type-btn:hover {
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.8);
  border-color: rgba(var(--accent-rgb), 0.2);
}
.type-btn.active {
  color: var(--text-primary);
}
.type-btn-icon {
  font-size: var(--hf-icon-sm);
}
.type-btn-label {
  font-size: var(--hf-f-xs);
}

.tg-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}
.tg-btn-cancel {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.tg-btn-cancel:hover {
  background: var(--card-bg);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.tg-btn-save {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: none;
  background: var(--accent);
  color: var(--bg-primary);
  font-family: inherit;
  font-weight: var(--hf-fw-medium);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.tg-btn-save:hover {
  background: var(--accent);
}
.tg-btn-save:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* ===== 弹窗动画 ===== */
.modal-enter-active {
  transition: all var(--hf-motion-md) var(--hf-ease-out);
}
.modal-leave-active {
  transition: all var(--hf-motion-sm) var(--hf-ease-in);
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

/* ===== 岁时阁 · 蜕变光茧（联动） ===== */
.tg-cocoon-section { margin-bottom: var(--hf-s-3xl); }
.cocoon-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.cocoon-card {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-left: 3px solid var(--accent);
  background: var(--card-bg);
  transition: all var(--hf-motion-md);
}
.cocoon-card:hover { background: rgba(var(--bg-card-rgb), 0.55); }
.cocoon-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--hf-s-sm); }
.cocoon-name { font-size: var(--hf-f-base); color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.9); }
.cocoon-stage { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); }
.cocoon-meta { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; align-items: center; }
.cocoon-driving { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); }
.cocoon-depth,
.cocoon-texture,
.cocoon-related { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.cocoon-date { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.3); margin-top: var(--hf-s-xs); }
/* 已迁共享 EmptyState */

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .tg-stats-section { gap: var(--hf-s-sm); }
  .tg-type-chips { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .tg-stats-section { flex-direction: column; }
}

@media (max-width: 480px) {
  .tg-stats-section { grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-xs); }
  .tg-stat-card { padding: var(--hf-s-sm); }
}

/* ===== 搜索与排序控件 ===== */
.tg-controls { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xl); }
.tg-search-input { flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-sm); background: var(--card-bg); color: var(--text-primary); font-size: var(--hf-f-sm); font-family: inherit; outline: none; }
.tg-search-input:focus { border-color: rgba(var(--accent-rgb), 0.3); }
.tg-sort-select { padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-sm); background: var(--card-bg); color: rgba(var(--accent-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; outline: none; cursor: pointer; }
.tg-sort-select:focus { border-color: rgba(var(--accent-rgb), 0.3); }
.tg-distribution { margin-bottom: var(--hf-s-2xl); padding: var(--hf-s-lg); border-radius: var(--hf-r-md); background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.08); }
.tg-dist-row { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; font-size: var(--hf-f-sm); }
.dist-icon { font-size: var(--hf-icon-sm); width: 24px; text-align: center; }
.dist-label { width: 40px; color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.7); }
.dist-bar-track { flex: 1; height: 8px; border-radius: var(--hf-r-xs); background: var(--bg-card); overflow: hidden; }
.dist-bar-fill { height: 100%; border-radius: var(--hf-r-xs); transition: width var(--hf-motion-xl); }
.dist-count { width: 24px; text-align: right; font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.6); }
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

/* W2 A4 第75批：.tg-type-chip 用 rgba(var(--bg-card-rgb),0.3) 浅底叠 rgb182 中灰；
   .type-count 品红 rgb(160,124,140) 压中灰 1.71。浅底翻 chip 浅面 + 同卡前景走深墨；
   深底 base 不动（值守恒）。type-count 同名也在 InsightPanel，本条仅作用于 tg-type-chip 内。 */
[data-bg="light"] .tg-type-chip { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .tg-type-chip .type-label,
[data-bg="light"] .tg-type-chip .type-count { color: rgba(43, 38, 32, 0.85); }
[data-bg="light"] .tg-type-chip.active { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22); }
</style>