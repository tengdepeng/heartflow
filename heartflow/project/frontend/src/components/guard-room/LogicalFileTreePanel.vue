<template>
  <div class="lft" data-test="file-tree-panel">
    <label class="lft-toggle">
      <input type="checkbox" data-test="file-tree-toggle" :checked="enabled" @change="onToggle" />
      逻辑文件树 / 目录浏览（默认关）
    </label>
    <p v-if="!enabled" class="lft-hint">默认关闭。开启后按「模块 → 条目类型 → 条目」浏览 Heartflow 自有产物，不访问外部文件系统。</p>
    <template v-else>
      <p class="lft-hint">仅本地 KV / 媒体 / 导出产物 · 共 {{ totalEntries }} 条 / {{ formatBytes(totalSize) }} · 零联网</p>
      <div class="lft-bar">
        <input v-model="query" class="lft-search" placeholder="筛选模块 / 类型 / 键名" data-test="file-tree-search" />
        <button class="lft-btn" data-test="file-tree-expand" @click="allExpanded = !allExpanded">{{ allExpanded ? '全部收起' : '全部展开' }}</button>
      </div>

      <div class="lft-tree" data-test="file-tree-root">
        <div v-for="mod in visibleTree" :key="mod.id" class="lft-mod">
          <div class="lft-row lft-row--mod">
            <input type="checkbox" :checked="isNodeChecked(mod)" @change="toggleNode(mod)" :data-test="`lft-mod-${mod.id}`" />
            <button class="lft-caret" @click="toggleExpand(mod.id)">{{ expanded.has(mod.id) ? '▾' : '▸' }}</button>
            <span class="lft-name">{{ mod.label }}</span>
            <span class="lft-meta">{{ mod.count }} 项 · {{ formatBytes(mod.size) }}</span>
          </div>
          <template v-if="expanded.has(mod.id) || query.trim()">
            <div v-for="type in mod.children" :key="type.id" class="lft-type">
              <div class="lft-row lft-row--type">
                <input type="checkbox" :checked="isNodeChecked(type)" @change="toggleNode(type)" />
                <button class="lft-caret" @click="toggleExpand(type.id)">{{ expanded.has(type.id) ? '▾' : '▸' }}</button>
                <span class="lft-name">📁 {{ type.label }}</span>
                <span class="lft-meta">{{ type.count }} 项 · {{ formatBytes(type.size) }}</span>
              </div>
              <div v-if="expanded.has(type.id) || query.trim()">
                <div v-for="leaf in type.children" :key="leaf.id" class="lft-row lft-row--leaf">
                  <input type="checkbox" :checked="isNodeChecked(leaf)" @change="toggleNode(leaf)" />
                  <span class="lft-name">{{ leaf.label }}</span>
                  <span class="lft-tag">{{ leaf.category }}</span>
                  <span class="lft-meta">{{ formatBytes(leaf.size) }}</span>
                </div>
              </div>
            </div>
          </template>
        </div>
        <p v-if="!visibleTree.length" class="lft-hint">暂无匹配的本地产物</p>
      </div>

      <div class="lft-actions">
        <button class="lft-btn" :disabled="!selected.size" data-test="file-tree-export" @click="onExport">导出选中 ({{ selected.size }})</button>
        <button class="lft-btn lft-btn--danger" :disabled="!selected.size" data-test="file-tree-delete" @click="confirmDelete = true">删除选中 ({{ selected.size }})</button>
      </div>

      <!-- 二次确认：删除不可逆 -->
      <div v-if="confirmDelete" class="lft-confirm" role="dialog" aria-modal="true" data-test="file-tree-confirm">
        <p>确定删除选中的 {{ selected.size }} 个本地条目？此操作不可撤销。</p>
        <button class="lft-btn lft-btn--danger" data-test="file-tree-confirm-yes" @click="doDelete">确认删除</button>
        <button class="lft-btn" @click="confirmDelete = false">取消</button>
      </div>
      <p v-if="message" class="lft-msg" data-test="file-tree-message">{{ message }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import {
  buildLogicalFileTree,
  collectLeafKeys,
  deleteLogicalKeys,
  exportLogicalKeys,
  filterFileTree,
  formatBytes,
  readLocalLogicalEntries,
  type IFileTreeNode,
} from '../../modules/guard/logical-file-tree'
import { getLocalDateKey } from '../../utils/time'

const ENABLE_KEY = 'hf:guard:file_tree_enabled'
const enabled = ref<boolean>(storage.getKV<boolean>(ENABLE_KEY, false) === true)
const query = ref('')
const allExpanded = ref(false)
const expanded = ref<Set<string>>(new Set())
const selected = ref<Set<string>>(new Set())
const confirmDelete = ref(false)
const message = ref('')
const entries = ref(readLocalLogicalEntries())

const tree = computed(() => buildLogicalFileTree(entries.value))
const visibleTree = computed(() => filterFileTree(tree.value, query.value))
const totalEntries = computed(() => entries.value.length)
const totalSize = computed(() => entries.value.reduce((s, e) => s + e.size, 0))

function refresh(): void {
  entries.value = readLocalLogicalEntries()
  selected.value = new Set([...selected.value].filter(k => entries.value.some(e => e.key === k)))
}

function onToggle(e: Event): void {
  enabled.value = (e.target as HTMLInputElement).checked
  storage.setKV(ENABLE_KEY, enabled.value)
  if (enabled.value) refresh()
}

function toggleExpand(id: string): void {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}

function isNodeChecked(node: IFileTreeNode): boolean {
  const keys = collectLeafKeys(node)
  return keys.length > 0 && keys.every(k => selected.value.has(k))
}

function toggleNode(node: IFileTreeNode): void {
  const keys = collectLeafKeys(node)
  const next = new Set(selected.value)
  const all = keys.every(k => next.has(k))
  for (const k of keys) {
    if (all) next.delete(k)
    else next.add(k)
  }
  selected.value = next
}

function onExport(): void {
  const keys = [...selected.value]
  if (!keys.length) return
  exportLogicalKeys(keys, `heartflow-tree-${getLocalDateKey()}.json`)
  message.value = `已导出 ${keys.length} 个条目为本地 JSON`
}

function doDelete(): void {
  const keys = [...selected.value]
  const removed = deleteLogicalKeys(keys)
  confirmDelete.value = false
  refresh()
  message.value = `已删除 ${removed} 个本地条目`
}
</script>

<style scoped>
.lft { margin-top: var(--hf-s-md); }
.lft-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.lft-toggle input { accent-color: var(--accent, #7dd3c0); }
.lft-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.lft-bar { display: flex; gap: var(--hf-s-xs); margin: 8px 0; }
.lft-search { flex: 1; min-width: 0; padding: 5px 8px; border-radius: var(--hf-r-sm, 6px); border: 1px solid rgba(140, 160, 190, 0.25); background: transparent; color: inherit; font-size: 0.76rem; }
.lft-btn { padding: 4px 10px; border-radius: var(--hf-r-sm, 6px); border: 1px solid rgba(140, 160, 190, 0.28); background: rgba(120, 150, 200, 0.12); color: inherit; font-size: 0.74rem; cursor: pointer; }
.lft-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.lft-btn--danger { border-color: rgba(196, 106, 90, 0.5); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.lft-tree { max-height: 280px; overflow-y: auto; border: 1px solid rgba(140, 160, 190, 0.18); border-radius: var(--hf-r-sm, 6px); padding: 6px; }
.lft-row { display: flex; align-items: center; gap: 6px; padding: 3px 4px; font-size: 0.74rem; }
.lft-row--mod { font-weight: 600; }
.lft-row--type { padding-left: 18px; }
.lft-row--leaf { padding-left: 36px; opacity: 0.9; }
.lft-caret { border: none; background: transparent; color: inherit; cursor: pointer; padding: 0 2px; }
.lft-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lft-meta { font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); white-space: nowrap; }
.lft-tag { font-size: 0.66rem; padding: 1px 5px; border-radius: 4px; background: rgba(140, 160, 190, 0.16); }
.lft-actions { display: flex; gap: var(--hf-s-xs); margin-top: 8px; flex-wrap: wrap; }
.lft-confirm { margin-top: 8px; padding: 10px; border-radius: var(--hf-r-sm, 6px); border: 1px solid rgba(196, 106, 90, 0.5); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 0.76rem; }
.lft-confirm p { flex: 1; margin: 0; }
.lft-msg { margin: 8px 0 0; font-size: 0.74rem; color: #8aca70; }
</style>
