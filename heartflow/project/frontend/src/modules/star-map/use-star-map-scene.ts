import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { KnowledgeNode, KnowledgeRelation } from '../knowledge/types'
import { computePositionedNodes, buildNodePosMap } from './star-map-layout'

export interface UseStarMapSceneDeps {
  nodes: () => KnowledgeNode[]
  relations: () => KnowledgeRelation[]
  onSelectNode: (nodeId: string) => void
}

/**
 * 3D 星图场景交互：自动旋转 + 指针拖拽 + 位置派生
 * 纯视图状态，不触碰 store；布局计算见 star-map-layout.ts
 */
export function useStarMapScene(deps: UseStarMapSceneDeps) {
  const getNodes = deps.nodes
  const getRelations = deps.relations

  const positionedNodes = computed(() => computePositionedNodes(getNodes(), getRelations()))

  const nodePosMap = computed(() => buildNodePosMap(positionedNodes.value))

  const rotX = ref(15)
  const rotY = ref(0)
  const isDragging = ref(false)
  const dragStart = { x: 0, y: 0 }
  const dragRot = { x: 0, y: 0 }

  const sceneStyle = computed(() => ({
    transform: `rotateX(${rotX.value}deg) rotateY(${rotY.value}deg)`,
    transition: isDragging.value
      ? 'none'
      : 'transform 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
  }))

  let autoRotateTimer: ReturnType<typeof requestAnimationFrame> | null = null

  function startAutoRotate(): void {
    stopAutoRotate()
    const step = (): void => {
      if (!isDragging.value) {
        rotY.value += 0.12
      }
      autoRotateTimer = requestAnimationFrame(step)
    }
    autoRotateTimer = requestAnimationFrame(step)
  }

  function stopAutoRotate(): void {
    if (autoRotateTimer !== null) {
      cancelAnimationFrame(autoRotateTimer)
      autoRotateTimer = null
    }
  }

  onMounted(() => {
    startAutoRotate()
  })

  onUnmounted(() => {
    stopAutoRotate()
  })

  function onPointerDown(e: PointerEvent): void {
    isDragging.value = true
    dragStart.x = e.clientX
    dragStart.y = e.clientY
    dragRot.x = rotX.value
    dragRot.y = rotY.value
  }

  function onPointerMove(e: PointerEvent): void {
    if (!isDragging.value) return
    const dx = e.clientX - dragStart.x
    const dy = e.clientY - dragStart.y
    rotY.value = dragRot.y + dx * 0.5
    rotX.value = Math.max(-60, Math.min(60, dragRot.x - dy * 0.5))
  }

  function onPointerUp(): void {
    isDragging.value = false
  }

  function handleNodeClick(nodeId: string): void {
    deps.onSelectNode(nodeId)
  }

  return {
    positionedNodes,
    nodePosMap,
    sceneStyle,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    handleNodeClick,
  }
}
