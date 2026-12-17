<template>
  <section class="mm-panel" aria-label="思维导图">
    <div class="hf-panel-head mm-panel-head">
      <span class="hf-panel-title mm-panel-title">🧠 思维导图</span>
      <span class="hf-panel-sub mm-panel-sub">笔记结构化 · 层级展开</span>
    </div>

    <!-- 统计 -->
    <div class="mm-block">
      <span class="mm-block-label">导图概览</span>
      <div class="mm-stats">
        <div class="mm-stat">
          <span class="mm-stat-num">{{ stats.totalMaps }}</span>
          <span class="mm-stat-label">导图</span>
        </div>
        <div class="mm-stat">
          <span class="mm-stat-num">{{ stats.totalNodes }}</span>
          <span class="mm-stat-label">节点</span>
        </div>
        <div class="mm-stat">
          <span class="mm-stat-num">{{ stats.totalConnections }}</span>
          <span class="mm-stat-label">连接</span>
        </div>
        <div class="mm-stat">
          <span class="mm-stat-num">{{ stats.averageDepth }}</span>
          <span class="mm-stat-label">均深</span>
        </div>
      </div>
    </div>

    <!-- 新建 / 从笔记生成 -->
    <div class="mm-block">
      <span class="mm-block-label">新建导图</span>
      <div class="mm-row">
        <input v-model="form.title" class="mm-input" placeholder="导图标题" @keyup.enter="createMap" />
        <input v-model="form.rootLabel" class="mm-input" placeholder="根节点（可选）" @keyup.enter="createMap" />
        <button class="hf-btn hf-btn--primary" @click="createMap" :disabled="!form.title.trim()">创建</button>
      </div>
      <div class="mm-row">
        <button class="hf-btn" @click="generateFromNotes" :disabled="noteCount === 0">
          ✨ 从 {{ noteCount }} 条笔记生成
        </button>
        <span v-if="noteCount === 0" class="mm-hint">书架为空，先写笔记</span>
      </div>
    </div>

    <!-- 导图列表 -->
    <div class="mm-block" v-if="maps.length > 0">
      <span class="mm-block-label">我的导图</span>
      <div class="mm-map-chips">
        <button
          v-for="m in maps"
          :key="m.id"
          :class="['mm-chip', { active: m.id === selectedMapId }]"
          @click="selectedMapId = m.id"
        >{{ m.title }}</button>
      </div>
    </div>

    <!-- 树视图 / 大纲视图（第02类反哺要点3：一键互转） -->
    <div class="mm-block" v-if="selectedMap">
      <div class="mm-tree-head">
        <span class="mm-block-label">{{ selectedMap.title }}</span>
        <span class="mm-view-tabs">
          <button
            type="button"
            class="mm-view-tab"
            :class="{ active: nodeView === 'tree' }"
            @click="nodeView = 'tree'"
          >树</button>
          <button
            type="button"
            class="mm-view-tab"
            :class="{ active: nodeView === 'outline' }"
            @click="nodeView = 'outline'"
          >大纲</button>
        </span>
      </div>

      <!-- 大纲视图：编辑缩进文本，确认后按缩进建树回写 -->
      <template v-if="nodeView === 'outline'">
        <p class="mm-hint">每行一级，用两个空格缩进表示层级；确认后按缩进重建导图。</p>
        <textarea
          v-model="outlineDraft"
          class="mm-outline-input"
          rows="12"
          spellcheck="false"
          @input="outlineDirty = true"
        ></textarea>
        <div class="mm-row">
          <button type="button" class="hf-btn hf-btn--primary" :disabled="!outlineDirty" @click="applyOutline">确认修改</button>
          <button
            type="button"
            class="hf-btn"
            :disabled="!outlineDirty"
            @click="outlineDraft = selectedMap ? mapToOutline(selectedMap.rootNode) : ''; outlineDirty = false"
          >还原</button>
        </div>
      </template>

      <!-- 树视图 -->
      <template v-else>
        <span class="mm-hint">{{ visibleNodes.length }} 节点</span>
        <div class="mm-tree">
          <div
            v-for="node in visibleNodes"
            :key="node.id"
            class="mm-node"
            :class="{ root: node.isRoot }"
            :style="{ paddingLeft: (node.level * 18 + 8) + 'px' }"
          >
            <button
              class="mm-node-toggle"
              :class="{ leaf: node.children.length === 0 }"
              @click="toggleNode(node)"
            >{{ node.children.length > 0 ? (node.expanded ? '▾' : '▸') : '·' }}</button>
            <span class="mm-node-dot" :style="{ background: node.color }" />
            <span class="mm-node-label" :title="node.label">{{ node.label }}</span>
            <span v-if="node.tags.length" class="mm-node-tags">
              <span v-for="t in node.tags.slice(0, 2)" :key="t" class="mm-node-tag">{{ t }}</span>
            </span>
            <button class="mm-node-add" title="添加子节点" @click="startAddChild(node)">＋</button>
            <button v-if="!node.isRoot" class="mm-node-del" title="删除" @click="removeNode(node)"><UiIcon name="close" /></button>
          </div>
        </div>
      </template>

      <!-- 添加子节点 -->
      <div v-if="addingTo" class="mm-add-child">
        <input v-model="childLabel" class="mm-input" :placeholder="`在「${addingTo.label}」下添加`" @keyup.enter="confirmAddChild" />
        <button class="hf-btn hf-btn--primary" @click="confirmAddChild" :disabled="!childLabel.trim()">添加</button>
        <button class="hf-btn" @click="addingTo = null">取消</button>
      </div>
    </div>

    <p v-else-if="maps.length === 0" class="mm-empty">还没有导图，创建一张或从笔记生成</p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { getLocalDateKey } from '../utils/time'
