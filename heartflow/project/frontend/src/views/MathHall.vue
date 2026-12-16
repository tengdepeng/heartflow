<script setup lang="ts">
// ============================================================
// INCR-570：新增「本应用模型库」分区（已实现 + 经典常模，143 条）
// INCR-566：数学殿堂
// 规格 112 模型全集的纯参考房间：按资源池分组的公式卡 + 状态徽章（已落地/红线/参考）
// 宪法约束：零网络、纯静态目录；已落地卡可跳转对应房间真实呈现面板；
// INCR-569：原 39 条模块级禁令项，已依弹性宪法第4条「只呈现不评判」解锁为呈现式口径
// （只呈现、不评判、不建议、不替你优化即合宪）；redline 仅保留给违反内核级宪法（第1/2条）。
// ============================================================
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  MATH_MODELS,
  MATH_POOLS,
  groupModelsByPool,
  countByStatus,
  STATUS_LABEL,
} from '../modules/math-hall/math-catalog'
import {
  INVENTORY,
  SOURCE_LABEL,
  groupInventoryByDomain,
  countInventoryBySource,
} from '../modules/math-hall/math-inventory'
import type { InventorySource } from '../modules/math-hall/math-inventory'
import { analyzeQuery, type ModelResult } from '../modules/math-hall/math-analyzer'
import { storage } from '../engine/storage'
import { INTERACTION_STORAGE_KEYS } from '../modules/relation/interaction-journal'
import type { InteractionEntry } from '../modules/relation/interaction-journal'
import RoomLayout from '../components/RoomLayout.vue'

const router = useRouter()

type Filter = 'all' | 'implemented' | 'redline' | string

const activeFilter = ref<Filter>('all')

const statusCounts = computed(() => countByStatus(MATH_MODELS))
const total = MATH_MODELS.length

/** 带宪法依据的条数（INCR-569 解锁项） */
const clauseCount = computed(() => MATH_MODELS.filter((m) => m.clause).length)

/** 池 → 数量（用于筛选 chips 计数） */
const poolCounts = computed(() => {
  const acc: Record<string, number> = {}
  for (const m of MATH_MODELS) acc[m.pool] = (acc[m.pool] ?? 0) + 1
  return acc
})

/** 当前筛选下的模型，再按池分组 */
const grouped = computed(() => {
  const f = activeFilter.value
  const filtered = MATH_MODELS.filter((m) => {
    if (f === 'all') return true
    if (f === 'implemented') return m.status === 'implemented'
    if (f === 'redline') return m.status === 'redline'
    return m.pool === f
  })
  return groupModelsByPool(filtered)
})

function setFilter(f: Filter) {
  activeFilter.value = f
}

function openRoom(room?: string) {
  if (room) router.push(room)
}

/** ---- INCR-570：本应用模型库 ---- */
type InvFilter = 'all' | InventorySource

const invFilter = ref<InvFilter>('all')
const invCounts = computed(() => countInventoryBySource(INVENTORY))
const invTotal = INVENTORY.length

const invGrouped = computed(() => {
  const f = invFilter.value
  const list = f === 'all' ? INVENTORY : INVENTORY.filter((m) => m.source === f)
  return groupInventoryByDomain(list)
})

function setInvFilter(f: InvFilter) {
  invFilter.value = f
}

// ---- INCR-571：启用模型 + 自然语言综合分析 ----
const ENABLED_KEY = 'hf:mathhall:enabled'
const DEFAULT_ENABLED = [
  'APP-15','APP-16','APP-17','APP-18','APP-19','APP-20',
  'APP-21','APP-22','APP-23','APP-24','APP-25','APP-26',
]

function loadEnabled(): Set<string> {
  const raw = storage.getKV<string[]>(ENABLED_KEY, [])
  if (Array.isArray(raw) && raw.length) return new Set(raw)
  return new Set(DEFAULT_ENABLED)
}
const enabledSet = ref<Set<string>>(loadEnabled())

