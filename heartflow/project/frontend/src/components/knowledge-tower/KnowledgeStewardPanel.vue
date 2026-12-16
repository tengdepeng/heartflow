<template>
  <section class="ksp" aria-label="AI管家·连接与追问">
    <div class="hf-panel-head ksp-head">
      <span class="hf-panel-title ksp-title">🧭 AI 管家 · 连接与追问</span>
      <span class="hf-panel-sub ksp-sub">把知识串成网 · 发现隐藏联系 · 苏格拉底式追问</span>
    </div>

    <!-- 空态 -->
    <div v-if="nodes.length === 0" class="ksp-empty">
      <span>🌱</span>
      <p>还没有知识节点。先在经略阁添加节点，AI 管家才能帮你串起知识的网。</p>
    </div>

    <template v-else>
      <!-- 节点选择 -->
      <div class="ksp-pick">
        <label class="ksp-pick-label" for="ksp-select">聚焦节点</label>
        <select id="ksp-select" v-model="selectedId" class="ksp-select">
          <option v-for="n in nodes" :key="n.id" :value="n.id">{{ n.title }}</option>
        </select>
      </div>

      <!-- 连接建议 -->
      <div class="ksp-block">
        <span class="ksp-block-label">🔗 连接建议</span>
        <p v-if="!selectedNode" class="ksp-note">选择上方节点后，AI 管家会推荐可能相关的知识节点。</p>
        <p v-else-if="suggestions.length === 0" class="ksp-note">「{{ selectedNode.title }}」暂无新的连接建议，它已与所有候选节点建立联系。</p>
        <ul v-else class="ksp-suggests">
          <li v-for="s in suggestions" :key="s.targetId" class="ksp-suggest">
            <div class="ksp-suggest-main">
              <span class="ksp-suggest-title">{{ targetTitle(s.targetId) }}</span>
              <div class="ksp-suggest-score">
                <i class="ksp-suggest-bar" :style="{ width: s.score + '%' }"></i>
              </div>
              <span class="ksp-suggest-reason">{{ s.reason }}</span>
            </div>
            <button type="button" class="ksp-link-btn" @click="linkSuggestion(s.targetId)">建立连接</button>
          </li>
        </ul>
      </div>

      <!-- 苏格拉底追问 -->
      <div class="ksp-block">
        <span class="ksp-block-label">❓ 苏格拉底追问</span>
        <p v-if="!selectedNode" class="ksp-note">针对所选节点的分类，生成一组深度追问，帮你把知识想透。</p>
        <ul v-else class="ksp-questions">
          <li v-for="(q, i) in questions" :key="i" class="ksp-question">
            <span class="ksp-q-num">{{ i + 1 }}</span>
            <span class="ksp-q-text">{{ q }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  suggestConnections,
  generateQuestions,
  getKnowledgeNodes,
  loadNodes,
  getRelations,
  createRelation,
} from '../../modules/knowledge'

// 统一读真源 hf:knowledge（不再读孤儿库）；setup 期主动 load，computed 保持响应式。
loadNodes()
const nodes = computed(() => getKnowledgeNodes())
const relations = ref(getRelations())

const selectedId = ref<string>('')
watch(
  nodes,
  (list) => {
    if (!list.some((n) => n.id === selectedId.value)) {
      selectedId.value = list[0]?.id ?? ''
    }
  },
  { immediate: true },
)

const selectedNode = computed(() => nodes.value.find((n) => n.id === selectedId.value) ?? null)

const suggestions = computed(() => {
  const node = selectedNode.value
  if (!node) return []
  return suggestConnections(node.id, nodes.value, relations.value)
})

const questions = computed(() => {
  const node = selectedNode.value
  if (!node) return []
  return generateQuestions(node.id, nodes.value)
})

function targetTitle(id: string): string {
  return nodes.value.find((n) => n.id === id)?.title ?? '未知节点'
}

function linkSuggestion(targetId: string) {
  const node = selectedNode.value
  if (!node) return
  createRelation({
    sourceId: node.id,
    targetId,
    type: 'related',
    label: 'AI 建议关联',
  } as never)
  relations.value = getRelations()
}
</script>

<style scoped>
.ksp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  width: 100%;
}
.ksp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.ksp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.ksp-sub {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.ksp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-3xl) var(--hf-s-lg);
  text-align: center;
}
.ksp-empty span {
  font-size: var(--hf-f-3xl);
}
.ksp-empty p {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.ksp-pick {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ksp-pick-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
  white-space: nowrap;
}
.ksp-select {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: rgba(18, 14, 11, 0.5);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.ksp-block {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(18, 14, 11, 0.5);
  border: 1px solid var(--hf-overlay-white-5);
}
.ksp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
  margin-bottom: var(--hf-s-sm);
}
.ksp-note {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  line-height: 1.6;
}
.ksp-suggests,
.ksp-questions {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ksp-suggest {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.ksp-suggest-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  min-width: 0;
}
.ksp-suggest-title {
  font-size: var(--hf-f-sm);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  word-break: break-word;
}
.ksp-suggest-score {
  height: 4px;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-6);
  overflow: hidden;
}
.ksp-suggest-bar {
  display: block;
  height: 100%;
  background: var(--warning);
  border-radius: var(--hf-r-pill);
  transition: width var(--hf-motion-xl);
}
.ksp-suggest-reason {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  word-break: break-word;
}
.ksp-link-btn {
  flex-shrink: 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ksp-link-btn:hover {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
}
.ksp-question {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.ksp-q-num {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  color: var(--warning);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
}
.ksp-q-text {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.75);
  line-height: 1.6;
  word-break: break-word;
}

/* W2 knowledge：暖墨 α0.4/0.45 压浅底 rgb(245,243,238) 仅 2.16~2.42:1；浅底提到不透明深墨。深底 base 不动。 */
[data-bg="light"] .ksp-sub,
[data-bg="light"] .ksp-empty p { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 1); }
</style>
