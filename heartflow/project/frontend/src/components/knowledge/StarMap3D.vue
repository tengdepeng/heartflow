<template>
  <div
    ref="entranceRef"
    :class="['sm3d-wrap', 'view-entrance', entranceClass]"
  >
    <!-- 3D 场景容器 -->
    <div
      data-enter
      class="sm3d-scene"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointerleave="onPointerUp"
    >
      <div class="sm3d-inner" :style="sceneStyle">
        <!-- 关系连线 (SVG 2D 投影) -->
        <svg
          class="sm3d-links"
          viewBox="-200 -200 400 400"
          preserveAspectRatio="xMidYMid meet"
        >
          <line
            v-for="r in relations"
            :key="r.id"
            :x1="nodePosMap[r.sourceId]?.x ?? 0"
            :y1="nodePosMap[r.sourceId]?.y ?? 0"
            :x2="nodePosMap[r.targetId]?.x ?? 0"
            :y2="nodePosMap[r.targetId]?.y ?? 0"
            :stroke="RELATION_TYPE_META[r.type].color"
            :stroke-dasharray="r.type === 'contrast' ? '4,3' : r.type === 'causal' ? '2,3' : 'none'"
            :stroke-width="r.type === 'belongs' ? 1.8 : 1"
            opacity="0.18"
            class="sm3d-link"
          />
        </svg>

        <!-- 3D 节点 -->
        <div
          v-for="n in positionedNodes"
          :key="n.id"
          class="sm3d-node"
          :style="{
            transform: 'translate3d(' + n.px + 'px,' + n.py + 'px,' + n.pz + 'px)',
            '--node-color': catColor(n.cat),
            '--node-opacity': String(n.zOp),
            '--node-scale': String(n.zSc),
          }"
          @click="handleNodeClick(n.id)"
          :title="n.title"
         role="button" tabindex="0" @keydown.enter.self.prevent="handleNodeClick(n.id)" @keydown.space.self.prevent="handleNodeClick(n.id)">
          <div class="sm3d-node-core" />
          <div class="sm3d-node-ring" />
          <span class="sm3d-node-label">{{ n.title.slice(0, 6) }}</span>
        </div>

        <!-- 中心光晕 -->
        <div class="sm3d-center-glow" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RELATION_TYPE_META } from '../../modules/knowledge/types'
import type { KnowledgeNode, KnowledgeRelation } from '../../modules/knowledge/types'
import { useViewEntrance } from '../../composables/useViewEntrance'
import { catColor } from '../../modules/star-map/star-map-layout'
import { useStarMapScene } from '../../modules/star-map/use-star-map-scene'

const props = defineProps<{
  nodes: KnowledgeNode[]
  relations: KnowledgeRelation[]
}>()

const emit = defineEmits<{
  selectNode: [nodeId: string]
}>()

const { entranceRef, entranceClass } = useViewEntrance()

const {
  positionedNodes,
  nodePosMap,
  sceneStyle,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  handleNodeClick,
} = useStarMapScene({
  nodes: () => props.nodes,
  relations: () => props.relations,
  onSelectNode: (nodeId) => emit('selectNode', nodeId),
})
</script>


<style scoped>
/* ============================================================
   深夜食堂 · 暖琥珀
   3D 漂浮知识星图
   ============================================================ */

.sm3d-wrap {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 360px;
}

/* ---- 3D 场景容器 ---- */
.sm3d-scene {
  width: min(360px, 82vw);
  height: min(360px, 82vw);
  position: relative;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  perspective: 800px;
  perspective-origin: 50% 50%;
}

.sm3d-scene:active {
  cursor: grabbing;
}

.sm3d-inner {
  width: 100%;
  height: 100%;
  position: relative;
  transform-style: preserve-3d;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ---- SVG 连线 ---- */
.sm3d-links {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: translateZ(0);
  pointer-events: none;
}

.sm3d-link {
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base);
}

.sm3d-link:hover {
  opacity: 0.5 !important;
}

/* ---- 3D 节点 ---- */
.sm3d-node {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 32px;
  height: 32px;
  margin-left: -16px;
  margin-top: -16px;
  cursor: pointer;
  transform-style: preserve-3d;
  opacity: var(--node-opacity, 0.8);
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base);
}

.sm3d-node:hover {
  opacity: 1 !important;
}

.sm3d-node:hover .sm3d-node-label {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

.sm3d-node-core {
  position: absolute;
  inset: var(--hf-s-sm);
  border-radius: 50%;
  background: var(--node-color, var(--accent));
  box-shadow: 0 0 8px var(--node-color, #d4a574);
  transform: scale(var(--node-scale, 1));
  transition: transform var(--hf-motion-md) var(--hf-ease-base);
}

.sm3d-node:hover .sm3d-node-core {
  transform: scale(1.3);
}

.sm3d-node-ring {
  position: absolute;
  inset: var(--hf-s-xxs);
  border-radius: 50%;
  border: 1.5px solid var(--node-color, var(--accent));
  opacity: 0.3;
  transform: scale(var(--node-scale, 1));
}

.sm3d-node-label {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%) translateY(-4px);
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.6);
  white-space: nowrap;
  opacity: 0;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  pointer-events: none;
  text-shadow: 0 1px 4px rgba(var(--hf-black-rgb), 0.8);
  font-family: var(--font-heading-en);
}

/* ---- 中心光晕 ---- */
.sm3d-center-glow {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 120px;
  height: 120px;
  margin-left: -60px;
  margin-top: -60px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.03) 0%, transparent 70%);
  pointer-events: none;
  transform: translateZ(-60px);
}

/* ---- 入场动画 ---- */
.view-entrance > [data-enter] {
  opacity: 0;
  transform: translateY(16px) scale(0.95);
  transition: opacity calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth),
              transform calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth);
}

.view-entrance.enter-to > [data-enter] {
  opacity: 1;
  transform: translateY(0) scale(1);
}
</style>