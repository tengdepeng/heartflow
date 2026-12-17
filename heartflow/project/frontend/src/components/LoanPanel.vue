<template>
  <section class="lnp-panel" aria-label="借贷往来">
    <header class="hf-panel-head lnp-head">
      <span class="hf-panel-title lnp-title">⭕ 借贷往来</span>
      <span class="hf-panel-sub lnp-sub">借出借入记录 · 还款/收债状态 · 应收应付净额</span>
    </header>

    <!-- 应收应付净额 -->
    <div class="lnp-summary">
      <div class="lnp-sum-item">
        <span class="lnp-sum-label">应收</span>
        <span class="lnp-sum-val lnp-sum-val--lend">¥{{ sum.receivable }}</span>
      </div>
      <div class="lnp-sum-item">
        <span class="lnp-sum-label">应付</span>
        <span class="lnp-sum-val lnp-sum-val--borrow">¥{{ sum.payable }}</span>
      </div>
      <div class="lnp-sum-item">
        <span class="lnp-sum-label">净额</span>
        <span class="lnp-sum-val" :class="sum.net >= 0 ? 'lnp-sum-val--lend' : 'lnp-sum-val--borrow'">¥{{ sum.net }}</span>
      </div>
      <div v-if="sum.overdueLendCount || sum.overdueBorrowCount" class="lnp-sum-overdue">
        <span v-if="sum.overdueLendCount" class="lnp-overdue-tag">⚠ 待收 {{ sum.overdueLendCount }}</span>
        <span v-if="sum.overdueBorrowCount" class="lnp-overdue-tag">⚠ 待还 {{ sum.overdueBorrowCount }}</span>
      </div>
    </div>

    <!-- 方向页签 -->
    <div class="lnp-tabs">
      <button :class="['lnp-tab', { active: dir === 'lend' }]" @click="dir = 'lend'">📤 借出</button>
      <button :class="['lnp-tab', { active: dir === 'borrow' }]" @click="dir = 'borrow'">📥 借入</button>
    </div>

    <!-- 记录列表 -->
    <div class="lnp-list">
      <div v-for="l in visible" :key="l.id" class="lnp-row" :class="{ settled: loanStatus(l) === 'settled' }">
        <div class="lnp-row-main">
          <span class="lnp-cp">{{ l.counterparty }}</span>
          <span class="lnp-amt">¥{{ l.amount }}</span>
          <span class="lnp-rem" :class="{ zero: remaining(l) <= 0 }">剩 ¥{{ remaining(l) }}</span>
          <span v-if="l.dueAt" class="lnp-due" :class="{ overdue: overdueDays(l, today) > 0 }">
            {{ l.dueAt }}{{ overdueDays(l, today) > 0 ? ` 逾期${overdueDays(l, today)}天` : '' }}
          </span>
          <span v-if="l.note" class="lnp-note">{{ l.note }}</span>
          <span class="hf-panel-status lnp-badge" :class="'lnp-badge--' + loanStatus(l)">
            {{ loanStatus(l) === 'settled' ? '已结清' : '未结清' }}
          </span>
        </div>
        <div class="lnp-row-ops">
          <button v-if="loanStatus(l) === 'outstanding'" class="hf-btn hf-btn--ghost" @click="toggleSettle(l.id)">💱 结算</button>
          <button class="lnp-del" :title="'删除' + l.counterparty" @click="emit('remove', l.id)"><UiIcon name="close" /></button>
        </div>

        <!-- 结算（还款/收债）内联表单 -->
        <div v-if="settleFor === l.id" class="lnp-settle">
          <input v-model.number="settleAmount" type="number" min="0" step="0.01" placeholder="金额" class="lnp-input lnp-input--num" />
          <input v-model="settleDate" type="date" class="lnp-input lnp-input--date" :title="'结算日期（留空今天）'" />
          <input v-model="settleNote" class="lnp-input" placeholder="备注(可空)" />
          <button class="hf-btn hf-btn--primary" :disabled="!(settleAmount > 0)" @click="doSettle(l.id)">✓ 记一笔</button>
        </div>
      </div>
      <p v-if="!visible.length" class="lnp-empty">暂无{{ dir === 'lend' ? '借出' : '借入' }}记录，可在下方新建。</p>
    </div>

    <!-- 新增往来 -->
    <form class="lnp-form" @submit.prevent="submit">
      <div class="lnp-form-grid">
        <select v-model="form.direction" class="lnp-input lnp-select">
          <option value="lend">📤 借出</option>
          <option value="borrow">📥 借入</option>
        </select>
        <input v-model="form.counterparty" class="lnp-input" placeholder="对方（人/机构）" required />
        <input v-model.number="form.amount" type="number" min="0" step="0.01" class="lnp-input lnp-input--num" placeholder="金额" required />
      </div>
      <div class="lnp-form-grid">
        <select v-model="form.account" class="lnp-input lnp-select">
          <option value="">账户（默认现金）</option>
          <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.icon ? a.icon + ' ' : '' }}{{ a.name }}</option>
        </select>
        <input v-model="form.createdAt" type="date" class="lnp-input lnp-input--date" :title="'发生日期（留空记今天）'" />
        <input v-model="form.dueAt" type="date" class="lnp-input lnp-input--date" :title="'应还/应收日（可空）'" />
      </div>
      <div class="lnp-form-actions">
        <input v-model="form.note" class="lnp-input" placeholder="备注（可空）" />
        <button class="hf-btn hf-btn--primary" :disabled="!formValid">➕ 记一笔</button>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive, ref } from 'vue'
import {
  loanStatus,
  netSummary,
  overdueDays,
  remaining,
  type LoanDirection,
  type LoanRecord,
} from '../modules/reward/loan'
import type { Account } from '../modules/reward/accounts'

