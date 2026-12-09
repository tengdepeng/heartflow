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

  let scene: THREE.Scene
  let camera: THREE.PerspectiveCamera
  let renderer: THREE.WebGLRenderer
  let controls: OrbitControls
  let root: THREE.Group
  let raycaster: THREE.Raycaster
  let pointer: THREE.Vector2
  let raf = 0
  let initialized = false
  let dragging = false
  let tween: { from: THREE.Quaternion; to: THREE.Quaternion; start: number } | null = null

  const meshes: THREE.Mesh[] = []
  const byId = new Map<string, THREE.Mesh>()
  const labels: THREE.Sprite[] = []
  const iconSprites: THREE.Sprite[] = []
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = []

  function makeLabel(text: string, color: string): THREE.Sprite {
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 72
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, 320, 72)
    ctx.font = '600 30px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0,0,0,0.9)'
    ctx.shadowBlur = 8
    ctx.fillStyle = color
    ctx.fillText(text, 160, 36)
    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
    const sprite = new THREE.Sprite(material)
    sprite.scale.set(2.6, 0.58, 1)
    disposables.push(texture, material)
    return sprite
  }

  /** 节点图标：把房间 emoji / 字形画到 canvas 贴图，贴在球面上，近看能辨认 */
  function makeNodeIcon(icon: string, color: string): THREE.Sprite {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, 128, 128)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '74px system-ui, "Segoe UI Emoji", sans-serif'
    ctx.fillStyle = color
    ctx.fillText(icon || '◇', 64, 68)
    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
    const sprite = new THREE.Sprite(material)
    sprite.scale.set(0.42, 0.42, 1)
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
    labels.length = 0
    iconSprites.length = 0
    byId.clear()

    const list = nodes()
    list.forEach((node, i) => {
      const pos = spherePoint(i, list.length)
      const isMain = node.group !== 'world'
      const size = node.group === 'home' ? 0.26 : isMain ? 0.23 : 0.15
      const color = node.group === 'home' ? '#8ec5ff' : isMain ? '#e6b980' : '#b9a98d'

      const geo = new THREE.SphereGeometry(size, 16, 16)
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.copy(pos)
      mesh.userData = { id: node.id, baseScale: 1 }
      root.add(mesh)
      meshes.push(mesh)
      byId.set(node.id, mesh)
      disposables.push(geo, mat)

      const glowGeo = new THREE.SphereGeometry(size * 2.6, 12, 12)
      const glowMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14 })
      const glow = new THREE.Mesh(glowGeo, glowMat)
      glow.position.copy(pos)
      root.add(glow)
      disposables.push(glowGeo, glowMat)

      const iconSprite = makeNodeIcon(node.icon, color)
      iconSprite.position.copy(pos.clone().multiplyScalar(1.012))
      iconSprite.userData = { id: node.id }
      root.add(iconSprite)
      iconSprites.push(iconSprite)

      const label = makeLabel(node.name, color)
      label.position.copy(pos.clone().multiplyScalar(1.24))
      label.userData = { id: node.id }
      root.add(label)
      labels.push(label)
    })
  }

  function focusById(id: string | null) {
    if (!root || !camera || !controls) return
    if (!id) {
      tween = { from: root.quaternion.clone(), to: new THREE.Quaternion(), start: performance.now() }
      meshes.forEach(m => {
        m.scale.setScalar(1)
        ;(m.material as THREE.MeshBasicMaterial).opacity = 0.92
      })
      iconSprites.forEach(s => s.scale.set(0.42, 0.42, 1))
      return
    }
    const mesh = byId.get(id)
    if (!mesh) return
    const dir = mesh.position.clone().normalize()
    const camDir = camera.position.clone().sub(controls.target).normalize()
    const to = new THREE.Quaternion().setFromUnitVectors(dir, camDir)
    tween = { from: root.quaternion.clone(), to, start: performance.now() }
    meshes.forEach(m => {
      const on = m.userData.id === id
      m.scale.setScalar(on ? 2.4 : 0.5)
      ;(m.material as THREE.MeshBasicMaterial).opacity = on ? 1 : 0.26
    })
    iconSprites.forEach(s => {
      const on = s.userData.id === id
      s.scale.setScalar(on ? 1.1 : 0.3)
    })
  }

  function onCanvasClick(event: MouseEvent) {
    if (!renderer || !raycaster || dragging) return
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const hits = raycaster.intersectObjects(meshes)
    if (!hits.length) {
      onFocus(null)
      return
    }
    const id = hits[0].object.userData.id as string
    if (id === focusedId.value) onEnter(id)
    else onFocus(id)
  }

  /** 球完整入镜所需相机距离：按窄边视野反推，标签外延算 1.35 倍半径 */
  function fitDistance(w: number, h: number): number {
    const vFov = (camera.fov * Math.PI) / 180
    const need = SPHERE_RADIUS * 1.15
    const aspect = w / h
    const distV = need / Math.tan(vFov / 2)
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
    const distH = need / Math.tan(hFov / 2)
    return Math.min(30, Math.max(11, Math.max(distV, distH)))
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

  function animate() {
    raf = requestAnimationFrame(animate)
    controls.update()
    if (tween) {
      const p = Math.min(1, (performance.now() - tween.start) / 720)
      const eased = 1 - Math.pow(1 - p, 3)
      root.quaternion.slerpQuaternions(tween.from, tween.to, eased)
      if (p >= 1) tween = null
    } else if (!focusedId.value && !dragging) {
      root.rotateY(0.0011)
    }

    // 背面剔除 + 屏幕空间避让：先按朝向相机程度排序，近的优先占位，重叠的让位
    const camDir = camera.position.clone().sub(controls.target).normalize()
    const w = containerRef.value?.clientWidth || 600
    const h = containerRef.value?.clientHeight || 600
    const placed: Array<{ x: number; y: number }> = []
    const labelEntries = labels.map(label => {
      const mesh = byId.get(label.userData.id as string)
      if (!mesh) return { label, front: -1, x: 0, y: 0 }
      const worldDir = mesh.position.clone().applyQuaternion(root.quaternion).normalize()
      const front = worldDir.dot(camDir)
      const worldPos = mesh.position.clone().applyQuaternion(root.quaternion).project(camera)
      return {
        label,
        front,
        x: (worldPos.x * 0.5 + 0.5) * w,
        y: (-worldPos.y * 0.5 + 0.5) * h,
      }
    }).sort((a, b) => b.front - a.front)

    const isIcon = (s: THREE.Sprite) => iconSprites.includes(s)
    for (const { label, front, x, y } of labelEntries) {
      const focused = label.userData.id === focusedId.value
      const visible = front > 0.15 || focused
      let show = visible
      if (show && !focused) {
        const icon = isIcon(label)
        // 贴边文字会被容器裁掉半个字：整块隐去，不显示残字
        const edge = icon ? 30 : 96
        if (x < edge || x > w - edge) show = false
        else {
          const minDist = icon ? 20 : 118
          if (placed.some(p => Math.abs(p.x - x) < minDist * 0.7 && Math.abs(p.y - y) < minDist * 0.45)) show = false
          else placed.push({ x, y })
        }
      }
      label.visible = show
      ;(label.material as THREE.SpriteMaterial).opacity = focused ? 1 : show ? (isIcon(label) ? 1 : 0.85) : 0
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
    camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 200)
    camera.position.set(0, 2.5, fitDistance(w, h))

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      webglFailed.value = true
      return
    }
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x000000, 0)
    el.appendChild(renderer.domElement)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.rotateSpeed = 0.55
    controls.minDistance = 9
    controls.maxDistance = 26
    controls.enablePan = false
    controls.addEventListener('start', () => { dragging = true })
    controls.addEventListener('end', () => { dragging = false })

    raycaster = new THREE.Raycaster()
    pointer = new THREE.Vector2()

    root = new THREE.Group()
    scene.add(root)

    // 经纬网格：淡线勾出球体，强化「三维星球」而非平面图
    const wireGeo = new THREE.SphereGeometry(SPHERE_RADIUS, 24, 16)
    const wireMat = new THREE.MeshBasicMaterial({ color: 0xd4a574, wireframe: true, transparent: true, opacity: 0.07 })
    root.add(new THREE.Mesh(wireGeo, wireMat))
    disposables.push(wireGeo, wireMat)

    // 中心核心：心流
    const coreGeo = new THREE.SphereGeometry(0.62, 32, 32)
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xe8d0a6 })
    scene.add(new THREE.Mesh(coreGeo, coreMat))
    disposables.push(coreGeo, coreMat)
    const haloGeo = new THREE.SphereGeometry(1.3, 24, 24)
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xd4a574, transparent: true, opacity: 0.1 })
    scene.add(new THREE.Mesh(haloGeo, haloMat))
    disposables.push(haloGeo, haloMat)

    buildNodes()
    renderer.domElement.addEventListener('click', onCanvasClick)
    window.addEventListener('resize', onResize)
    animate()
  }

  watch(() => nodes().length, () => { if (root) buildNodes() })
  watch(focusedId, id => focusById(id))
  // 星盘覆盖层是 v-if + Transition：组件挂载时容器尚未存在，必须等 ref 出现再初始化
  watch(containerRef, (el) => { if (el) initScene() }, { immediate: true })

  onMounted(initScene)
  onBeforeUnmount(() => {
    if (raf) cancelAnimationFrame(raf)
    controls?.dispose()
    if (renderer) {
      renderer.domElement.removeEventListener('click', onCanvasClick)
      renderer.dispose()
      renderer.domElement.remove()
    }
    window.removeEventListener('resize', onResize)
    disposables.forEach(d => d.dispose())
  })

  return { webglFailed }
}
