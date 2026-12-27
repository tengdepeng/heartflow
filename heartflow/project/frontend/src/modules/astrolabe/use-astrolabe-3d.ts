// ============================================================
// 天星盘 · 真 3D 球体场景（Three.js）
// 房间按 Fibonacci 球面均匀分布；拖拽 OrbitControls 转动星球；
// 点节点 → 球面旋转把该房间转到相机正面并放大；WebGL 失败降级 2D。
// 复用项目已有 globe 模块的 OrbitControls / Raycaster / CanvasTexture 范式。
// ============================================================

import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export interface Astrolabe3DNode {
  id: string
  name: string
  icon: string
  group: 'main' | 'world' | 'home'
}

export interface Astrolabe3DDeps {
  containerRef: Ref<HTMLDivElement | undefined>
  nodes: () => Astrolabe3DNode[]
  focusedId: Ref<string | null>
  webglFailed: Ref<boolean>
  onFocus: (id: string | null) => void
  onEnter: (id: string) => void
}

const SPHERE_RADIUS = 5

/**
 * 分群语义色板：家=冷青 / 主链路=暖金 / 世界=雾蓝灰。
 * 主次靠色温与明度区分——暖色前进、冷灰后退，一眼读出「核心→分支」层级。
 */
const GROUP_COLORS = {
  home: { node: '#8fe3ff', label: '#bfefff', glow: '#6fd0ff' },
  main: { node: '#ffd28a', label: '#ffe0b0', glow: '#ffb95e' },
  world: { node: '#b9c8d8', label: '#d3dde8', glow: '#8fa8c4' },
} as const

/** Fibonacci 球面：N 个点均匀铺满球面，无极点拥挤 */
function spherePoint(i: number, n: number): THREE.Vector3 {
  const phi = Math.acos(1 - (2 * (i + 0.5)) / n)
  const theta = Math.PI * (1 + Math.sqrt(5)) * i
  return new THREE.Vector3(
    SPHERE_RADIUS * Math.sin(phi) * Math.cos(theta),
    SPHERE_RADIUS * Math.cos(phi),
    SPHERE_RADIUS * Math.sin(phi) * Math.sin(theta),
  )
}

