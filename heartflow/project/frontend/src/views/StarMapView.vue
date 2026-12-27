<template>
  <div class="star-map-view">
    <RoomLayout :headless="shellProps.embedded" title="知识星图" subtitle="把经略阁的知识节点铺成可旋转的 3D 星云，选中即可在此编辑" size="hero">
      <template #actions>
        <button type="button" class="hf-btn" @click="router.push('/knowledge-graph')">关系图谱</button>
      </template>
      <template #meta>
        <p class="smv-hint">本房可编辑 · 与经略阁共享同一份知识数据，保存后两房一致</p>
      </template>
      <main class="smv-body">
        <template v-if="nodes.length">
          <section class="smv-scene">
            <StarMap3D :nodes="nodes" :relations="relations" @select-node="onSelect" />
          </section>
          <aside v-if="selected" class="smv-detail" data-test="node-editor">
            <h2 class="smv-detail-title">{{ selected.title }}</h2>
            <p class="smv-detail-cat">{{ catLabel(selected.cat) }}</p>

            <div class="smv-form">
              <label class="smv-field">
                <span>名称</span>
                <input v-model="draft.title" type="text" data-test="edit-title" @keyup.enter="saveEdit" />
              </label>
              <label class="smv-field">
                <span>分类</span>
                <select v-model="draft.cat" data-test="edit-cat">
                  <option v-for="cat in CATS" :key="cat" :value="cat">{{ catLabel(cat) }}</option>
                </select>
              </label>
              <label class="smv-field">
                <span>标签（逗号分隔）</span>
                <input v-model="draft.tagsText" type="text" data-test="edit-tags" />
              </label>
              <label class="smv-field">
                <span>描述</span>
                <textarea v-model="draft.desc" rows="3" data-test="edit-desc"></textarea>
              </label>
              <p v-if="!draft.title.trim()" class="smv-error" data-test="edit-error">名称不能为空，保存已禁用</p>
              <p v-if="feedback" class="smv-feedback" data-test="edit-feedback">{{ feedback }}</p>
            </div>

            <div class="smv-detail-actions">
              <button type="button" class="hf-btn" data-test="save-edit" :disabled="!draft.title.trim()" @click="saveEdit">保存修改</button>
              <button type="button" class="hf-btn hf-btn--danger" data-test="delete-node" @click="askDelete">删除节点</button>
              <button type="button" class="hf-btn" @click="navigateToRoom('knowledge')">在经略阁查看</button>
              <button type="button" class="hf-btn" @click="router.push('/knowledge-graph')">查看关系图谱</button>
              <button type="button" class="hf-btn" data-test="add-to-board" @click="addToBoard">加入白板</button>
            </div>

            <div v-if="confirmDelete" class="smv-confirm" data-test="delete-confirm">
              <p>确认删除「{{ selected.title }}」？关联关系也会一并清除。</p>
              <button type="button" class="hf-btn hf-btn--danger" data-test="confirm-delete" @click="deleteConfirmed">确认删除</button>
              <button type="button" class="hf-btn" data-test="cancel-delete" @click="confirmDelete = false">取消</button>
            </div>
          </aside>
        </template>
        <EmptyState
          v-else
          icon="🌟"
          title="经略阁还没有知识节点。"
          hint="先去「语丝」或「经略阁」沉淀一些想法，星图会随之点亮。"
          :glow="false"
          cta-label=""
        />
      </main>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import StarMap3D from '../components/knowledge/StarMap3D.vue'
import { navigateToRoom } from '../composables/useRoomNavigation'
import { useKnowledgeTower } from '../modules/knowledge/knowledge-tower'
import {
  getKnowledgeNodes,
  getRelations,
  loadNodes,
  updateNodeFields,
  deleteNodeAndRelations,
} from '../modules/knowledge/knowledge-source'
import type { KnowledgeNode, KnowledgeRelation, KnowledgeCategory } from '../modules/knowledge/types'
import { addNodeToFirstBoard } from '../modules/knowledge/knowledge-boards'

const router = useRouter()
/** G3：把当前选中节点加入第一块白板；无板则到白板页引导建板 */
function addToBoard() {
  if (!selected.value) return
  const boardId = addNodeToFirstBoard(selected.value.id)
  router.push(boardId ? { path: '/knowledge-boards', query: { board: boardId, card: selected.value.id } } : '/knowledge-boards')
}

// 真源：useKnowledgeTower 的模块级单例 ref（hf:knowledge），视图不建持久化副本。
const tower = useKnowledgeTower()
const nodes = computed<KnowledgeNode[]>(() => getKnowledgeNodes())
const relations = ref<KnowledgeRelation[]>(getRelations())
const selected = ref<KnowledgeNode | null>(null)
const confirmDelete = ref(false)
const feedback = ref('')

interface EditDraft {
  title: string
  desc: string
  cat: KnowledgeCategory
  tagsText: string
}
const draft = reactive<EditDraft>({ title: '', desc: '', cat: 'concept', tagsText: '' })