const props = defineProps<{
  records: LoanRecord[]
  accounts: Account[]
  /** 基准日期（缺省本地今天），便于测试注入 */
  today?: string
}>()

const emit = defineEmits<{
  (e: 'create', data: Omit<LoanRecord, 'id' | 'settlements'>): void
  (e: 'settle', payload: { id: string; amount: number; at: string; note?: string }): void
  (e: 'remove', id: string): void
}>()

function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const today = computed(() => props.today || localToday())

const dir = ref<LoanDirection>('lend')
const sum = computed(() => netSummary(props.records, today.value))
const visible = computed(() => props.records.filter(l => l.direction === dir.value))

// ---- 新增 ----
const form = reactive({
  direction: 'lend' as LoanDirection,
  counterparty: '',
  amount: 0,
  account: '',
  createdAt: '',
  dueAt: '',
  note: '',
})
const formValid = computed(() => form.counterparty.trim().length > 0 && form.amount > 0)

function submit(): void {
  if (!formValid.value) return
  emit('create', {
    direction: form.direction,
    counterparty: form.counterparty.trim(),
    amount: form.amount,
    account: form.account || undefined,
    createdAt: form.createdAt || today.value,
    dueAt: form.dueAt || undefined,
    note: form.note.trim() || undefined,
  })
  form.counterparty = ''
  form.amount = 0
  form.dueAt = ''
  form.note = ''
}

// ---- 结算 ----
const settleFor = ref<string | null>(null)
const settleAmount = ref(0)
const settleDate = ref('')
const settleNote = ref('')

function toggleSettle(id: string): void {
  if (settleFor.value === id) {
    settleFor.value = null
    return
  }
  settleFor.value = id
  const loan = props.records.find(l => l.id === id)
  settleAmount.value = loan ? remaining(loan) : 0
  settleDate.value = ''
  settleNote.value = ''
}

function doSettle(id: string): void {
  if (!(settleAmount.value > 0)) return
  emit('settle', {
    id,
    amount: settleAmount.value,
    at: settleDate.value || today.value,
    note: settleNote.value.trim() || undefined,
  })
  settleFor.value = null
  settleAmount.value = 0
  settleDate.value = ''
  settleNote.value = ''
}
</script>

<style scoped>
.lnp-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.lnp-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.lnp-title { font-weight: var(--hf-fw-semibold); }
.lnp-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }

.lnp-summary { display: flex; gap: var(--hf-s-md); align-items: center; flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.lnp-sum-item { display: flex; align-items: baseline; gap: var(--hf-s-xs); }
.lnp-sum-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.lnp-sum-val { font-weight: var(--hf-fw-bold); font-size: var(--hf-f-base); }
.lnp-sum-val--lend { color: var(--warning); }
.lnp-sum-val--borrow { color: var(--accent-text); }
[data-bg="light"] .lnp-sum-val--borrow { color: color-mix(in srgb, var(--accent) 35%, white); }
.lnp-sum-overdue { display: flex; gap: var(--hf-s-xs); margin-left: auto; }
.lnp-overdue-tag {
  font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); border: 1px solid #7a4538; border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-xs);
}

.lnp-tabs { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.lnp-tab {
  background: transparent; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); color: rgb(var(--hf-ink-moss-183-192-168-rgb));
  border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); cursor: pointer; font-size: var(--hf-f-xs);
}
.lnp-tab.active { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-weight: var(--hf-fw-semibold); }

.lnp-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.lnp-row {
  display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs); border-bottom: 1px dashed #2c312b; flex-wrap: wrap;
}
.lnp-row.settled { opacity: 0.55; }
.lnp-row-main { display: flex; align-items: center; gap: var(--hf-s-sm); flex: 1; min-width: 0; flex-wrap: wrap; }
.lnp-cp { font-weight: var(--hf-fw-semibold); }
.lnp-amt { color: var(--warning); font-weight: var(--hf-fw-semibold); }
.lnp-rem { color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.lnp-rem.zero { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); text-decoration: line-through; }
.lnp-due { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-xs); }
.lnp-due.overdue { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); font-weight: var(--hf-fw-semibold); }
.lnp-note { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); font-size: var(--hf-f-xs); }
.lnp-badge { font-size: var(--hf-f-micro); border-radius: var(--hf-r-xs); padding: 0 var(--hf-s-xs); }
.lnp-badge--outstanding { color: var(--warning); border: 1px solid #7a6a2a; }
.lnp-badge--settled { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); }

.lnp-row-ops { display: flex; align-items: center; gap: var(--hf-s-xs); }
.lnp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); cursor: pointer; font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.lnp-btn--ghost { background: transparent; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.lnp-btn--primary { padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); }
.lnp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.lnp-del { background: none; border: none; color: rgb(var(--hf-ink-moss-107-117-99-rgb)); cursor: pointer; font-size: var(--hf-f-sm); }
.lnp-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.lnp-settle {
  display: flex; gap: var(--hf-s-xs); align-items: center; width: 100%;
  background: #1a1a1a; border: 1px solid #3a4434; border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-top: var(--hf-s-xs);
}
.lnp-empty { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.lnp-form { border-top: 1px solid #2c312b; padding-top: var(--hf-s-sm); }
.lnp-form-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-xs); margin-bottom: var(--hf-s-xs); }
@media (max-width: 639px) { .lnp-form-grid { grid-template-columns: 1fr; } }
.lnp-form-actions { display: flex; gap: var(--hf-s-xs); align-items: center; }
.lnp-form-actions .lnp-input { flex: 1; }
.lnp-input, .lnp-select {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); min-width: 0;
}
.lnp-select { color-scheme: dark; }
.lnp-input--num { text-align: right; }
</style>
