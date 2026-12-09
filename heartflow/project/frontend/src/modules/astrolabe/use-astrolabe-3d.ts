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

  function makeLabel(text: string, color: string): THREE.Sprite {
    const canvas = document.createElement('canvas')
    canvas.width = 384
    canvas.height = 84
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, 384, 84)
    // 半透明胶囊底：让字在任何背景上都清楚，又不过分抢戏
    const label = text || '◇'
    ctx.font = '500 28px system-ui, sans-serif'
    const tw = ctx.measureText(label).width
    const pw = Math.min(378, tw + 34)
    const x = 192 - pw / 2
    ctx.fillStyle = 'rgba(12,10,9,0.62)'
    ctx.beginPath()
    ctx.roundRect(x, 16, pw, 52, 26)
    ctx.fill()
    ctx.strokeStyle = 'rgba(212,165,116,0.16)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.font = '500 28px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(label, 192, 43, 360)
    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
    const sprite = new THREE.Sprite(material)
    sprite.scale.set(2.8, 0.61, 1)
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
      const size = node.group === 'home' ? 0.3 : isMain ? 0.26 : 0.17
      const color = node.group === 'home' ? '#7fd4ff' : isMain ? '#ffd08a' : '#e8c9a0'

      const geo = new THREE.SphereGeometry(size, 20, 20)
      const mat = new THREE.MeshBasicMaterial({ color })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.copy(pos)
      mesh.userData = { id: node.id, baseScale: 1 }
      root.add(mesh)
      meshes.push(mesh)
      byId.set(node.id, mesh)
      disposables.push(geo, mat)

      // 柔光晕：分群强弱有别，家/主链路更亮，世界房间克制
      const glow = makeGlow(color, node.group === 'world' ? 0.22 : 0.42)
      glow.position.copy(pos)
      glow.scale.setScalar(size * (node.group === 'world' ? 5.5 : 6.5))
      glow.renderOrder = -1
      root.add(glow)

      const iconSprite = makeNodeIcon(node.icon, color)
      iconSprite.position.copy(pos.clone().multiplyScalar(1.012))
      iconSprite.userData = { id: node.id }
      iconSprite.renderOrder = 2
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
      meshes.forEach(m => m.scale.setScalar(1))
      iconSprites.forEach(s => s.scale.set(0.42, 0.42, 1))
      return
    }
    const mesh = byId.get(id)
    if (!mesh) return
    const dir = mesh.position.clone().normalize()
    const camDir = camera.position.clone().sub(controls.target).normalize()
    const to = new THREE.Quaternion().setFromUnitVectors(dir, camDir)
    tween = { from: root.quaternion.clone(), to, start: performance.now() }
    meshes.forEach(m => m.scale.setScalar(m.userData.id === id ? 2.4 : 0.5))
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

    // 稀疏经纬线：12 经 6 纬，只勾轮廓不织蜘蛛网
    const gridMat = new THREE.LineBasicMaterial({ color: 0xd4a574, transparent: true, opacity: 0.09 })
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

    // 大气边缘辉光：球体轮廓柔光，强化立体纵深（克制，不洗白节点）
    const rim = makeGlow('#7fa8d4', 0.18)
    rim.scale.setScalar(SPHERE_RADIUS * 2.9)
    scene.add(rim)

    // 中心核心：暖金玉珠 + 柔光（控制在核心附近，勿吞掉周围节点）
    const core = makeGlow('#ffd9a0', 0.5)
    core.scale.setScalar(2.2)
    scene.add(core)
    const coreGeo = new THREE.SphereGeometry(0.66, 32, 32)
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe4bb })
    scene.add(new THREE.Mesh(coreGeo, coreMat))
    disposables.push(coreGeo, coreMat)

    // 背景星尘：近处大星点，营造纵深
    const dustGeo = new THREE.BufferGeometry()
    const dust = new Float32Array(240 * 3)
    for (let i = 0; i < 240; i++) {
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
