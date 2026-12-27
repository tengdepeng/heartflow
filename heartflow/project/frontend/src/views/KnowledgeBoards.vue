<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance kb-view">
    <RoomLayout :headless="shellProps.embedded" title="知识白板" subtitle="同一张卡片，摆进多块板，各自保留布局" size="hero">
      <template #actions>
        <button type="button" class="hf-btn" @click="router.push('/knowledge')">经略阁</button>
        <button type="button" class="hf-btn" @click="router.push('/star-map')">知识星图</button>
        <button type="button" class="hf-btn" @click="router.push('/knowledge-graph')">关系图谱</button>
      </template>

      <!-- 板列表 -->
      <section data-enter class="kb-board-bar">
        <span class="kb-section-label">白板</span>
        <button
          v-for="b in kb.boards.value" :key="b.id" type="button"
          :class="['kb-board-tab', { active: b.id === currentBoardId }]"
          :data-test="'board-tab-' + b.id"
          @click="selectBoard(b.id)"
        >{{ b.name }}</button>
        <div class="kb-board-add">
          <input v-model="newBoardName" class="kb-input" placeholder="新白板名称" data-test="new-board-name"
            @keyup.enter="createBoard" aria-label="新白板名称" />
          <button type="button" class="hf-btn hf-btn--primary" data-test="create-board" @click="createBoard">＋ 新建</button>
        </div>
      </section>

      <!-- 当前板操作 -->
      <section v-if="currentBoard" data-enter class="kb-board-tools">
        <input v-model="renameDraft" class="kb-input" data-test="rename-input" @keyup.enter="renameBoard" aria-label="重命名白板名称" />
        <button type="button" class="hf-btn" data-test="rename-board" @click="renameBoard">重命名</button>
        <button type="button" class="hf-btn hf-btn--danger" data-test="remove-board" @click="removeBoard">删除此板</button>
        <span class="kb-card-count">{{ cards.length }} 张卡片</span>
      </section>

      <!-- 空态：默认无板 -->
      <EmptyState v-if="kb.boards.value.length === 0" title="还没有白板" hint="新建一块板，把知识卡摆进来——正文仍只在经略阁维护"
        :glow="false" cta-label="" />

      <!-- 主体：卡片库侧栏 + 画布 -->
      <div v-else class="kb-workspace">
        <aside class="kb-library">
          <div class="kb-library-title">卡片库</div>
          <div class="kb-library-hint">点「＋」加入当前板（不复制正文）</div>
          <div class="kb-library-list">
            <div v-for="n in libraryNodes" :key="n.id" :class="['kb-lib-item', { placed: placedIds.has(n.id) }]">
              <span class="kb-lib-title">{{ n.title }}</span>
              <button aria-label="添加卡片" type="button" class="kb-lib-add" :data-test="'add-card-' + n.id"
                :disabled="!currentBoardId || placedIds.has(n.id)"
                @click="addCard(n.id)">＋</button>
            </div>
            <div v-if="libraryNodes.length === 0" class="kb-library-empty">经略阁还没有知识节点</div>
          </div>
        </aside>

        <div class="kb-canvas" data-test="canvas">
          <div v-for="c in cards" :key="c.cardId" class="kb-card"
            :data-test="'card-' + c.cardId"
            :style="{ left: (displayPos[c.cardId]?.x ?? c.x) + 'px', top: (displayPos[c.cardId]?.y ?? c.y) + 'px' }"
            @pointerdown="startDrag($event, c)"
          >
            <button type="button" class="kb-card-body" :data-test="'card-body-' + c.cardId"
              @click.stop="selectCard(c.cardId)"
              @keydown.left.prevent="nudge(c, -10, 0)" @keydown.right.prevent="nudge(c, 10, 0)"
              @keydown.up.prevent="nudge(c, 0, -10)" @keydown.down.prevent="nudge(c, 0, 10)">
              {{ cardTitle(c.cardId) }}
            </button>
            <button type="button" class="kb-card-remove" :data-test="'remove-card-' + c.cardId"
              :aria-label="'从板上移除 ' + cardTitle(c.cardId)" @click.stop="removeCard(c.cardId)">×</button>
          </div>
          <div v-if="cards.length === 0" class="kb-canvas-empty">当前板还是空的——从左侧卡片库加入卡片</div>
        </div>

        <!-- 卡片详情 -->
        <aside v-if="selectedCard" class="kb-detail" data-test="detail">
          <div class="kb-detail-title">{{ selectedCard.title }}</div>
          <div class="kb-detail-desc">{{ selectedCard.desc || '（无描述）' }}</div>
          <div class="kb-detail-meta">分类：{{ selectedCard.cat || '未分类' }}</div>
          <div class="kb-detail-boards">此卡也在：{{ otherBoards.join('、') || '仅此板' }}</div>
          <div class="kb-detail-links">
            <button type="button" class="hf-btn" data-test="go-knowledge" @click="router.push('/knowledge')">在经略阁编辑</button>
            <button type="button" class="hf-btn" data-test="go-starmap" @click="router.push('/star-map')">知识星图</button>
            <button type="button" class="hf-btn" data-test="go-graph" @click="router.push('/knowledge-graph')">关系图谱</button>
          </div>
        </aside>
      </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useKnowledgeBoards } from '../modules/knowledge/knowledge-boards'
