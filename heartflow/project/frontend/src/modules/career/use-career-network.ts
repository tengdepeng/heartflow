// 业脉 · Canvas 脉络图（环形布局 / 形状绘制 / 连线 / 探照光 / 数据联动重绘）
import { nextTick, onMounted, ref, watch, type Ref } from 'vue'
import type { CareerConnection, CareerContact as Contact } from './career'
import { CONNECTION_TYPES, NODE_TYPE_DEFS, type NetworkNode } from './career-view-data'

export function getTierRadius(tier: string): number {
  switch (tier) {
    case 'core': return 60
    case 'active': return 120
    case 'extended': return 180
    case 'edge': return 240
    default: return 150
  }
}

export function getTierNodeSize(tier: string): number {
  switch (tier) {
    case 'core': return 14
    case 'active': return 11
    case 'extended': return 9
    case 'edge': return 7
    default: return 9
  }
}

// ---- 绘制不同形状的节点 ----
function drawShapeNode(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, size: number,
  shape: NetworkNode['shape'], color: string
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.globalAlpha = 0.45
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5

  switch (shape) {
    case 'diamond': {
      ctx.beginPath()
      ctx.moveTo(0, -size)
      ctx.lineTo(size, 0)
      ctx.lineTo(0, size)
      ctx.lineTo(-size, 0)
      ctx.closePath()
      break
    }
    case 'triangle': {
      ctx.beginPath()
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.87, size * 0.5)
      ctx.lineTo(-size * 0.87, size * 0.5)
      ctx.closePath()
      break
    }
    case 'square': {
      ctx.beginPath()
      ctx.rect(-size * 0.7, -size * 0.7, size * 1.4, size * 1.4)
      break
    }
    case 'pentagon': {
      ctx.beginPath()
      for (let i = 0; i < 5; i++) {
        const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2
        const px = Math.cos(angle) * size
        const py = Math.sin(angle) * size
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
    case 'hexagon': {
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const angle = (i * 2 * Math.PI) / 6 - Math.PI / 6
        const px = Math.cos(angle) * size
        const py = Math.sin(angle) * size
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
    case 'star': {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2
        const r = i % 2 === 0 ? size : size * 0.45
        const px = Math.cos(angle) * r
        const py = Math.sin(angle) * r
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
    default: { // circle
      ctx.beginPath()
      ctx.arc(0, 0, size * 0.7, 0, Math.PI * 2)
      break
    }
  }

  ctx.fill()
  ctx.globalAlpha = 1
  ctx.stroke()
  ctx.restore()
}

export function useCareerNetwork(contacts: Ref<Contact[]>, connections: Ref<CareerConnection[]>) {
  const canvasEl = ref<HTMLCanvasElement | null>(null)
  const networkCanvasContainer = ref<HTMLElement | null>(null)
  const canvasWidth = ref(640)
  const canvasHeight = ref(480)

  function drawNetwork() {
    const canvas = canvasEl.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvasWidth.value, canvasHeight.value)

    // 计算节点位置（环形布局）
    const nodes: NetworkNode[] = contacts.value.map((c, i) => {
      const angle = (i / Math.max(contacts.value.length, 1)) * Math.PI * 2 - Math.PI / 2
      const radius = getTierRadius(c.tier)
      const nodeTypeDef = NODE_TYPE_DEFS.find(t => t.id === c.nodeType) || NODE_TYPE_DEFS[1]
      return {
        x: canvasWidth.value / 2 + Math.cos(angle) * radius,
        y: canvasHeight.value / 2 + Math.sin(angle) * radius,
        radius: getTierNodeSize(c.tier),
        color: nodeTypeDef.color,
        name: c.name,
        role: c.role,
        tier: c.tier,
        nodeType: c.nodeType,
        shape: nodeTypeDef.shape,
      }
    })

    // 绘制显式连接线
    for (const conn of connections.value) {
      const fromNode = nodes.find((_, i) => contacts.value[i]?.id === conn.fromId)
      const toNode = nodes.find((_, i) => contacts.value[i]?.id === conn.toId)
      if (!fromNode || !toNode) continue
      const connDef = CONNECTION_TYPES.find(c => c.type === conn.type) || CONNECTION_TYPES[0]
      ctx.beginPath()
      ctx.moveTo(fromNode.x, fromNode.y)
      ctx.lineTo(toNode.x, toNode.y)
      ctx.strokeStyle = connDef.color
      ctx.lineWidth = connDef.width
      ctx.globalAlpha = 0.18
      if ('dash' in connDef && connDef.dash) ctx.setLineDash(connDef.dash)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }

    // 绘制节点（使用不同形状）
    for (const node of nodes) {
      drawShapeNode(ctx, node.x, node.y, node.radius, node.shape, node.color)

      // 节点名称
      ctx.fillStyle = 'rgba(232, 224, 216, 0.5)'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(node.name, node.x, node.y + node.radius + 14)
    }
  }

  // 探照光 - 鼠标悬停
  function handleCanvasHover(e: MouseEvent) {
    const rect = canvasEl.value?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const canvas = canvasEl.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // 重绘
    drawNetwork()
    // 添加探照光效果
    ctx.beginPath()
    ctx.arc(mx, my, 50, 0, Math.PI * 2)
    const gradient = ctx.createRadialGradient(mx, my, 0, mx, my, 50)
    gradient.addColorStop(0, 'rgba(232, 224, 216, 0.06)')
    gradient.addColorStop(1, 'rgba(232, 224, 216, 0)')
    ctx.fillStyle = gradient
    ctx.fill()
  }

  function handleCanvasLeave() {
    drawNetwork()
  }

  onMounted(() => {
    void nextTick(() => drawNetwork())
  })

  watch(contacts, () => {
    void nextTick(() => drawNetwork())
  }, { deep: true })

  watch(connections, () => {
    void nextTick(() => drawNetwork())
  }, { deep: true })

  return {
    canvasEl, networkCanvasContainer, canvasWidth, canvasHeight,
    drawNetwork, handleCanvasHover, handleCanvasLeave,
  }
}
