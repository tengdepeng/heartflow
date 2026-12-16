<template>
  <section class="imp-panel" aria-label="导入账单">
    <header class="hf-panel-head imp-head">
      <span class="hf-panel-title imp-title">📥 导入账单</span>
      <span class="hf-panel-sub imp-sub">支持支付宝 / 微信 / 银联官方账单 CSV，导入前可预览去重结果</span>
    </header>

    <div class="imp-controls">
      <label class="imp-file">
        <input type="file" accept=".csv,.txt" @change="onFile" />
        选择账单文件
      </label>
      <span v-if="source" class="imp-src" :class="'imp-src--' + source">
        {{ srcLabel(source) }}
      </span>
      <span v-if="preview.length" class="imp-count">预览 {{ preview.length }} 条</span>
    </div>

    <p v-if="error" class="imp-error">{{ error }}</p>

    <div v-if="preview.length" class="imp-list">
      <div v-for="(r, i) in preview" :key="i" class="imp-row">
        <span class="imp-type" :class="r.type">{{ r.type === 'income' ? '收' : '支' }}</span>
        <span class="imp-main">
          <b>¥{{ r.amount.toLocaleString() }} · {{ r.note || r.category }}</b>
          <span class="imp-meta">{{ dayOf(r.at) }} · {{ r.category }}</span>
        </span>
      </div>
    </div>

    <div v-if="preview.length" class="imp-actions">
      <button class="hf-btn" @click="confirm">确认导入 {{ preview.length }} 条</button>
      <button class="hf-btn hf-btn--ghost" @click="preview = []">清空</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { getLocalDateKey } from '../utils/time'
import { ref } from 'vue'
import {
  detectSource,
  parseCsv,
  mapAlipay,
  mapWechat,
  mapUnionpay,
  type ImportRow,
  type ImportSource,
} from '../modules/reward/importer'

/** 本地日历日（dayOf）：UTC 串切日会把凌晨记录归到前一天 */
function dayOf(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

const emit = defineEmits<{ (e: 'import:records', rows: ImportRow[], source: ImportSource): void }>()

const source = ref<ImportSource>('unknown')
const preview = ref<ImportRow[]>([])
const error = ref('')

const SOURCE_LABEL: Record<ImportSource, string> = {
  alipay: '支付宝账单',
  wechat: '微信账单',
  unionpay: '银联账单',
  unknown: '未知来源',
}
function srcLabel(s: ImportSource): string {
  return SOURCE_LABEL[s]
}

async function onFile(e: Event): Promise<void> {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const text = await file.text()
  const src = detectSource(text.split('\n')[0])
  source.value = src
  if (src === 'unknown') {
    error.value = '未能识别该文件来源（支持支付宝 / 微信 / 银联官方账单 CSV）'
    preview.value = []
    return
  }
  error.value = ''
  const rows = parseCsv(text)
  const mapped = rows
    .map(r =>
      src === 'alipay' ? mapAlipay(r) : src === 'wechat' ? mapWechat(r) : mapUnionpay(r),
    )
    .filter(Boolean) as ImportRow[]
  preview.value = mapped
  ;(e.target as HTMLInputElement).value = ''
}

function confirm(): void {
  if (!preview.value.length) return
  emit('import:records', preview.value, source.value)
  preview.value = []
}
</script>

<style scoped>
.imp-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.imp-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.imp-title { font-weight: var(--hf-fw-semibold); }
.imp-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }

.imp-controls { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.imp-file {
  background: var(--accent-blue);
  color: #0c1216;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  font-weight: var(--hf-fw-semibold);
  font-size: var(--hf-f-sm);
}
.imp-file input { display: none; }
.imp-src { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.imp-src--alipay { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.imp-src--wechat { color: var(--accent-text); }
[data-bg="light"] .imp-src--wechat { color: color-mix(in srgb, var(--accent) 35%, white); }
.imp-src--unionpay { color: rgb(var(--hf-ink-warm-224-169-109-rgb)); }
.imp-count { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.imp-error { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); font-size: var(--hf-f-xs); margin-bottom: var(--hf-s-sm); }

.imp-list { display: flex; flex-direction: column; max-height: 180px; overflow: auto; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.imp-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-xxs); border-bottom: 1px dashed #2c312b; }
.imp-type { width: 20px; height: 20px; border-radius: var(--hf-r-xs); display: inline-flex; align-items: center; justify-content: center; font-size: var(--hf-f-xs); flex-shrink: 0; }
.imp-type.income { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.imp-type.expense { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.imp-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.imp-meta { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); font-size: var(--hf-f-xs); }

.imp-actions { display: flex; gap: var(--hf-s-sm); }
.imp-btn { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); cursor: pointer; font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-xs); }
.imp-btn--ghost { background: transparent; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
</style>