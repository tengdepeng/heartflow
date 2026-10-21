<template>
  <div class="star-map-view">
    <RoomLayout title="知识星图" subtitle="把经略阁的知识节点铺成可旋转的 3D 星云">
      <main class="smv-body">
        <template v-if="nodes.length">
          <section class="smv-scene">
            <StarMap3D :nodes="nodes" :relations="relations" @select-node="onSelect" />
          </section>
          <aside v-if="selected" class="smv-detail">
            <h2 class="smv-detail-title">{{ selected.title }}</h2>
            <p class="smv-detail-cat">{{ catLabel(selected.cat) }}</p>
            <p class="smv-detail-desc">{{ selected.desc || '（暂无描述）' }}</p>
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
import { ref, onMounted } from 'vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import StarMap3D from '../components/knowledge/StarMap3D.vue'
import { getNodes, getRelations } from '../modules/knowledge'
import type { KnowledgeNode, KnowledgeCategory } from '../modules/knowledge/types'

const nodes = ref<KnowledgeNode[]>([])
const relations = ref(getRelations())
const selected = ref<KnowledgeNode | null>(null)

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

function load(): void {
  nodes.value = getNodes()
  relations.value = getRelations()
  selected.value = null
}

function onSelect(nodeId: string): void {
  selected.value = nodes.value.find((n) => n.id === nodeId) ?? null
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
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  overflow: hidden;
}

.smv-detail {
  flex: 0 0 260px;
  align-self: flex-start;
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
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
