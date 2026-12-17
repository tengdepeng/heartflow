<template>
  <section class="amp-panel" aria-label="多账户">
    <header class="hf-panel-head amp-head">
      <span class="hf-panel-title amp-title">👛 多账户</span>
      <span class="hf-panel-sub amp-sub">分账本记账 · 账户间自由流转</span>
    </header>

    <div class="amp-form">
      <input v-model="form.name" class="amp-input" placeholder="账户名，如：支付宝" :maxlength="12" />
      <select v-model="form.type" class="amp-input amp-select">
        <option v-for="(label, t) in TYPE_LABEL" :key="t" :value="t">{{ label }}</option>
      </select>
      <input
        v-model.number="form.initialBalance"
        type="number" min="0" class="amp-input amp-input-num"
        placeholder="初始余额"
      />
      <button class="hf-btn hf-btn--primary hf-touch-target" :disabled="!form.name.trim()" @click="addAccount">新建</button>
    </div>

    <ul v-if="summaries.length" class="amp-list">
      <li v-for="s in summaries" :key="s.account.id" class="amp-row">
        <span class="amp-row-name">{{ s.account.icon || '💳' }} {{ s.account.name }}</span>
        <span class="amp-row-type">{{ TYPE_LABEL[s.account.type] }}</span>
        <span class="amp-row-bal" :class="s.balance < 0 ? 'neg' : 'pos'">
          ¥{{ s.balance.toLocaleString() }}
        </span>
        <button class="amp-del hf-touch-target" :title="'删除 ' + s.account.name" @click="removeAccount(s.account.id)"><UiIcon name="close" /></button>
      </li>
    </ul>
    <p v-else class="amp-empty">
      还没有账户 —— 新建一个开始分账本记账（导入账单时支付宝 / 微信账户会自动创建）
    </p>

    <div v-if="summaries.length >= 2" class="amp-sec">
      <div class="amp-sec-h">↔️ 账户间转账</div>
      <div class="amp-form amp-form-transfer">
        <select v-model="tForm.from" class="amp-input amp-select">
          <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
        </select>
        <span class="amp-arrow">→</span>
        <select v-model="tForm.to" class="amp-input amp-select">
          <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
        </select>
        <input v-model.number="tForm.amount" type="number" min="0" class="amp-input amp-input-num" placeholder="金额" />
        <button class="hf-btn amp-btn-transfer hf-touch-target" :disabled="!validTransfer" @click="doTransfer">转账</button>
      </div>
      <p v-if="tForm.from === tForm.to" class="amp-warn">转出与转入不能是同一账户</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import { useAccounts, type AccountSummary, type AccountType } from '../modules/reward/accounts'
import type { RewardRecord } from '../modules/reward/reward-list'

const props = defineProps<{ records: RewardRecord[] }>()
const emit = defineEmits<{ change: [] }>()

const TYPE_LABEL: Record<AccountType, string> = {
  cash: '现金',
  bank: '银行卡',
  savings: '储蓄',
  alipay: '支付宝',
  wechat: '微信',
  other: '其它',
}

const ua = useAccounts()
const accounts = ua.accounts
const { accountBalance, create, remove, createTransfer } = ua

// 外部(导入)可能直接写存储；records 变化时重读账户，避免本面板双实例缓存失步
watch(
  () => props.records,
  () => ua.load(),
)

const form = ref<{ name: string; type: AccountType; initialBalance: number }>({
  name: '',
  type: 'cash',
  initialBalance: 0,
})
const tForm = ref<{ from: string; to: string; amount: number }>({ from: 'cash', to: 'cash', amount: 0 })

const summaries = computed<AccountSummary[]>(() =>
  accounts.value.map(a => ({ account: a, balance: accountBalance(a.id, props.records) })),
)
const validTransfer = computed(() => {
  const { from, to, amount } = tForm.value
  return (
    from !== to &&
    amount > 0 &&
    accounts.value.some(a => a.id === from) &&
    accounts.value.some(a => a.id === to)
  )
})

function addAccount(): void {
  create({ name: form.value.name.trim(), type: form.value.type, initialBalance: form.value.initialBalance || 0 })
  form.value.name = ''
  form.value.initialBalance = 0
  emit('change')
}
function removeAccount(id: string): void {
  remove(id)
  emit('change')
}
function doTransfer(): void {
  createTransfer(tForm.value.from, tForm.value.to, tForm.value.amount, new Date().toISOString())
  tForm.value.amount = 0
  emit('change')
}
</script>

<style scoped>
.amp-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.amp-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); }
.amp-title { font-weight: var(--hf-fw-semibold); }
.amp-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.amp-form {
  display: grid;
  grid-template-columns: 1fr 96px 86px auto;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.amp-input {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
}
.amp-input-num { min-width: 70px; }
.amp-select { color-scheme: dark; }
.amp-btn {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
  color: rgb(var(--hf-ink-moss-23-26-21-rgb));
  border: none;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  cursor: pointer;
  font-weight: var(--hf-fw-semibold);
}
.amp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.amp-btn-transfer { background: var(--accent-blue); }
/* 窄屏：账目表单栅格改为单列堆叠，输入框/按钮占满，消除 +60px 溢出 */
@media (max-width: 639px) {
  .amp-form { grid-template-columns: 1fr; }
  .amp-input,
  .amp-select,
  .amp-btn { width: 100%; min-width: 0; box-sizing: border-box; }
  .amp-row { flex-wrap: wrap; }
}
.amp-list { list-style: none; padding: 0; margin: var(--hf-s-sm) 0; }
.amp-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-xxs);
  border-bottom: 1px dashed #333a33;
}
.amp-row-name { flex: 1; }
.amp-row-type { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); width: 64px; }
.amp-row-bal { font-weight: var(--hf-fw-semibold); }
.amp-row-bal.neg { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.amp-row-bal.pos { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.amp-del { background: none; border: none; color: rgb(var(--hf-ink-moss-138-154-122-rgb)); cursor: pointer; }
.amp-empty { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.amp-sec { margin-top: var(--hf-s-md); }
.amp-sec-h { margin-bottom: var(--hf-s-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-sm); }
.amp-form-transfer { grid-template-columns: 1fr auto 1fr 86px auto; }
.amp-arrow { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); align-self: center; }
.amp-warn { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); margin: var(--hf-s-xs) 0 0; }
</style>