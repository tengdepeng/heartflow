<template>
  <section class="ce-panel" aria-label="日历导出">
    <div class="hf-panel-head ce-panel-head">
      <span class="hf-panel-title ce-panel-title">📅 日历导出</span>
      <span class="hf-panel-sub ce-panel-sub">导出锚点为 ICS / JSON · 本地生成</span>
    </div>

    <div class="ce-block">
      <span class="ce-block-label">导出设置</span>
      <div class="ce-row">
        <select v-model="format" class="ce-select">
          <option value="ics">ICS（日历订阅）</option>
          <option value="json">JSON（数据备份）</option>
        </select>
        <input v-model="startDate" type="date" class="ce-input" />
        <span class="ce-sep">→</span>
        <input v-model="endDate" type="date" class="ce-input" />
      </div>
      <div class="ce-row">
        <button class="hf-btn hf-btn--primary" :disabled="!exportableCount" @click="doExport">
          导出 {{ exportableCount }} 个锚点
        </button>
        <span class="ce-hint">按目标日期筛选</span>
      </div>
    </div>

    <!-- 导出结果 -->
    <div v-if="result" class="ce-block">
      <span class="ce-block-label">导出结果 · {{ result.filename }}</span>
      <div class="ce-result-meta">
        <span class="ce-meta-item">格式 {{ result.format.toUpperCase() }}</span>
        <span class="ce-meta-item">{{ result.anchorCount }} 个事件</span>
        <span class="ce-meta-item">{{ sizeLabel }}</span>
      </div>
      <pre class="ce-preview">{{ result.content.slice(0, 600) }}{{ result.content.length > 600 ? '…' : '' }}</pre>
      <div class="ce-row">
        <button class="hf-btn" @click="copyResult">复制内容</button>
        <button class="hf-btn" @click="downloadResult">下载文件</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCalendarExport } from '../modules/anchor/celebration'
import type { Anchor } from '../modules/anchor/types'

const props = defineProps<{ anchors: Anchor[] }>()

const calendar = useCalendarExport()

const format = ref<'ics' | 'json'>('ics')
const startDate = ref('')
const endDate = ref('')
const result = ref(calendar.exportResult.value)

const exportableCount = computed(() =>
  props.anchors.filter(a => a.targetDate).length,
)

const sizeLabel = computed(() => {
  if (!result.value) return ''
  const kb = result.value.content.length / 1024
  return kb < 1 ? `${Math.round(result.value.content.length)} B` : `${kb.toFixed(1)} KB`
})

function doExport() {
  const anchors = props.anchors
  if (startDate.value && endDate.value) {
    result.value = calendar.exportByDateRange(anchors, startDate.value, endDate.value, format.value)
  } else if (format.value === 'ics') {
    result.value = calendar.exportAsICS(anchors)
  } else {
    result.value = calendar.exportAsJSON(anchors)
  }
}

async function copyResult() {
  if (!result.value) return
  try {
    await navigator.clipboard.writeText(result.value.content)
  } catch {
    // 剪贴板不可用时静默
  }
}

function downloadResult() {
  if (!result.value) return
  const blob = new Blob([result.value.content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = result.value.filename
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.ce-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.ce-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ce-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.ce-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-ce-panel-sub-fg, #8a97ad);
}
.ce-block { margin-bottom: var(--hf-s-md); }
.ce-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--w2-ce-block-label-fg, #8a97ad);
  margin-bottom: var(--hf-s-sm);
}
.ce-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ce-select,
.ce-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.ce-sep {
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  font-size: var(--hf-f-xs);
}
.ce-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ce-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.ce-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ce-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
.ce-result-meta {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.ce-meta-item {
  font-size: var(--hf-f-xs);
  color: #9fc4e8;
}
.ce-preview {
  background: rgba(20, 26, 38, 0.6);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  max-height: 180px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  margin: 0 0 var(--hf-s-sm);
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .ce-panel-sub { --w2-ce-panel-sub-fg: #4a5a8c; }
[data-bg="light"] .ce-block-label { --w2-ce-block-label-fg: #4a5a8c; }
[data-bg="light"] .ce-hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 灰 #7a8a9a 浅底 3.28→8.19 */
</style>