function isEnabled(id: string): boolean {
  return enabledSet.value.has(id)
}
function toggleEnable(id: string): void {
  const next = new Set(enabledSet.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  enabledSet.value = next
  storage.setKV(ENABLED_KEY, [...next])
}

const queryText = ref('')
const report = ref<ReturnType<typeof analyzeQuery> | null>(null)
const analyzing = ref(false)
// 可见性：默认显示关系与情绪数值组，处方/解读组折叠（决策③）
const visibleGroups = ref<Set<string>>(new Set(['关系与连接', '情绪动力']))
const ANYLYZABLE_GROUP_NAMES = ['关系与连接', '情绪动力', '解读与提示']

function currentData() {
  return {
    persons: storage.getRelations(),
    interactions: storage.getKV<InteractionEntry[]>(INTERACTION_STORAGE_KEYS.INTERACTIONS, []) ?? [],
    emotions: storage.getEmotions(),
  }
}

function runAnalysis(): void {
  const q = queryText.value.trim()
  if (!q) return
  analyzing.value = true
  const full = analyzeQuery(q, currentData())
  report.value = { ...full, results: full.results.filter((r) => enabledSet.value.has(r.id)) }
  analyzing.value = false
}

function toggleGroup(g: string): void {
  const next = new Set(visibleGroups.value)
  if (next.has(g)) next.delete(g)
  else next.add(g)
  visibleGroups.value = next
}

const resultGroups = computed<{ name: string; items: ModelResult[] }[]>(() => {
  const r = report.value
  if (!r) return []
  const map = new Map<string, ModelResult[]>()
  for (const res of r.results) {
    const g = res.prescription ? '解读与提示' : res.domain
    if (!map.has(g)) map.set(g, [])
    map.get(g)!.push(res)
  }
  return [...map.entries()].map(([name, items]) => ({ name, items }))
})

</script>

<template>
  <div class="math-hall">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（标题/眉标/副标题/装饰菱形），
         取代原 bespoke .mh-header；宪法依据统计入 #meta 子头位。
         .mh-analyze / .mh-inv-head 为小节头（非房间头），保持原样 -->
    <RoomLayout
      title="数学殿堂"
      kicker="知识 · 模型"
      subtitle="数学殿堂 · 112 模型全集索引"
      :ornament="true"
    >
      <template #meta>
        <p class="mh-intro mh-intro--clause">
          带宪法依据 {{ clauseCount }} 条 · 已落地 {{ statusCounts.implemented }} 条 · 可呈现待数据底座 {{ statusCounts.reference }} 条
        </p>
      </template>

      <!-- INCR-571：自然语言综合分析入口 -->
      <section class="mh-analyze">
        <div class="mh-title-row">
          <span class="hf-panel-title mh-title">综合分析</span>
          <span class="hf-panel-sub mh-subtitle">一句话触发某类所有数学模型</span>
        </div>
        <p class="mh-intro">
          输入一句话（如「我追这个女生的概率多大」），系统会调用对应领域（感情 / 关系 / 情绪）下
          <b>你已启用</b>的全部数学模型做呈现式分析。结果为基于你历史数据的呈现，仅供参考，
          不构成任何评判或建议。
        </p>
        <div class="mh-query-row">
          <input
            v-model="queryText"
            class="mh-query-input"
            type="text"
            placeholder="我追这个女生的概率多大…"
            @keyup.enter="runAnalysis"
          />
          <button class="mh-analyze-btn" :disabled="analyzing" @click="runAnalysis">分析</button>
        </div>

        <div v-if="report" class="mh-report">
          <div class="mh-report-head">
            <span class="mh-report-query">「{{ report.query }}」</span>
            <span v-if="report.targetMissingData" class="mh-report-flag mh-report-flag--warn">缺真实数据 · 默认参数</span>
            <span v-else-if="report.targetName" class="mh-report-flag">锚定 {{ report.targetName }}</span>
          </div>

          <div v-if="report.composite !== null" class="mh-composite">
            <span class="mh-composite-num">{{ report.composite }}</span>
            <span class="mh-composite-label">/ 100 综合呈现指数</span>
          </div>
          <p v-if="report.compositeNote" class="mh-composite-note">{{ report.compositeNote }}</p>

          <!-- 可见性按钮：看哪些 / 不看哪些（决策③） -->
          <div class="mh-filters">
            <button
              v-for="g in ANYLYZABLE_GROUP_NAMES"
              :key="g"
              class="mh-chip"
              :class="{ active: visibleGroups.has(g) }"
              @click="toggleGroup(g)"
            >
              {{ g }} {{ visibleGroups.has(g) ? '显示' : '隐藏' }}
            </button>
          </div>

          <section
            v-for="grp in resultGroups"
            :key="grp.name"
            v-show="visibleGroups.has(grp.name)"
            class="mh-group mh-result-group"
          >
            <div class="mh-group-head">
              <span class="mh-group-name">{{ grp.name }}</span>
              <span class="mh-group-count">{{ grp.items.length }}</span>
            </div>
            <div
              v-for="res in grp.items"
              :key="res.id"
              class="mh-card mh-result-card"
              :class="{ 'mh-result--none': res.dataBasis === 'none' }"
            >
              <div class="mh-card-top">
                <span class="mh-id">{{ res.id }}</span>
                <span class="mh-name">{{ res.name }}</span>
                <span
                  class="hf-panel-status mh-badge"
                  :class="res.dataBasis === 'real' ? 'mh-badge--ok' : res.dataBasis === 'default' ? 'mh-badge--app' : 'mh-badge--ref'"
                >{{ res.dataBasis === 'real' ? '真实数据' : res.dataBasis === 'default' ? '默认参数' : '无数据' }}</span>
              </div>
              <div v-if="res.value !== null" class="mh-formula">{{ res.value }}{{ res.unit }}</div>
              <p class="mh-note">{{ res.detail }}</p>
            </div>
          </section>
        </div>
      </section>

      <!-- 规格 112 模型全集目录（INCR-566/569） -->
      <div class="mh-catalog">
        <p class="mh-intro">
          规格中全部 112 个数学模型的目录，已落地的以呈现式收进对应房间（可跳转）。
          原按规格模块级禁令标记的 39 项，已依弹性宪法<b>第4条「只呈现不评判」</b>重新界定为
          <b>呈现式口径并全部解锁</b>——只要只呈现、不评判、不建议、不替你优化，即合宪。
          内核级<b>第1条本地私有</b>、<b>第2条超级自定义</b>不可撼动，112 项无一违反。
        </p>

        <!-- 筛选 chips -->
        <div class="mh-filters">
          <button class="mh-chip" :class="{ active: activeFilter === 'all' }" @click="setFilter('all')">
            全部 {{ total }}
          </button>
          <button class="mh-chip ok" :class="{ active: activeFilter === 'implemented' }" @click="setFilter('implemented')">
            已落地 {{ statusCounts.implemented }}
          </button>
          <button
            v-if="statusCounts.redline > 0"
            class="mh-chip danger"
            :class="{ active: activeFilter === 'redline' }"
            @click="setFilter('redline')"
          >
            红线 {{ statusCounts.redline }}
          </button>
          <button
            v-for="pool in MATH_POOLS"
            :key="pool"
            class="mh-chip"
            :class="{ active: activeFilter === pool }"
            @click="setFilter(pool)"
          >
            {{ pool }} {{ poolCounts[pool] ?? 0 }}
          </button>
        </div>

        <!-- 分组渲染 -->
        <section v-for="group in grouped" :key="group.pool" class="mh-group">
          <div class="mh-group-head">
            <span class="mh-group-name">{{ group.pool }}</span>
            <span class="mh-group-count">{{ group.models.length }}</span>
          </div>

          <div
            v-for="m in group.models"
            :key="m.id"
            class="mh-card"
            :class="{ 'mh-card--implemented': m.status === 'implemented' }"
          >
            <div class="mh-card-top">
              <span class="mh-id">#{{ m.id }}</span>
              <span class="mh-name">{{ m.name }}</span>
              <button
                v-if="m.status === 'implemented'"
                class="hf-panel-status mh-badge mh-badge--ok"
                @click="openRoom(m.room)"
              >
                {{ STATUS_LABEL.implemented }} · 进房间 ↗
              </button>
              <span v-else-if="m.status === 'redline'" class="hf-panel-status mh-badge mh-badge--danger">
                {{ STATUS_LABEL.redline }}
              </span>
              <span v-else class="hf-panel-status mh-badge mh-badge--ref">{{ STATUS_LABEL.reference }}</span>
            </div>

            <div class="mh-formula">{{ m.formula }}</div>

            <p v-if="m.note" class="mh-note">{{ m.note }}</p>
            <div v-if="m.clause" class="mh-clause">
              <span class="mh-clause-tag">宪法依据</span>
              <span>{{ m.clause }}</span>
            </div>
            <p v-if="m.presentation" class="mh-present">呈现式：{{ m.presentation }}</p>
          </div>
        </section>
      </div>

      <!-- INCR-570：本应用模型库（扩展全集，与 112 目录互不相交） -->
      <section class="mh-inv">
        <header class="mh-inv-head">
          <div class="mh-title-row">
            <span class="hf-panel-title mh-title">本应用模型库</span>
            <span class="hf-panel-sub mh-subtitle">
              {{ invTotal }} 条 · 已实现 {{ invCounts.app }} · 经典常模 {{ invCounts.classic }}
            </span>
          </div>
          <p class="mh-intro">
            规格 112 全集之外的扩展。<b>已实现</b>条目全部来自本应用代码，标注
            <b>文件:函数</b>出处，可跳转到消费它的房间；<b>经典常模</b>为教科书常模科普卡，本应用未实现。
            与上方 112 目录互不相交——已收录在 112 中的（贝叶斯 #65、前景理论 #66、帕累托 #12、现值 #25 等）此处不再重复。
          </p>
        </header>

        <div class="mh-filters">
          <button class="mh-chip" :class="{ active: invFilter === 'all' }" @click="setInvFilter('all')">
            全部 {{ invTotal }}
          </button>
          <button class="mh-chip ok" :class="{ active: invFilter === 'app' }" @click="setInvFilter('app')">
            已实现 {{ invCounts.app }}
          </button>
          <button
            class="mh-chip"
            :class="{ active: invFilter === 'classic' }"
            @click="setInvFilter('classic')"
          >
            经典常模 {{ invCounts.classic }}
          </button>
        </div>

        <div v-for="g in invGrouped" :key="g.domain" class="mh-group">
          <div class="mh-group-head">
            <span class="mh-group-name">{{ g.domain }}</span>
            <span class="mh-group-count">{{ g.models.length }}</span>
          </div>

          <div
            v-for="m in g.models"
            :key="m.id"
            class="mh-card"
            :class="{ 'mh-card--app': m.source === 'app' }"
          >
            <div class="mh-card-top">
              <span class="mh-id">{{ m.id }}</span>
              <span class="mh-name">{{ m.name }}</span>
              <button
                v-if="m.room"
                class="hf-panel-status mh-badge mh-badge--ok"
                @click="openRoom(m.room)"
              >
                {{ SOURCE_LABEL[m.source] }} · 进房间 ↗
              </button>
              <span
                v-else
                class="hf-panel-status mh-badge"
                :class="m.source === 'app' ? 'mh-badge--app' : 'mh-badge--ref'"
              >
                {{ SOURCE_LABEL[m.source] }}
              </span>
              <button
                class="mh-enable"
                :class="{ active: isEnabled(m.id) }"
                @click="toggleEnable(m.id)"
              >{{ isEnabled(m.id) ? '已启用' : '启用' }}</button>
            </div>

            <div class="mh-formula">{{ m.formula }}</div>

            <p v-if="m.origin" class="mh-origin">出处 {{ m.origin }}</p>
            <div v-if="m.clause" class="mh-clause">
              <span class="mh-clause-tag">宪法依据</span>
              <span>{{ m.clause }}</span>
            </div>
            <p v-if="m.presentation" class="mh-present">呈现式：{{ m.presentation }}</p>
            <p v-if="m.note" class="mh-note">{{ m.note }}</p>
          </div>
        </div>
      </section>
    </RoomLayout>
  </div>
</template>

<style scoped>
.math-hall {
  max-width: 560px;
  margin: 0 auto;
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-3xl);
}