import { getKnowledgeNodes, loadNodes } from '../modules/knowledge/knowledge-source'
import type { KnowledgeNode } from '../modules/knowledge/types'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()
const route = useRoute()
const kb = useKnowledgeBoards()

const currentBoardId = ref<string>('')
const newBoardName = ref('')
const renameDraft = ref('')
const selectedCardId = ref<string | null>(null)
const libraryNodes = ref<KnowledgeNode[]>([])
const displayPos = ref<Record<string, { x: number; y: number }>>({})

const currentBoard = computed(() => kb.boards.value.find(b => b.id === currentBoardId.value) ?? null)
const cards = computed(() => currentBoardId.value ? kb.cardsOfBoard(currentBoardId.value) : [])
const placedIds = computed(() => new Set(cards.value.map(c => c.cardId)))
const nodeMap = computed(() => new Map(libraryNodes.value.map(n => [n.id, n])))
const selectedCard = computed(() => selectedCardId.value ? nodeMap.value.get(selectedCardId.value) ?? null : null)
const otherBoards = computed(() => selectedCardId.value
  ? kb.boardsOfCard(selectedCardId.value).filter(id => id !== currentBoardId.value)
      .map(id => kb.boards.value.find(b => b.id === id)?.name ?? id)
  : [])

function refreshLibrary() {
  loadNodes()
  libraryNodes.value = getKnowledgeNodes()
}

function cardTitle(id: string): string {
  return nodeMap.value.get(id)?.title ?? id
}

function selectBoard(id: string) {
  currentBoardId.value = id
  renameDraft.value = kb.boards.value.find(b => b.id === id)?.name ?? ''
  selectedCardId.value = null
  displayPos.value = {}
}

function createBoard() {
  const board = kb.createBoard(newBoardName.value)
  newBoardName.value = ''
  selectBoard(board.id)
}

function renameBoard() {
  if (!currentBoardId.value) return
  if (kb.renameBoard(currentBoardId.value, renameDraft.value)) {
    renameDraft.value = kb.boards.value.find(b => b.id === currentBoardId.value)?.name ?? ''
  }
}

function removeBoard() {
  if (!currentBoardId.value) return
  kb.removeBoard(currentBoardId.value)
  currentBoardId.value = kb.boards.value[0]?.id ?? ''
  selectedCardId.value = null
  renameDraft.value = kb.boards.value.find(b => b.id === currentBoardId.value)?.name ?? ''
}

function addCard(cardId: string) {
  if (!currentBoardId.value) return
  const n = cards.value.length
  kb.placeCard(currentBoardId.value, cardId, 40 + (n % 4) * 180, 40 + Math.floor(n / 4) * 90)
}

function removeCard(cardId: string) {
  if (!currentBoardId.value) return
  kb.removeCard(currentBoardId.value, cardId)
  if (selectedCardId.value === cardId) selectedCardId.value = null
}

function selectCard(cardId: string) {
  selectedCardId.value = cardId
}

function nudge(c: { cardId: string; x: number; y: number }, dx: number, dy: number) {
  if (!currentBoardId.value) return
  kb.moveCard(currentBoardId.value, c.cardId, c.x + dx, c.y + dy)
}

// 拖拽：拖动过程只改本地 displayPos（无落盘），pointerup 一次性 moveCard 落盘
let drag: { cardId: string; startX: number; startY: number; originX: number; originY: number } | null = null
function startDrag(ev: PointerEvent, c: { cardId: string; x: number; y: number }) {
  if ((ev.target as HTMLElement).closest('.kb-card-remove, .kb-card-body')) return
  drag = { cardId: c.cardId, startX: ev.clientX, startY: ev.clientY, originX: c.x, originY: c.y }
  window.addEventListener('pointermove', onDrag)
  window.addEventListener('pointerup', endDrag, { once: true })
}
function onDrag(ev: PointerEvent) {
  if (!drag) return
  displayPos.value = {
    ...displayPos.value,
    [drag.cardId]: {
      x: drag.originX + ev.clientX - drag.startX,
      y: drag.originY + ev.clientY - drag.startY,
    },
  }
}
function endDrag() {
  window.removeEventListener('pointermove', onDrag)
  if (drag && currentBoardId.value && displayPos.value[drag.cardId]) {
    kb.moveCard(currentBoardId.value, drag.cardId, displayPos.value[drag.cardId]!.x, displayPos.value[drag.cardId]!.y)
  }
  drag = null
  displayPos.value = {}
}

