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
</script>

<template>
  <div class="math-hall">
    <!-- 规格 112 模型全集目录（INCR-566/569） -->
    <div class="mh-catalog">
    <header class="mh-header">
      <div class="mh-title-row">
        <span class="mh-title">数学殿堂</span>
        <span class="mh-subtitle">{{ total }} 模型全集 · 本地纯参考</span>
      </div>
      <p class="mh-intro">
        规格中全部 112 个数学模型的目录，已落地的以呈现式收进对应房间（可跳转）。
        原按规格模块级禁令标记的 39 项，已依弹性宪法<b>第4条「只呈现不评判」</b>重新界定为
        <b>呈现式口径并全部解锁</b>——只要只呈现、不评判、不建议、不替你优化，即合宪。
        内核级<b>第1条本地私有</b>、<b>第2条超级自定义</b>不可撼动，112 项无一违反。
      </p>
      <p class="mh-intro mh-intro--clause">
        带宪法依据 {{ clauseCount }} 条 · 已落地 {{ statusCounts.implemented }} 条 · 可呈现待数据底座 {{ statusCounts.reference }} 条
      </p>
    </header>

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
            class="mh-badge mh-badge--ok"
            @click="openRoom(m.room)"
          >
            {{ STATUS_LABEL.implemented }} · 进房间 ↗
          </button>
          <span v-else-if="m.status === 'redline'" class="mh-badge mh-badge--danger">
            {{ STATUS_LABEL.redline }}
          </span>
          <span v-else class="mh-badge mh-badge--ref">{{ STATUS_LABEL.reference }}</span>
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
          <span class="mh-title">本应用模型库</span>
          <span class="mh-subtitle">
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
              class="mh-badge mh-badge--ok"
              @click="openRoom(m.room)"
            >
              {{ SOURCE_LABEL[m.source] }} · 进房间 ↗
            </button>
            <span
              v-else
              class="mh-badge"
              :class="m.source === 'app' ? 'mh-badge--app' : 'mh-badge--ref'"
            >
              {{ SOURCE_LABEL[m.source] }}
            </span>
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
  </div>
</template>

<style scoped>
.math-hall {
  max-width: 560px;
  margin: 0 auto;
  padding: 16px 16px 32px;
}

.mh-header {
  margin-bottom: 14px;
}
.mh-title-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.mh-title {
  font-size: 18px;
  font-weight: 500;
  color: var(--text-high);
  letter-spacing: 0.5px;
}
.mh-subtitle {
  font-size: 11px;
  color: var(--text-low);
}
.mh-intro {
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-low);
  margin: 6px 0 0;
}

.mh-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 16px;
}
.mh-chip {
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 0.5px solid rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
}
.mh-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.5);
  color: var(--text-high);
}
.mh-chip.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent);
  border-color: rgba(var(--accent-rgb), 0.4);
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
  margin-bottom: 18px;
}
.mh-group-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 10px;
}
.mh-group-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-high);
  letter-spacing: 0.5px;
}
.mh-group-count {
  font-size: 11px;
  color: var(--text-low);
}

.mh-card {
  background: var(--bg-card);
  border: 0.5px solid rgba(var(--accent-rgb), 0.12);
  border-radius: 12px;
  padding: 13px 15px;
  margin-bottom: 9px;
}
.mh-card--implemented {
  cursor: default;
}
.mh-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.mh-id {
  flex: 0 0 auto;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.08);
  border-radius: 6px;
  padding: 1px 7px;
}
.mh-name {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-high);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mh-badge {
  flex: 0 0 auto;
  font-size: 11px;
  border-radius: 6px;
  padding: 2px 8px;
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
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.06);
  border-radius: 6px;
  padding: 7px 9px;
  word-break: break-word;
}
.mh-note {
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-low);
  margin: 7px 0 0;
}
.mh-intro--clause {
  margin-top: 4px;
  color: rgba(var(--accent-rgb), 0.5);
}
.mh-clause {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.62);
}
.mh-clause-tag {
  flex: 0 0 auto;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.10);
  border: 0.5px solid rgba(var(--accent-rgb), 0.28);
}
.mh-present {
  font-size: 11px;
  line-height: 1.6;
  color: rgba(var(--accent-rgb), 0.5);
  margin: 5px 0 0;
}

/* ---- INCR-570：本应用模型库 ---- */
.mh-inv {
  margin-top: 26px;
  padding-top: 18px;
  border-top: 0.5px solid rgba(var(--accent-rgb), 0.18);
}
.mh-inv-head {
  margin-bottom: 12px;
}
.mh-card--app {
  border-color: rgba(var(--accent-rgb), 0.2);
}
.mh-badge--app {
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.1);
  border: 0.5px solid rgba(var(--accent-rgb), 0.32);
}
.mh-origin {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--text-low);
  margin: 6px 0 0;
  word-break: break-all;
}
</style>