export function useAstrolabe3D(deps: Astrolabe3DDeps) {
  const { containerRef, nodes, focusedId, webglFailed, onFocus, onEnter } = deps
  const reduceMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  let scene: THREE.Scene
  let camera: THREE.PerspectiveCamera
  let renderer: THREE.WebGLRenderer
  let controls: OrbitControls
  let root: THREE.Group
  let mandala: THREE.Group | null = null
  let raycaster: THREE.Raycaster
  let pointer: THREE.Vector2
  let raf = 0
  let initialized = false
  let dragging = false
  let tween: { from: THREE.Quaternion; to: THREE.Quaternion; start: number } | null = null

  const meshes: THREE.Mesh[] = []
  const hitMeshes: THREE.Mesh[] = []
  const byId = new Map<string, THREE.Mesh>()
  let resizeObserver: ResizeObserver | null = null
  let lastFrame = 0
  const labels: THREE.Sprite[] = []
  const iconSprites: THREE.Sprite[] = []
  const glows: THREE.Sprite[] = []
  let hoveredId: string | null = null
  let constellation: THREE.Group | null = null
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = []

  /** 径向渐变光晕精灵：替代半透明实心球，叠出来是柔光而不是灰硬币 */
  function makeGlow(color: string, opacity: number): THREE.Sprite {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    const c = new THREE.Color(color)
    const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`
    grad.addColorStop(0, `rgba(${rgb},0.85)`)
    grad.addColorStop(0.28, `rgba(${rgb},0.32)`)
    grad.addColorStop(0.62, `rgba(${rgb},0.08)`)
    grad.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity, depthTest: false, blending: THREE.AdditiveBlending })
    const sprite = new THREE.Sprite(material)
    disposables.push(texture, material)
    return sprite
  }

  function makeLabel(text: string, color: string, emphasis: 'home' | 'main' | 'world'): THREE.Sprite {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 116
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, 512, 116)
    const label = text || '◇'
    // 排版层级：主链路/家 600/38px 暖金描边；世界 400/29px 收敛半透明
    const strong = emphasis !== 'world'
    const fontSize = emphasis === 'home' ? 40 : strong ? 36 : 32
    const weight = strong ? 600 : 400
    ctx.font = `${weight} ${fontSize}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`
    const tw = ctx.measureText(label).width
    const pw = Math.min(492, tw + 64)
    const x = 256 - pw / 2
    // 毛玻璃胶囊底：深墨半透明 + 极细描边，确保压在星球/星尘上仍清晰
    ctx.fillStyle = strong ? 'rgba(18, 14, 10, 0.78)' : 'rgba(12, 14, 20, 0.62)'
    ctx.beginPath()
    ctx.roundRect(x, 22, pw, 72, 36)
    ctx.fill()
    ctx.strokeStyle = strong ? 'rgba(226, 190, 130, 0.42)' : 'rgba(160, 180, 205, 0.2)'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (strong) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)'
      ctx.shadowBlur = 8
    }
    ctx.fillStyle = color
    ctx.fillText(label, 256, 60, 464)
    ctx.shadowBlur = 0
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false })
    const sprite = new THREE.Sprite(material)
    // 所有房间名都有标签精灵，是否显示由每帧屏幕空间避让决定；世界房间仅在空闲位置浮现
    // 标牌在 600px 高画布上的实际字高约 11-13px；画布留透明边，故世界宽度取可读值
    sprite.scale.set(strong ? 5.0 : 4.2, strong ? 1.12 : 1.02, 1)
    sprite.renderOrder = 3
    disposables.push(texture, material)
    return sprite
  }

  /** 节点图标：一枚克制的玻璃星子 —— 深墨玻璃底 + 细金环 + 柔化后的房间符号 */
  function makeNodeIcon(icon: string, color: string, group: Astrolabe3DNode['group']): THREE.Sprite {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 160
    const ctx = canvas.getContext('2d')!
    const cx = 80
    const cy = 80
    ctx.clearRect(0, 0, 160, 160)
    // 玻璃底：径向渐变 + 极细内描边，暗背景上有通透的宝石质感而不是灰硬币
    const glass = ctx.createRadialGradient(cx - 20, cy - 24, 4, cx, cy, 60)
    glass.addColorStop(0, 'rgba(56, 52, 46, 0.9)')
    glass.addColorStop(0.55, 'rgba(24, 23, 27, 0.88)')
    glass.addColorStop(1, 'rgba(12, 12, 16, 0.92)')
    ctx.beginPath()
    ctx.arc(cx, cy, 57, 0, Math.PI * 2)
    ctx.fillStyle = glass
    ctx.fill()
    // 外环：主链路/家是暖金细环，世界房间是冷银细环且更淡
    const ringColor = group === 'world' ? 'rgba(164, 186, 208, 0.46)' : color
    ctx.beginPath()
    ctx.arc(cx, cy, 57, 0, Math.PI * 2)
    ctx.lineWidth = group === 'world' ? 2.2 : 2.8
    ctx.strokeStyle = ringColor
    ctx.globalAlpha = group === 'world' ? 0.62 : 0.85
    ctx.stroke()
    ctx.globalAlpha = 1
    // 左上高光弧 + 右下暗弧，形成受光球面
    ctx.beginPath()
    ctx.arc(cx, cy, 51, Math.PI * 1.02, Math.PI * 1.48)
    ctx.lineWidth = 2.4
    ctx.strokeStyle = 'rgba(255, 240, 220, 0.32)'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, 51, Math.PI * 0.08, Math.PI * 0.46)
    ctx.lineWidth = 1.6
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)'
    ctx.stroke()
    // 符号：居中略收小，保持房间可辨识度同时不抢球体结构
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '56px system-ui, "Segoe UI Emoji", sans-serif'
    ctx.fillStyle = '#f5ecdc'
    ctx.globalAlpha = group === 'world' ? 0.86 : 0.96
    ctx.fillText(icon || '◇', cx, cy + 4)
    ctx.globalAlpha = 1
    // 世界房间再压一层冷调薄雾，弱化 emoji 的原色冲突，让主次层级一眼可读
    if (group === 'world') {
      ctx.globalCompositeOperation = 'source-atop'
      ctx.fillStyle = 'rgba(14, 18, 26, 0.16)'
      ctx.beginPath()
      ctx.arc(cx, cy, 57, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false })
    const sprite = new THREE.Sprite(material)
    const base = group === 'home' ? 0.95 : group === 'main' ? 0.86 : 0.72
    sprite.scale.set(base, base, 1)
    sprite.userData.baseScale = base
    sprite.renderOrder = 2
    disposables.push(texture, material)
    return sprite
  }

  function buildNodes() {
    for (const m of meshes) {
      root.remove(m)
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
    meshes.length = 0
    for (const h of hitMeshes) {
      root.remove(h)
      h.geometry.dispose()
      ;(h.material as THREE.Material).dispose()
    }
    hitMeshes.length = 0
    for (const s of [...iconSprites, ...labels, ...glows]) {
      root.remove(s)
      const mat = s.material as THREE.SpriteMaterial
      mat.map?.dispose()
      mat.dispose()
    }
    labels.length = 0
    iconSprites.length = 0
    glows.length = 0
    hoveredId = null
    byId.clear()
    if (constellation) {
      root.remove(constellation)
      constellation.traverse(o => { if (o instanceof THREE.Line) o.geometry.dispose() })
      constellation = null
    }

    const list = nodes()
    list.forEach((node, i) => {
      const pos = spherePoint(i, list.length)
      const palette = GROUP_COLORS[node.group]
      const size = node.group === 'home' ? 0.34 : node.group === 'main' ? 0.3 : 0.21

      const geo = new THREE.SphereGeometry(size, 16, 16)
      const mat = new THREE.MeshBasicMaterial({ color: palette.node })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.copy(pos)
      mesh.userData = { id: node.id, baseScale: 1 }
      root.add(mesh)
      meshes.push(mesh)
      byId.set(node.id, mesh)
      disposables.push(geo, mat)

      // 独立放大的不可见命中球：手机手指也能稳稳点中每个房间
      const hitGeo = new THREE.SphereGeometry(0.6, 8, 8)
      const hitMat = new THREE.MeshBasicMaterial({ visible: false })
      const hit = new THREE.Mesh(hitGeo, hitMat)
      hit.position.copy(pos)
      hit.userData = { id: node.id }
      root.add(hit)
      hitMeshes.push(hit)
      disposables.push(hitGeo, hitMat)

      // 柔光晕：分群强弱有别，家/主链路更亮，世界房间克制
      const glowBaseOpacity = node.group === 'world' ? 0.2 : 0.4
      const glow = makeGlow(palette.glow, glowBaseOpacity)
      glow.position.copy(pos)
      glow.scale.setScalar(size * (node.group === 'world' ? 4.8 : 6.0))
      glow.renderOrder = -1
      glow.userData = { id: node.id, baseOpacity: glowBaseOpacity }
      root.add(glow)
      glows.push(glow)

      const iconSprite = makeNodeIcon(node.icon, palette.node, node.group)
      iconSprite.position.copy(pos.clone().multiplyScalar(1.02))
      iconSprite.userData = { id: node.id, group: node.group, baseScale: iconSprite.userData.baseScale }
      iconSprite.renderOrder = 2
      root.add(iconSprite)
      iconSprites.push(iconSprite)

      const label = makeLabel(node.name, palette.label, node.group)
      label.position.copy(pos.clone().multiplyScalar(1.16))
      label.userData = { id: node.id, group: node.group }
      root.add(label)
      labels.push(label)
    })

    // 星座连线：家→主链路首尾链→世界房间挂最近的主节点，读得出「星座拓扑」
    constellation = new THREE.Group()
    const mainPositions: THREE.Vector3[] = []
    const allAnchors: THREE.Vector3[] = []
    list.forEach((node, i) => {
      const p = spherePoint(i, list.length)
      if (node.group === 'main') mainPositions.push(p)
      if (node.group === 'main' || node.group === 'home') allAnchors.push(p)
    })
    const lineMat = new THREE.LineBasicMaterial({ color: 0x8fa8c4, transparent: true, opacity: 0.07 })

    const addLine = (a: THREE.Vector3, b: THREE.Vector3) => {
      const g = new THREE.BufferGeometry().setFromPoints([a, b])
      constellation!.add(new THREE.Line(g, lineMat))
      disposables.push(g)
    }
    // 主链路按顺序串成链
    for (let i = 1; i < mainPositions.length; i++) addLine(mainPositions[i - 1], mainPositions[i])
    // 每 3 个世界房间取 1 个连到最近的主/家节点，稀疏取样避免满屏辐射线
    list.forEach((node, i) => {
      if (node.group !== 'world' || i % 3 !== 0) return
      const p = spherePoint(i, list.length)
      let nearest = allAnchors[0]
      let best = -Infinity
      for (const a of allAnchors) {
        const dot = a.clone().normalize().dot(p.clone().normalize())
        if (dot > best) { best = dot; nearest = a }
      }
      if (nearest) addLine(p, nearest)
    })
    root.add(constellation)
    disposables.push(lineMat)
  }

  function focusById(id: string | null) {
    if (!root || !camera || !controls) return
    if (!id) {
      tween = { from: root.quaternion.clone(), to: new THREE.Quaternion(), start: performance.now() }
      meshes.forEach(m => m.scale.setScalar(1))
      iconSprites.forEach(s => {
        const base = (s.userData.baseScale as number) || 0.64
        s.scale.set(base, base, 1)
      })
      return
    }
    const mesh = byId.get(id)
    if (!mesh) return
    const dir = mesh.position.clone().normalize()
    const camDir = camera.position.clone().sub(controls.target).normalize()
    const to = new THREE.Quaternion().setFromUnitVectors(dir, camDir)
    tween = { from: root.quaternion.clone(), to, start: performance.now() }
    meshes.forEach(m => m.scale.setScalar(m.userData.id === id ? 2.2 : 0.55))
    iconSprites.forEach(s => {
      const on = s.userData.id === id
      const base = (s.userData.baseScale as number) || 0.64
      s.scale.setScalar(on ? base * 1.85 : base * 0.82)
    })
  }

  function pickId(event: PointerEvent | MouseEvent): string | null {
    if (!renderer || !raycaster) return null
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const camDir = camera.position.clone().sub(controls.target).normalize()
    const hits = raycaster.intersectObjects(hitMeshes).filter(h => {
      const id = h.object.userData.id as string
      if (id === focusedId.value) return true
      const mesh = byId.get(id)
      if (!mesh) return false
      const worldDir = mesh.position.clone().applyQuaternion(root.quaternion).normalize()
      return worldDir.dot(camDir) > 0.06
    })
    return hits.length ? (hits[0].object.userData.id as string) : null
  }

  function onCanvasClick(event: MouseEvent) {
    if (!renderer || !raycaster || dragging) return
    const id = pickId(event)
    if (!id) {
      onFocus(null)
      return
    }
    if (id === focusedId.value) onEnter(id)
    else onFocus(id)
  }

  function onPointerMove(event: PointerEvent) {
    if (!renderer || dragging) return
    const id = pickId(event)
    hoveredId = id
    renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
  }

  function onPointerLeave() {
    hoveredId = null
    if (renderer) renderer.domElement.style.cursor = 'grab'
  }

  /** 球完整入镜所需相机距离：按窄边视野反推，标签外延算 1.35 倍半径 */
  function fitDistance(w: number, h: number): number {
    const vFov = (camera.fov * Math.PI) / 180
    // 留出 26% 边缘余量，保证图标徽章和聚焦态不再贴边裁切
    const need = SPHERE_RADIUS * 1.27
    const aspect = w / h
    const distV = need / Math.tan(vFov / 2)
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
    const distH = need / Math.tan(hFov / 2)
    return Math.max(12, Math.min(64, Math.max(distV, distH)))
  }

  function onResize() {
    const el = containerRef.value
    if (!el || !renderer || !camera) return
    const w = el.clientWidth || 600
    const h = el.clientHeight || 600
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    // 保持当前视角方向，只把距离调到能完整装下球
    const dir = camera.position.clone().sub(controls.target).normalize()
    camera.position.copy(controls.target).add(dir.multiplyScalar(fitDistance(w, h)))
    controls.update()
  }

  function animate(now = performance.now()) {
    raf = requestAnimationFrame(animate)
    // 30fps 节流：星盘是氛围视图，30fps 足够顺滑，显著降低 WebView GPU / CPU 占用
    if (now - lastFrame < 31) return
    lastFrame = now
    controls.update()
    if (tween) {
      const p = Math.min(1, (performance.now() - tween.start) / 720)
      const eased = 1 - Math.pow(1 - p, 3)
      root.quaternion.slerpQuaternions(tween.from, tween.to, eased)
      if (p >= 1) tween = null
    } else if (!focusedId.value && !dragging && !reduceMotion) {
      root.rotateY(0.0016)
    }
    if (mandala && !reduceMotion) mandala.rotation.z += 0.0016

    // 背面剔除 + 屏幕空间避让：图标/光晕/名称全部参与，只显示面向相机的正半球
    const camDir = camera.position.clone().sub(controls.target).normalize()
    const w = containerRef.value?.clientWidth || 600
    const h = containerRef.value?.clientHeight || 600
    const labelById = new Map(labels.map(l => [l.userData.id as string, l]))
    const glowById = new Map(glows.map(g => [g.userData.id as string, g]))
    const infos = iconSprites.map(s => {
      const id = s.userData.id as string
      const mesh = byId.get(id)
      if (!mesh) return null
      const worldDir = mesh.position.clone().applyQuaternion(root.quaternion).normalize()
      const front = worldDir.dot(camDir)
      const worldPos = mesh.position.clone().applyQuaternion(root.quaternion).project(camera)
      const focused = id === focusedId.value
      const hovered = id === hoveredId
      const labelRadius = focused ? 1.34 : hovered ? 1.26 : 1.16
      const labelPos = mesh.position.clone().multiplyScalar(labelRadius).applyQuaternion(root.quaternion).project(camera)
      return {
        id,
        group: s.userData.group as Astrolabe3DNode['group'],
        icon: s,
        label: labelById.get(id)!,
        glow: glowById.get(id),
        front,
        x: (worldPos.x * 0.5 + 0.5) * w,
        y: (-worldPos.y * 0.5 + 0.5) * h,
        lx: (labelPos.x * 0.5 + 0.5) * w,
        ly: (-labelPos.y * 0.5 + 0.5) * h,
        labelRadius,
      }
    }).filter(Boolean) as Array<{
      id: string; group: Astrolabe3DNode['group']; icon: THREE.Sprite; label: THREE.Sprite
      glow?: THREE.Sprite; front: number; x: number; y: number; lx: number; ly: number; labelRadius: number
    }>

    // 标签优先级：聚焦 > 悬停 > 家 > 主链路 > 世界房间；同级靠近正面者优先
    const rank = (g: Astrolabe3DNode['group']) => (g === 'home' ? 2 : g === 'main' ? 1 : 0)
    const sorted = [...infos].sort((a, b) => {
      const pa = (a.id === focusedId.value ? 4 : 0) + (a.id === hoveredId ? 3 : 0) + rank(a.group)
      const pb = (b.id === focusedId.value ? 4 : 0) + (b.id === hoveredId ? 3 : 0) + rank(b.group)
      return pb - pa || b.front - a.front
    })
    const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = []

    // 第一遍：球芯/图标/光晕（正半球可见；背面的球芯与图标一并隐藏，避免透出白色圆点）
    for (const info of infos) {
      const { id, icon, glow, front, x, y } = info
      const focused = id === focusedId.value
      const hoveredItem = id === hoveredId
      const base = (icon.userData.baseScale as number) || 0.86
      const iconShow = focused || (front > 0.06 && x > 22 && x < w - 22 && y > 22 && y < h - 18)
      const mesh = byId.get(id)
      if (mesh) mesh.visible = iconShow
      icon.visible = iconShow
      ;(icon.material as THREE.SpriteMaterial).opacity = iconShow ? (focused || hoveredItem ? 1 : front > 0.32 ? 1 : 0.68) : 0
      if (!focused) {
        const scaleMul = hoveredItem ? 1.16 : 1
        icon.scale.set(base * scaleMul, base * scaleMul, 1)
      }
      if (glow) {
        const glowShow = focused || hoveredItem || (front > 0.03 && x > 0 && x < w && y > 0 && y < h)
        glow.visible = glowShow
        ;(glow.material as THREE.SpriteMaterial).opacity = glowShow
          ? ((glow.userData.baseOpacity as number) || 0.25) * (focused ? 1.5 : hoveredItem ? 1.35 : 1)
          : 0
      }
    }

    // 第二遍：名称标签 —— 按标签真实投影位置判定边界与避让，保证不压叠、不贴边、不钻底栏
    for (const info of sorted) {
      const { id, group, label, front, lx, ly, labelRadius } = info
      const focused = id === focusedId.value
      const hoveredItem = id === hoveredId
      const basePos = byId.get(id)?.position
      if (basePos) label.position.copy(basePos).multiplyScalar(labelRadius)
      const strong = group !== 'world'
      const bw = strong ? 122 : 96
      const bh = strong ? 30 : 24
      let show = false
      // 聚焦节点转到球心正前方后，名称交给右下聚焦卡，避免标牌盖住放大的徽章与曼陀罗
      if (focused) {
        show = false
      } else if (hoveredItem) {
        show = true
      } else if (
        front > (strong ? 0.12 : 0.34) &&
        lx > bw / 2 + 12 && lx < w - bw / 2 - 12 &&
        ly > 40 && ly < h - 62
      ) {
        const box = { x1: lx - bw / 2 - 4, x2: lx + bw / 2 + 4, y1: ly - bh / 2 - 3, y2: ly + bh / 2 + 3 }
        const collides = placed.some(p => !(box.x2 < p.x1 || box.x1 > p.x2 || box.y2 < p.y1 || box.y1 > p.y2))
        show = !collides
        if (show) placed.push(box)
      }
      label.visible = show
      ;(label.material as THREE.SpriteMaterial).opacity = show ? (hoveredItem ? 1 : strong ? 0.94 : 0.78) : 0
    }

    renderer.render(scene, camera)
  }

  function initScene() {
    const el = containerRef.value
    if (!el || initialized) return
    initialized = true
    const w = el.clientWidth || 600
    const h = el.clientHeight || 600

    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 200)
    camera.position.set(0, 0.5, fitDistance(w, h))

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' })
    } catch {
      webglFailed.value = true
      return
    }
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.setClearColor(0x000000, 0)
    el.appendChild(renderer.domElement)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.rotateSpeed = 0.55
    controls.minDistance = 10
    controls.maxDistance = 72
    controls.enablePan = false
    controls.enableZoom = false
    controls.addEventListener('start', () => { dragging = true })
    controls.addEventListener('end', () => { dragging = false })

    raycaster = new THREE.Raycaster()
    pointer = new THREE.Vector2()

    root = new THREE.Group()
    scene.add(root)

    // 稀疏经纬线：12 经 6 纬，只勾轮廓不织蜘蛛网
    const gridMat = new THREE.LineBasicMaterial({ color: 0xd4a574, transparent: true, opacity: 0.055 })
    for (let i = 0; i < 12; i++) {
      const pts: THREE.Vector3[] = []
      const lng = (i / 12) * Math.PI * 2
      for (let j = 0; j <= 48; j++) {
        const lat = -Math.PI / 2 + (j / 48) * Math.PI
        pts.push(new THREE.Vector3(
          SPHERE_RADIUS * Math.cos(lat) * Math.cos(lng),
          SPHERE_RADIUS * Math.sin(lat),
          SPHERE_RADIUS * Math.cos(lat) * Math.sin(lng),
        ))
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      root.add(new THREE.Line(g, gridMat))
      disposables.push(g)
    }
    for (let i = 1; i < 6; i++) {
      const pts: THREE.Vector3[] = []
      const lat = -Math.PI / 2 + (i / 6) * Math.PI
      for (let j = 0; j <= 64; j++) {
        const lng = (j / 64) * Math.PI * 2
        pts.push(new THREE.Vector3(
          SPHERE_RADIUS * Math.cos(lat) * Math.cos(lng),
          SPHERE_RADIUS * Math.sin(lat),
          SPHERE_RADIUS * Math.cos(lat) * Math.sin(lng),
        ))
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      root.add(new THREE.Line(g, gridMat))
      disposables.push(g)
    }
    disposables.push(gridMat)

    // 混天仪星环：三道极细金环交叉成天球骨架，让「星盘」一眼成形
    const armillary = new THREE.Group()
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe2c08a, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    const ringGeo = new THREE.TorusGeometry(SPHERE_RADIUS + 0.08, 0.012, 5, 240)
    const r1 = new THREE.Mesh(ringGeo, ringMat)
    const r2 = new THREE.Mesh(ringGeo, ringMat)
    r2.rotation.x = Math.PI / 2
    const r3 = new THREE.Mesh(ringGeo, ringMat)
    r3.rotation.set(Math.PI * 0.32, Math.PI * 0.18, 0.42)
    armillary.add(r1, r2, r3)
    scene.add(armillary)
    disposables.push(ringGeo, ringMat)

    // 大气菲涅尔罩：只亮球体边缘的一圈冷金薄光，取代生硬的均匀描边
    const atmoGeo = new THREE.SphereGeometry(SPHERE_RADIUS + 0.18, 48, 32)
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xd9b884) },
        uCool: { value: new THREE.Color(0x6f93c4) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          vPos = position;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uCool;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 3.4);
          float upper = clamp(vPos.y / 5.2 * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uCool, uColor, upper);
          gl_FragColor = vec4(col, rim * 0.5);
        }
      `,
    })
    scene.add(new THREE.Mesh(atmoGeo, atmoMat))
    disposables.push(atmoGeo, atmoMat)

    // 球心柔光（极淡，只托底不抢中心曼陀罗）
    const rim = makeGlow('#7fa8d4', 0.16)
    rim.scale.setScalar(SPHERE_RADIUS * 2.9)
    scene.add(rim)

    // 中心核心：曼陀罗同心光环 + 小玉珠，取代纯白圆盘
    mandala = new THREE.Group()
    const core = makeGlow('#ffd9a0', 0.34)
    core.scale.setScalar(2.6)
    mandala.add(core)
    for (const [r, opacity, rot] of [[1.02, 0.5, 0], [0.84, 0.32, 0.4], [0.62, 0.22, 0.9]]) {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2
        pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0))
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      const m = new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity })
      const ring = new THREE.Line(g, m)
      ring.rotation.z = rot
      mandala.add(ring)
      disposables.push(g, m)
    }
    const coreGeo = new THREE.SphereGeometry(0.34, 32, 32)
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xf3d7a8 })
    mandala.add(new THREE.Mesh(coreGeo, coreMat))
    disposables.push(coreGeo, coreMat)
    scene.add(mandala)

    // 背景星尘：近处大星点，营造纵深（数量收敛，降低移动端点精灵开销）
    const dustGeo = new THREE.BufferGeometry()
    const dust = new Float32Array(150 * 3)
    for (let i = 0; i < 150; i++) {
      const r = 22 + Math.random() * 26
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      dust[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      dust[i * 3 + 1] = r * Math.cos(phi)
      dust[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3))
    const dustMat = new THREE.PointsMaterial({ color: 0xd9c9a8, size: 0.09, transparent: true, opacity: 0.5 })
    scene.add(new THREE.Points(dustGeo, dustMat))
    disposables.push(dustGeo, dustMat)

    buildNodes()
    renderer.domElement.addEventListener('click', onCanvasClick)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('resize', onResize)
    // 容器尺寸变化（HUD 占位 / 地址栏收放 / 横竖屏切换）时同步重算相机与画布
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => onResize())
      resizeObserver.observe(el)
    }
    animate()
  }

  watch(() => nodes().length, () => { if (root) buildNodes() })
  watch(focusedId, id => focusById(id))
  // 星盘覆盖层是 v-if + Transition：组件挂载时容器尚未存在，必须等 ref 出现再初始化
  watch(containerRef, (el) => { if (el) initScene() }, { immediate: true })

  onMounted(initScene)
  onBeforeUnmount(() => {
    if (raf) cancelAnimationFrame(raf)
    resizeObserver?.disconnect()
    resizeObserver = null
    controls?.dispose()
    if (renderer) {
      renderer.domElement.removeEventListener('click', onCanvasClick)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
      renderer.dispose()
      renderer.domElement.remove()
    }
    window.removeEventListener('resize', onResize)
    disposables.forEach(d => d.dispose())
  })

  return { webglFailed }
}
