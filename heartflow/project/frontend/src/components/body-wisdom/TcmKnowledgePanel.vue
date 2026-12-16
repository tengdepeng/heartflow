<template>
  <!-- T5 中医知识库：内置 0 条，用户自备有来源的条目导入；不编造药效/处方 -->
  <section class="tkp" aria-label="中医知识库">
    <div class="hf-panel-head tkp-head">
      <span class="hf-panel-title tkp-title">📚 中医知识库</span>
      <span class="hf-panel-sub tkp-sub">本地导入 · 有来源才收录 · 不输出诊断/处方</span>
    </div>

    <div class="tkp-tabs" role="tablist">
      <button
        v-for="c in categories" :key="c"
        type="button" role="tab"
        :aria-selected="activeCategory === c ? 'true' : 'false'"
        :class="['tkp-tab', { active: activeCategory === c }]"
        @click="activeCategory = c"
      >{{ CATEGORY_LABELS[c] }}</button>
    </div>

    <div class="tkp-body">
      <p class="tkp-count">当前「{{ CATEGORY_LABELS[activeCategory] }}」{{ categoryCount }} 条 · 全库 {{ total }} 条</p>
      <template v-if="entries.length">
        <article v-for="e in entries" :key="e.id" class="tkp-item">
          <h4 class="tkp-name">{{ e.name }}</h4>
          <p class="tkp-content">{{ e.content }}</p>
          <p class="tkp-source">来源：{{ e.source }}</p>
        </article>
      </template>
      <p v-else class="tkp-empty" data-test="tkp-empty">
        暂无条目。可导入本机自备的 JSON 数据（每条须注明来源）；应用不内置、不编造药效或处方。
      </p>
    </div>

    <div class="tkp-actions">
      <button type="button" class="tkp-btn" data-test="tkp-import" @click="triggerImport">导入 JSON</button>
      <input ref="fileInput" type="file" accept=".json" style="display:none" data-test="tkp-file" @change="onImport" />
      <button v-if="total" type="button" class="tkp-btn tkp-ghost" data-test="tkp-clear" @click="onClear">清空知识库</button>
      <span v-if="feedback" class="tkp-feedback" data-test="tkp-feedback">{{ feedback }}</span>
    </div>
    <p class="tkp-disclaimer">仅收录原文摘录与出处；不构成医疗诊断、处方或治疗承诺。</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  importEntries, queryByCategory, countEntries, clearEntries,
  CATEGORY_LABELS, type TcmKbCategory,
} from '../../modules/body-wisdom/tcm-knowledge-base'

const categories: TcmKbCategory[] = ['herb', 'formula', 'medicine', 'school', 'disorder']
const activeCategory = ref<TcmKbCategory>('herb')
const fileInput = ref<HTMLInputElement | null>(null)
const feedback = ref('')
const total = ref(0)
const entries = computed(() => queryByCategory(activeCategory.value))
const categoryCount = computed(() => entries.value.length)

function refresh() { total.value = countEntries() }

onMounted(refresh)

function triggerImport() { fileInput.value?.click() }

function onImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result as string)
      const incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.entries) ? parsed.entries : null)
      if (!incoming) { feedback.value = '导入失败：JSON 需为条目数组。'; return }
      const r = importEntries(incoming)
      refresh()
      feedback.value = `导入完成：新增 ${r.added}，更新 ${r.updated}，拒绝（无来源/字段不全）${r.rejected}。`
    } catch {
      feedback.value = '导入失败：JSON 解析错误，知识库未改动。'
    }
    input.value = ''
  }
  reader.onerror = () => { feedback.value = '导入失败：文件读取错误，知识库未改动。'; input.value = '' }
  reader.readAsText(file)
}

function onClear() {
  clearEntries()
  refresh()
  feedback.value = '知识库已清空。'
}
</script>

<style scoped>
.tkp { margin: var(--hf-s-xl) 0; padding: var(--hf-s-lg); border-radius: var(--hf-r-lg); border: 1px solid rgba(var(--accent-rgb), 0.14); background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.05), transparent 70%); }
.tkp-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--hf-s-sm); }
.tkp-title { font-size: var(--hf-f-md); font-weight: 600; color: var(--text-primary); }
.tkp-sub { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.tkp-tabs { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin: var(--hf-s-md) 0; }
.tkp-tab { padding: 4px 12px; border-radius: 999px; cursor: pointer; font-size: var(--hf-f-xs); border: 1px solid rgba(var(--accent-rgb), 0.25); background: transparent; color: var(--text-secondary); }
.tkp-tab.active { color: var(--accent-text); border-color: var(--accent); }
.tkp-tab:focus-visible, .tkp-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.tkp-count { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.tkp-item { padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.06); }
.tkp-name { margin: 0 0 4px; font-size: var(--hf-f-sm); color: var(--text-primary); }
.tkp-content { margin: 0; font-size: var(--hf-f-xs); color: var(--text-primary); line-height: 1.6; }
.tkp-source { margin: 6px 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.tkp-empty { padding: var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); border: 1px dashed rgba(var(--accent-rgb), 0.25); border-radius: var(--hf-r-sm); }
.tkp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); }
.tkp-btn { padding: 5px 14px; border-radius: var(--hf-r-sm); cursor: pointer; font-size: var(--hf-f-xs); border: 1px solid rgba(var(--accent-rgb), 0.3); background: transparent; color: var(--accent-text); }
.tkp-btn.tkp-ghost { color: var(--text-secondary); }
.tkp-feedback { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.tkp-disclaimer { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary); opacity: 0.85; }
[data-bg="light"] .tkp { border-color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.16); background: linear-gradient(135deg, rgba(var(--hf-ink-azure-32-20-123-rgb), 0.04), transparent 70%); }
[data-bg="light"] .tkp-item { background: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.05); }
</style>