import { computed, reactive, ref, watch } from 'vue'
import { useMindMap, mapToOutline, outlineTextToNodes } from '../modules/note'
import type { MindNode } from '../modules/note'
import { useStudy } from '../modules/study'
import type { StickyNote } from '../modules/note'

const mind = useMindMap()
const study = useStudy()

mind.loadMaps()
mind.loadConnections()

const maps = computed(() => mind.maps.value)
const stats = computed(() => mind.computeStats())
const noteCount = computed(() => study.notes.value.length)

const selectedMapId = ref('')
const selectedMap = computed(() => maps.value.find(m => m.id === selectedMapId.value) || null)

const visibleNodes = computed(() => {
  const map = selectedMap.value
  if (!map) return []
  const out: MindNode[] = []
  function walk(node: MindNode) {
    out.push(node)
    if (node.expanded) node.children.forEach(walk)
  }
  walk(map.rootNode)
  return out
})

watch(maps, (list) => {
  if (!list.some(m => m.id === selectedMapId.value)) {
    selectedMapId.value = list[0]?.id ?? ''
  }
}, { immediate: true })

// ---- 树 ⇄ 大纲视图（第02类反哺要点3：一键互转）----
const nodeView = ref<'tree' | 'outline'>('tree')
/** 大纲编辑缓冲（切到大纲视图时从导图导出；确认后按缩进建树回写） */
const outlineDraft = ref('')
const outlineDirty = ref(false)

watch([selectedMapId, nodeView], () => {
  if (nodeView.value !== 'outline') return
  const map = selectedMap.value
  outlineDraft.value = map ? mapToOutline(map.rootNode) : ''
  outlineDirty.value = false
})

/** 确认大纲编辑：按缩进建树，替换当前导图的根节点 */
function applyOutline(): void {
  const map = selectedMap.value
  if (!map) return
  const roots = outlineTextToNodes(outlineDraft.value)
  if (roots.length === 0) return
  // 首行作为根（与原根同位），其余首级节点并入根的 children
  const newRoot: MindNode = { ...roots[0], isRoot: true, level: 0 }
  for (const r of roots.slice(1)) newRoot.children.push({ ...r, level: newRoot.children.length + 1, isRoot: false })
  mind.updateMapRoot(map.id, newRoot)
  outlineDirty.value = false
}

const form = reactive({ title: '', rootLabel: '' })

function createMap() {
  if (!form.title.trim()) return
  const map = mind.createMap(form.title.trim(), form.rootLabel.trim() || form.title.trim())
  selectedMapId.value = map.id
  form.title = ''
  form.rootLabel = ''
}

function generateFromNotes() {
  const notes = study.notes.value as unknown as StickyNote[]
  if (notes.length === 0) return
  const title = `笔记导图 ${getLocalDateKey()}`
  const map = mind.generateFromNotes(title, notes)
  selectedMapId.value = map.id
}

function toggleNode(node: MindNode) {
  if (selectedMap.value) mind.toggleNode(selectedMap.value.id, node.id)
}

const addingTo = ref<MindNode | null>(null)
const childLabel = ref('')

function startAddChild(node: MindNode) {
  addingTo.value = node
  childLabel.value = ''
}

function confirmAddChild() {
  if (!selectedMap.value || !addingTo.value || !childLabel.value.trim()) return
  mind.addChildNode(selectedMap.value.id, addingTo.value.id, childLabel.value.trim())
  addingTo.value = null
  childLabel.value = ''
}

function removeNode(node: MindNode) {
  if (!selectedMap.value) return
  mind.removeNode(selectedMap.value.id, node.id)
}
</script>

<style scoped>
.mm-panel {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.mm-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.mm-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.mm-panel-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--w2-mm-panel-sub-fg, var(--text-low));
}
.mm-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.mm-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.mm-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.mm-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.mm-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.mm-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.mm-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.mm-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.mm-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mm-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.mm-btn-primary {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  color: var(--warning);
}
.mm-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.mm-map-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.mm-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-6);
  background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.mm-chip.active {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  color: var(--warning);
}
.mm-tree-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.mm-view-tabs {
  display: inline-flex;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-pill);
}
.mm-view-tab {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  border: none;
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.6;
}
.mm-view-tab.active {
  background: var(--hf-surface);
  opacity: 1;
}
.mm-outline-input {
  width: 100%;
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: inherit;
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-sm);
  resize: vertical;
}
.mm-tree {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  max-height: 300px;
  overflow: auto;
}
.mm-node {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-1);
  font-size: var(--hf-f-xs);
}
.mm-node.root {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.mm-node-toggle {
  width: 16px;
  height: 16px;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.5);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  min-height: 24px;
  min-width: 24px;
}
.mm-node-toggle.leaf {
  cursor: default;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.2);
}
.mm-node-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.mm-node-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
}
.mm-node-tags {
  display: flex;
  gap: var(--hf-s-xxs);
}
.mm-node-tag {
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.4);
}
.mm-node-add,
.mm-node-del {
  width: 18px;
  height: 18px;
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.3);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  min-height: 24px;
  min-width: 24px;
  min-height: 24px;
  min-width: 24px;
}
.mm-node-add:hover {
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
}
.mm-node-del:hover {
  color: #e06b6b;
  background: rgba(224, 107, 107, 0.1);
}
.mm-add-child {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.mm-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-mm-empty-fg, var(--text-low));
  text-align: center;
  padding: var(--hf-s-md) 0;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .mm-panel-sub { --w2-mm-panel-sub-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .mm-empty { --w2-mm-empty-fg: rgba(31, 27, 22, 1.00); }
</style>