/* 桌面宽屏试点：窄屏保持 560px 原值，仅宽屏放宽 */
@media (min-width: 1024px) {
  .math-hall { max-width: var(--hf-content-width-wide, 860px); }
}

.mh-title-row {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.mh-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
  letter-spacing: 0.5px;
}
.mh-subtitle {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.mh-intro {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  margin: var(--hf-s-xs) 0 0;
}

.mh-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-lg);
}
.mh-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 0.5px solid rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.mh-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--text-high);
}
.mh-chip.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
}
.mh-chip.ok.active {
  background: rgba(15, 110, 86, 0.16);
  color: #2f9d77;
  border-color: rgba(15, 110, 86, 0.4);
}
.mh-chip.danger.active {
  background: rgba(163, 45, 45, 0.16);
  color: #d06a6a;
  border-color: rgba(163, 45, 45, 0.4);
}

.mh-group {
  margin-bottom: var(--hf-s-lg);
}
.mh-group-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.mh-group-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
  letter-spacing: 0.5px;
}
.mh-group-count {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.mh-card {
  background: var(--bg-card);
  border: 0.5px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  margin-bottom: var(--hf-s-sm);
}
.mh-card--implemented {
  cursor: default;
}
.mh-card-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.mh-id {
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}
.mh-name {
  flex: 1;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mh-badge {
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  white-space: nowrap;
}
.mh-badge--ok {
  background: rgba(15, 110, 86, 0.14);
  color: #2f9d77;
  border: 0.5px solid rgba(15, 110, 86, 0.35);
  cursor: pointer;
}
.mh-badge--ok:hover {
  background: rgba(15, 110, 86, 0.22);
}
.mh-badge--danger {
  background: rgba(163, 45, 45, 0.14);
  color: #d06a6a;
  border: 0.5px solid rgba(163, 45, 45, 0.3);
}
.mh-badge--ref {
  color: var(--text-secondary);
  border: 0.5px solid rgba(var(--accent-rgb), 0.2);
}

.mh-formula {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.06);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  word-break: break-word;
}
.mh-note {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  margin: var(--hf-s-sm) 0 0;
}
.mh-intro--clause {
  margin-top: var(--hf-s-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.mh-clause {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.mh-clause-tag {
  flex: 0 0 auto;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.10);
  border: 0.5px solid rgba(var(--accent-rgb), 0.28);
}
.mh-present {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--accent-text-rgb), 0.85);
  margin: var(--hf-s-xs) 0 0;
}

/* ---- INCR-570：本应用模型库 ---- */
.mh-inv {
  margin-top: var(--hf-s-2xl);
  padding-top: var(--hf-s-lg);
  border-top: 0.5px solid rgba(var(--accent-rgb), 0.18);
}
.mh-inv-head {
  margin-bottom: var(--hf-s-md);
}
.mh-card--app {
  border-color: rgba(var(--accent-rgb), 0.2);
}
.mh-badge--app {
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 0.5px solid rgba(var(--accent-rgb), 0.32);
}
.mh-origin {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-low);
  margin: var(--hf-s-xs) 0 0;
  word-break: break-all;
}

