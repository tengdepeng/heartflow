<template>
  <section class="qep-panel" aria-label="自然语言快速记账">
    <header class="hf-panel-head qep-head">
      <span class="hf-panel-title qep-title">⚡ 快速记账</span>
      <span class="hf-panel-sub qep-sub">一段话智能解析 · 金额 / 类别 / 账户 / 日期 / 备注，回车即入账</span>
    </header>

    <textarea
      v-model="raw"
      class="qep-input"
      rows="2"
      placeholder="例：昨天用支付宝买咖啡25 / 工资入账8000 / 8月5日交房租1万5"
      @keydown.enter.exact.prevent="commit"
    />

    <!-- 解析预览 -->
    <div v-if="draft.amount > 0" class="qep-preview">
      <div class="qep-row">
        <span class="qep-chip" :class="'qep-chip--' + draft.type">
          {{ draft.type === 'income' ? '📥 收入' : '📤 支出' }}
        </span>
        <span class="qep-amount" :class="'qep-amount--' + draft.type">{{ draft.type === 'income' ? '+' : '-' }}{{ draft.amount }}</span>
        <span class="qep-meta">
          <span class="qep-cat" :style="{ color: draftMeta.color }">{{ draftMeta.icon }} {{ draftMeta.label }}</span>
          <span class="qep-acc">{{ accountName }}</span>
          <span class="qep-date">{{ draft.date }}</span>
        </span>
      </div>
      <div class="qep-row qep-row--desc" v-if="draft.description">
        <span class="qep-desc">{{ draft.description }}</span>
        <span class="qep-conf">置信度 {{ Math.round(draft.confidence * 100) }}%</span>
      </div>
      <div class="qep-row qep-row--issues" v-if="draft.issues.length">
        <span v-for="(issue, i) in draft.issues" :key="i" class="qep-issue">⚠ {{ issue }}</span>
      </div>
      <button class="hf-btn hf-btn--primary" type="button" @click="commit">✓ 一键入账</button>
    </div>
    <p v-else-if="raw.trim()" class="qep-wait">输入包含金额后即解析…</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { parseQuickEntry, type QuickEntryDraft } from '../modules/reward/nlp-entry'
import { resolveMetaAny, type CustomCategory } from '../modules/reward/custom-category'
import type { Account } from '../modules/reward/accounts'

const props = defineProps<{
  categories: CustomCategory[]
  accounts: Account[]
}>()

const emit = defineEmits<{
  (e: 'commit', draft: QuickEntryDraft): void
}>()

const raw = ref('')

const draft = computed(() => parseQuickEntry(raw.value, {
  categories: props.categories,
  accounts: props.accounts,
}))

const draftMeta = computed(() => resolveMetaAny(props.categories, draft.value.category))

const accountName = computed(() => {
  const hit = props.accounts.find(a => a.id === draft.value.account)
  if (hit?.name) return hit.name
  const builtin: Record<string, string> = { cash: '现金', bank: '银行卡', savings: '储蓄', alipay: '支付宝', wechat: '微信' }
  return builtin[draft.value.account] ?? draft.value.account
})

function commit(): void {
  if (draft.value.amount <= 0) return
  emit('commit', draft.value)
  raw.value = ''
}
</script>

<style scoped>
.qep-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.qep-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.qep-title { font-weight: var(--hf-fw-semibold); }
.qep-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }

.qep-input {
  width: 100%;
  box-sizing: border-box;
  resize: none;
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-sm) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  line-height: 1.6;
}
.qep-input:focus { outline: none; border-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.qep-input::placeholder { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }

.qep-wait { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-107-117-99-rgb)); margin: var(--hf-s-sm) 0 0; }

.qep-preview {
  margin-top: var(--hf-s-sm);
  border-top: 1px dashed #2c312b;
  padding-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.qep-row { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.qep-chip {
  font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold);
  border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-sm);
}
.qep-chip--income { background: rgba(128, 192, 128, 0.12); color: #80c080; }
.qep-chip--expense { background: rgba(192, 128, 128, 0.12); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.qep-amount { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); }
.qep-amount--income { color: #80c080; }
.qep-amount--expense { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.qep-meta { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); flex: 1; flex-wrap: wrap; }
.qep-cat { font-weight: var(--hf-fw-semibold); }
.qep-acc, .qep-date { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }
.qep-row--desc { justify-content: space-between; }
.qep-desc { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.qep-conf { font-size: var(--hf-f-xs); color: var(--warning); }
.qep-row--issues { gap: var(--hf-s-sm); }
.qep-issue { font-size: var(--hf-f-xs); color: var(--warning); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08); border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); }
.qep-btn { border: none; border-radius: var(--hf-r-sm); cursor: pointer; font-family: inherit; font-weight: var(--hf-fw-semibold); }
.qep-btn--primary {
  align-self: flex-start;
  background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb));
  padding: var(--hf-s-xs) var(--hf-s-lg); font-size: var(--hf-f-xs);
}
.qep-btn--primary:hover { background: var(--accent); }
</style>
