<template>
  <section class="rmp-panel" aria-label="记账明细">
    <header class="hf-panel-head rmp-head">
      <span class="hf-panel-title rmp-title">📋 记账明细</span>
      <span class="hf-panel-sub rmp-sub">标签 / 账户 / 归档滤镜 · 按时间 / 金额 / 类别排序</span>
      <span class="rmp-count">{{ result.total }} 条</span>
    </header>

    <!-- 筛选条 -->
    <div class="rmp-filters">
      <input v-model="keyword" class="rmp-search" placeholder="搜索备注 / 类别 / 标签…" />
      <select v-model="tagFilter" class="rmp-tag rmp-select">
        <option value="">全部标签</option>
        <option v-for="t in tagOptions" :key="t" :value="t">{{ t }} · {{ tagCountsMap[t] }}</option>
      </select>
      <select v-model="accountFilter" class="rmp-account rmp-select">
        <option value="">全部账户</option>
        <option v-for="a in accountOpts" :key="a" :value="a">{{ accountName(a) }}</option>
      </select>
      <select v-model="sortField" class="rmp-sort rmp-select">
        <option value="at">按时间</option>
        <option value="amount">按金额</option>
        <option value="category">按类别</option>
      </select>
      <button class="rmp-order" @click="sortOrder = sortOrder === 'desc' ? 'asc' : 'desc'">
        {{ sortOrder === 'desc' ? '↓ 降序' : '↑ 升序' }}
      </button>
      <label class="rmp-archive">
        <input type="checkbox" v-model="showArchived" />
        含已归档
      </label>
    </div>

    <!-- 明细表单 -->
    <div v-if="result.records.length" class="rmp-list">
      <div v-for="r in result.records" :key="r.id" class="rmp-row" :class="{ 'rmp-row--archived': r.archived }">
        <span class="rmp-type" :class="'rmp-type--' + r.type">{{ r.type === 'income' ? '收' : '支' }}</span>
        <span class="rmp-main">
          <span class="rmp-cat">{{ catIcon(r.category) }} {{ categoryLabel(r.category) }}</span>
          <span class="rmp-desc">{{ r.description || '—' }}</span>
        </span>
        <span class="rmp-tags">
          <i v-for="t in r.tags" :key="t" class="rmp-chip">{{ t }}</i>
        </span>
        <span class="rmp-account">{{ accountName(r.account ?? 'cash') }}</span>
        <span class="rmp-amount" :class="r.type">{{ signed(r) }}</span>
        <span class="rmp-date">{{ dateLabel(r.at) }}</span>
        <button class="rmp-archive-btn" @click="toggleArchive(r.id)">{{ r.archived ? '↩ 恢复' : '🗄 归档' }}</button>
      </div>
    </div>
    <p v-else class="rmp-empty">没有符合条件的记录。</p>

    <!-- 分页 -->
    <footer v-if="result.totalPages > 1" class="rmp-pager">
      <button :disabled="page <= 1" @click="page--">‹ 上一页</button>
      <span>{{ page }} / {{ result.totalPages }}</span>
      <button :disabled="page >= result.totalPages" @click="page++">下一页 ›</button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  applyRecordFilter,
  tagCounts,
  accountOptions,
  type RecordSortField,
  type RecordSortOrder,
} from '../modules/reward/record-detail'
import { useAccounts } from '../modules/reward/accounts'
import { categoryLabelAny, categoryIconAny } from '../modules/reward/custom-category'
import type { RewardRecord } from '../modules/reward/reward-list'

const props = defineProps<{ records: RewardRecord[] }>()
const emit = defineEmits<{ (e: 'update:records', list: RewardRecord[]): void }>()

const ua = useAccounts()
const accounts = ua.accounts

const keyword = ref('')
const tagFilter = ref('')
const accountFilter = ref('')
const showArchived = ref(false)
const sortField = ref<RecordSortField>('at')
const sortOrder = ref<RecordSortOrder>('desc')
const page = ref(1)