/* ---- INCR-571：综合分析 ---- */
.mh-analyze {
  margin-bottom: var(--hf-s-2xl);
  padding-bottom: var(--hf-s-lg);
  border-bottom: 0.5px solid rgba(var(--accent-rgb), 0.18);
}
.mh-query-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.mh-query-input {
  flex: 1;
  font-size: var(--hf-f-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 0.5px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--text-high);
  outline: none;
}
.mh-query-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}
.mh-analyze-btn {
  font-size: var(--hf-f-sm);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 0.5px solid rgba(var(--accent-rgb), 0.4);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  cursor: pointer;
}
.mh-analyze-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.mh-report {
  margin-top: var(--hf-s-lg);
}
.mh-report-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.mh-report-query {
  font-size: var(--hf-f-sm);
  color: var(--text-high);
}
.mh-report-flag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 0.5px solid rgba(var(--accent-rgb), 0.28);
}
.mh-report-flag--warn {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.35);
}
.mh-composite {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.mh-composite-num {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.mh-composite-label {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.mh-composite-note {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--accent-text-rgb), 0.85);
  margin: 0 0 var(--hf-s-sm);
}
.mh-result-group {
  margin-top: var(--hf-s-xs);
}
.mh-result-card {
  margin-bottom: var(--hf-s-sm);
}
.mh-result--none {
  opacity: 0.7;
}
.mh-enable {
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 0.5px solid rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}
.mh-enable.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
}

/* W2 第28批：实色绿徽章在浅底压浅绿卡仅 2.66:1 ⇒ 浅底加深（深底已达标，base 值守恒） */
[data-bg="light"] .mh-badge--ok {
  color: #2f6b4a;
}
</style>