onMounted(() => {
  kb.reload()
  refreshLibrary()
  const qBoard = typeof route.query.board === 'string' ? route.query.board : ''
  const qCard = typeof route.query.card === 'string' ? route.query.card : ''
  currentBoardId.value = (qBoard && kb.boards.value.some(b => b.id === qBoard))
    ? qBoard
    : kb.boards.value[0]?.id ?? ''
  if (qCard && kb.boardsOfCard(qCard).includes(currentBoardId.value)) selectedCardId.value = qCard
  renameDraft.value = kb.boards.value.find(b => b.id === currentBoardId.value)?.name ?? ''
})
</script>

<style scoped>
.kb-view { max-width: 1100px; margin: 0 auto; padding: var(--hf-s-lg); }
.kb-btn {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.kb-btn:hover { background: rgba(var(--accent-rgb), 0.16); }
.kb-btn-primary { background: rgba(var(--accent-rgb), 0.2); }
.kb-btn-danger { border-color: rgba(var(--danger-rgb), 0.35); color: var(--danger); }
.kb-section-label { font-size: var(--hf-f-sm); color: var(--accent-text); margin-right: var(--hf-s-sm); }
.kb-input {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.kb-board-bar {
  display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap;
  padding: var(--hf-s-sm) 0; border-bottom: 1px solid rgba(var(--accent-rgb), 0.1);
}
.kb-board-tab {
  padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-sm); background: transparent; color: var(--text-secondary);
  font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer;
}
.kb-board-tab.active { background: rgba(var(--accent-rgb), 0.2); color: var(--accent-text); }
.kb-board-add { display: flex; gap: var(--hf-s-xxs); margin-left: auto; }
.kb-board-tools { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; padding: var(--hf-s-sm) 0; }
.kb-card-count { font-size: var(--hf-f-xs); color: var(--text-faint); margin-left: auto; }
.kb-workspace { display: grid; grid-template-columns: 220px 1fr; gap: var(--hf-s-md); align-items: start; }
.kb-library {
  border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.4); padding: var(--hf-s-sm);
}
.kb-library-title { font-size: var(--hf-f-sm); color: var(--accent-text); }
.kb-library-hint { font-size: var(--hf-f-xs); color: var(--text-faint); margin: var(--hf-s-xxs) 0 var(--hf-s-sm); }
.kb-library-list { display: flex; flex-direction: column; gap: var(--hf-s-xxs); max-height: 60vh; overflow-y: auto; }
.kb-lib-item { display: flex; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-xxs); }
.kb-lib-item.placed { opacity: 0.5; }
.kb-lib-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--hf-f-xs); color: var(--text-primary); }
.kb-lib-add {
  width: 1.6em; height: 1.6em; padding: 0; border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer;
}
.kb-lib-add:disabled { opacity: 0.4; cursor: not-allowed; }
.kb-library-empty { font-size: var(--hf-f-xs); color: var(--text-faint); }
.kb-canvas {
  position: relative; min-height: 520px; overflow: auto;
  border: 1px solid rgba(var(--accent-rgb), 0.15); border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.3);
}
.kb-canvas-empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: var(--hf-f-xs); color: var(--text-faint); }
.kb-card {
  position: absolute; width: 160px; min-height: var(--hf-card-min-h, 56px); padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3); border-radius: var(--hf-r-sm);
  background: var(--bg-surface); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  display: flex; flex-direction: column; gap: var(--hf-s-xxs); cursor: grab;
}
.kb-card-body {
  border: none; background: transparent; color: var(--text-primary); text-align: left;
  font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; padding: 0;
}
.kb-card-remove {
  align-self: flex-end; border: none; background: transparent; color: var(--danger);
  font-size: var(--hf-f-sm); cursor: pointer; line-height: 1;
}
.kb-detail {
  grid-column: 1 / -1; display: flex; flex-direction: column; gap: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15); border-radius: var(--hf-r-md);
  padding: var(--hf-s-md); background: rgba(var(--bg-card-rgb), 0.4);
}
.kb-detail-title { font-size: var(--hf-f-md); color: var(--text-bright); }
.kb-detail-desc { font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; }
.kb-detail-meta, .kb-detail-boards { font-size: var(--hf-f-xs); color: var(--text-faint); }
.kb-detail-links { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
[data-bg="light"] .kb-lib-title,
[data-bg="light"] .kb-card-body { color: var(--text-primary); }
[data-bg="light"] .kb-detail-desc { color: var(--text-primary); }
[data-bg="light"] .kb-detail-meta,
[data-bg="light"] .kb-detail-boards { color: var(--text-secondary); }
@media (max-width: 760px) { .kb-workspace { grid-template-columns: 1fr; } }
</style>