const tagCountsMap = computed(() => tagCounts(props.records))
const tagOptions = computed(() => Object.keys(tagCountsMap.value))
const accountOpts = computed(() => {
  const fromRecords = accountOptions(props.records)
  const fromAccounts = accounts.value.map(a => a.id)
  return Array.from(new Set([...fromRecords, ...fromAccounts]))
})

const result = computed(() =>
  applyRecordFilter(props.records, {
    keyword: keyword.value,
    tag: tagFilter.value || undefined,
    account: accountFilter.value || undefined,
    showArchived: showArchived.value,
    sortField: sortField.value,
    sortOrder: sortOrder.value,
    page: page.value,
    pageSize: 12,
  }),
)

// 任何筛选条件变化都回到第一页
watch([keyword, tagFilter, accountFilter, showArchived, sortField, sortOrder], () => {
  page.value = 1
})

function toggleArchive(id: string): void {
  emit(
    'update:records',
    props.records.map(r => (r.id === id ? { ...r, archived: !r.archived } : r)),
  )
}

// 分类标签/图标由自定义分类引擎统一解析（含内置种子与用户自定义）
function categoryLabel(cat: string): string {
  return categoryLabelAny(cat)
}
function catIcon(cat: string): string {
  return categoryIconAny(cat)
}
function accountName(id: string): string {
  return accounts.value.find(a => a.id === id)?.name ?? id
}
function signed(r: RewardRecord): string {
  return (r.type === 'income' ? '+' : '−') + '¥' + fmt(r.amount)
}
function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString()
}
function dateLabel(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
</script>

<style scoped>
.rmp-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.rmp-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.rmp-title { font-weight: var(--hf-fw-semibold); }
.rmp-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }
.rmp-count { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.rmp-filters {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.rmp-search {
  flex: 1;
  min-width: 140px;
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.rmp-search::placeholder { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }
.rmp-select {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color-scheme: dark;
  cursor: pointer;
}
.rmp-order {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-183-192-168-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.rmp-archive {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  cursor: pointer;
}

.rmp-list { display: flex; flex-direction: column; }
.rmp-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xxs);
  border-bottom: 1px dashed #2c312b;
  font-size: var(--hf-f-xs);
}
.rmp-row--archived { opacity: 0.55; }
.rmp-type {
  width: 20px;
  height: 20px;
  border-radius: var(--hf-r-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  flex-shrink: 0;
}
.rmp-type--income { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rmp-type--expense { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rmp-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.rmp-cat { color: rgb(var(--hf-ink-moss-217-222-207-rgb)); font-weight: var(--hf-fw-medium); }
.rmp-desc {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  font-size: var(--hf-f-xs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rmp-tags { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.rmp-chip {
  font-style: normal;
  background: rgba(107, 159, 196, 0.16);
  color: #9cc4e0;
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  font-size: var(--hf-f-micro);
}
.rmp-account { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-xs); white-space: nowrap; }
.rmp-amount { font-weight: var(--hf-fw-semibold); white-space: nowrap; }
.rmp-amount.income { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rmp-amount.expense { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rmp-date { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); font-size: var(--hf-f-xs); white-space: nowrap; }
.rmp-archive-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  background: none;
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  cursor: pointer;
  white-space: nowrap;

  min-height: var(--hf-ctrl-mini);
}
.rmp-archive-btn:hover { border-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }

.rmp-empty { font-size: var(--hf-f-xs); color: rgba(190, 205, 180, 0.95); text-align: center; padding: var(--hf-s-md) 0; } /* W2: #6b7563 3.26 on deep green card -> same light-green as light override */
/* W2 reward A 类：深底卡灰绿字提亮（3.26 → 8.65），深底 base 不动。注意同文件 .rmp-sub 是 B 类浅底方向 */
[data-bg="light"] .rmp-empty { color: rgba(190, 205, 180, 0.95); }

.rmp-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.rmp-pager button {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
}
.rmp-pager button:disabled { opacity: 0.4; cursor: not-allowed; }
</style>