const CATS: KnowledgeCategory[] = ['concept', 'rule', 'frame', 'insight', 'pitfall', 'metaphor']
const CAT_LABELS: Record<KnowledgeCategory, string> = {
  concept: '概念',
  rule: '规律',
  frame: '框架',
  insight: '洞见',
  pitfall: '陷阱',
  metaphor: '隐喻',
}

function catLabel(cat: KnowledgeCategory): string {
  return CAT_LABELS[cat] ?? cat
}

function resetEditor(): void {
  selected.value = null
  confirmDelete.value = false
  feedback.value = ''
  Object.assign(draft, { title: '', desc: '', cat: 'concept' as KnowledgeCategory, tagsText: '' })
}

function load(): void {
  // 以 storage 为准灌入单例 ref，再派生展示数据；关系仍走 relation.ts 唯一写路径。
  loadNodes()
  relations.value = getRelations()
  resetEditor()
}

function onSelect(nodeId: string): void {
  const found = nodes.value.find((n) => n.id === nodeId) ?? null
  selected.value = found
  confirmDelete.value = false
  feedback.value = ''
  if (!found) {
    Object.assign(draft, { title: '', desc: '', cat: 'concept' as KnowledgeCategory, tagsText: '' })
    return
  }
  // KNode.links 是真源标签字段，KnowledgeNode 的 tags 是 StarMap3D 占位字段。
  const source = tower.nodes.value.find((n) => n.id === nodeId)
  Object.assign(draft, {
    title: found.title,
    desc: found.desc,
    cat: found.cat,
    tagsText: (source?.links ?? []).join(', '),
  })
}

function parseTags(text: string): string[] {
  return text.split(/[,，]/).map((t) => t.trim()).filter((t) => t.length > 0)
}

/** 保存走真源门面：改单例 ref + 落盘 hf:knowledge，3D 与详情即时更新。 */
function saveEdit(): void {
  if (!selected.value || !draft.title.trim()) {
    feedback.value = '名称不能为空，保存已禁用'
    return
  }
  const id = selected.value.id
  const updated = updateNodeFields(id, {
    title: draft.title.trim(),
    desc: draft.desc,
    cat: draft.cat,
    links: parseTags(draft.tagsText),
  })
  if (!updated) {
    feedback.value = '保存失败：节点已不存在'
    return
  }
  selected.value = nodes.value.find((n) => n.id === id) ?? null
  feedback.value = '已保存，经略阁可见同一变更'
}

function askDelete(): void {
  confirmDelete.value = true
  feedback.value = ''
}

/** 二次确认后删除真源节点，并级联清理 hf:knowledge_relations。 */
function deleteConfirmed(): void {
  if (!selected.value) return
  const id = selected.value.id
  if (!deleteNodeAndRelations(id)) {
    feedback.value = '删除失败：节点已不存在'
    return
  }
  relations.value = getRelations()
  resetEditor()
}

onMounted(load)
</script>

<style scoped>
.star-map-view {
  min-height: 100%;
}

.smv-body {
  position: relative;
  flex: 1 1 auto;
  min-height: 420px;
  display: flex;
  gap: var(--hf-s-xl);
}

.smv-scene {
  flex: 1 1 auto;
  min-width: 0;
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  overflow: hidden;
}

.smv-detail {
  flex: 0 0 260px;
  align-self: flex-start;
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}

.smv-detail-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
}

.smv-detail-cat {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.smv-detail-desc {
  margin: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  opacity: 0.82;
}

.smv-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.smv-btn {
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.18));
  background: var(--glass-fill, var(--hf-overlay-white-4));
  color: var(--text, #e8e0d8);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.smv-btn:hover {
  background: var(--glass-fill-hover, var(--hf-overlay-white-8));
}

.smv-detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-lg);
}

/* ---- 选中节点编辑表单 ---- */
.smv-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}
.smv-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.smv-field input,
.smv-field select,
.smv-field textarea {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.18));
  background: var(--glass-fill, var(--hf-overlay-white-4));
  color: var(--text, #e8e0d8);
  font-family: inherit;
  font-size: var(--hf-f-xs);
}
.smv-field textarea { resize: vertical; }
.smv-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.smv-btn-danger { border-color: rgba(var(--danger-rgb), .5); color: var(--danger); }
.smv-error { margin: 0; font-size: var(--hf-f-xs); color: #e88; }
.smv-feedback { margin: 0; font-size: var(--hf-f-xs); color: var(--accent-text); }
.smv-confirm {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(220, 90, 90, 0.35);
  background: rgba(220, 90, 90, 0.06);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.smv-confirm p { margin: 0; font-size: var(--hf-f-xs); }

/* ---- Empty（已迁共享 EmptyState，原 .smv-empty 死 CSS 删除） ---- */

/* 窄屏：详情列改为整行堆叠，避免 260px 固定列挤占星图场景 */
@media (max-width: 639px) {
  .smv-body {
    flex-direction: column;
  }

  .smv-detail {
    flex: 0 0 auto;
    width: 100%;
    order: 2;
  }
}
</style>
