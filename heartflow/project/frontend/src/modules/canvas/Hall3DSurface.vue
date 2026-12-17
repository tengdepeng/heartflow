<template>
  <div ref="rootRef" class="hall-3d-surface" aria-label="3D 正厅 · 单间可点触">
    <canvas ref="canvasRef" class="hall-3d-canvas" aria-hidden="true"></canvas>

    <!-- 物件标注：键盘可达、与 3D 物件同一热点（点击直接进入对应房间） -->
    <div v-if="ready && !error" class="hall-labels">
      <button
        v-for="o in OBJECTS"
        :key="o.id"
        type="button"
        class="hall-label"
        :class="{ 'is-active': hoveredId === o.id }"
        :style="labelStyle(o.id)"
        :aria-label="`进入${o.name}（${o.hint}）`"
        @mouseenter="setHovered(o.id)"
        @mouseleave="setHovered(null)"
        @focus="setHovered(o.id)"
        @blur="setHovered(null)"
        @click="enter(o)"
      >
        <span class="hall-label-dot" aria-hidden="true"></span>
        <span class="hall-label-name">{{ o.name }}</span>
        <span class="hall-label-hint">{{ o.hint }}</span>
      </button>
    </div>

    <!-- WebGL 不可用时的纯 DOM 降级：仍能进入各功能 -->
    <div v-if="error" class="hall-fallback" role="status">
      <p class="hall-fallback-title">3D 正厅暂不可用</p>
      <p class="hall-fallback-sub">当前设备未启用 WebGL，可直接进入：</p>
      <div class="hall-fallback-list">
        <button v-for="o in OBJECTS" :key="o.id" type="button" class="hall-fallback-btn" @click="enter(o)">
          {{ o.name }} · {{ o.hint }}
        </button>
      </div>
    </div>

    <div class="surface-hint">3D 正厅 · 拖拽环视 ±25° · 点击物件进入 · 长按空白唤出切换</div>
  </div>
</template>

<script setup lang="ts">
// ============================================================
// 中层交互面 · 3D 正厅（单间宋明正厅 · 物件即入口）
// 修复要点（2026-12）：
//   1. 从「6 座建筑的宅院沙盘」改为一间 8×6m 正厅剖面，斜 45° 固定视点；
//   2. 拖拽只允许水平 ±25°、俯仰小范围，不做全向 OrbitControls，避免迷失与廉价沙盘感；
//   3. 书案/茶席/纸窗/卧榻/书架 五个具体物件即导航热点，hover 浮起描金 + 名称，
//      点击（或点标注）直接进入功能并收回屏风；
//   4. 按需渲染：静止不跑 rAF，仅拖拽 / hover 变化 / resize 时渲染一帧；DPR 上限 1.5；
//      移动端与低算力设备自动关抗锯齿；无 WebGL 时降级为 DOM 入口；
//   5. three.js 随本异步组件按需拆包，屏风态零成本。
// ============================================================

import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import * as THREE from 'three'
import { useConfigStore } from '../../stores/config'

type HallObjectId = 'desk' | 'tea' | 'window' | 'couch' | 'shelf'

interface HallObject {
  id: HallObjectId
  name: string
  hint: string
  path: string
}

const OBJECTS: HallObject[] = [
  { id: 'desk', name: '书案', hint: '研习思考', path: '/study' },
  { id: 'tea', name: '茶席', hint: '心流专注', path: '/' },
  { id: 'window', name: '纸窗', hint: '时序脉络', path: '/timeline' },
  { id: 'couch', name: '卧榻', hint: '休憩安放', path: '/rest' },
  { id: 'shelf', name: '书架', hint: '阅读沉淀', path: '/reading' },
]

// 世界锚点（标注投影 + 悬停光圈 + 碰撞体中心）
const LAYOUT: Record<HallObjectId, { anchor: [number, number, number]; ring: [number, number, number]; radius: number }> = {
  desk: { anchor: [-1.6, 1.38, -1.3], ring: [-1.6, 0.02, -1.3], radius: 1.0 },
  tea: { anchor: [1.65, 1.1, -0.75], ring: [1.65, 0.02, -0.75], radius: 0.82 },
  window: { anchor: [-2.2, 2.82, -2.95], ring: [-2.2, 0.02, -2.35], radius: 0.72 },
  couch: { anchor: [-2.75, 1.1, 1.65], ring: [-2.75, 0.02, 1.65], radius: 0.92 },
  shelf: { anchor: [2.55, 2.5, -2.45], ring: [2.55, 0.02, -2.25], radius: 0.78 },
}

// 视角基准：斜 45° 固定机位 + 水平 ±25° 受限环视
const BASE_AZIMUTH = 0.66
const BASE_POLAR = 1.02
const MAX_AZIMUTH_DELTA = (25 * Math.PI) / 180
const MAX_POLAR_DELTA = 0.09
const BASE_RADIUS = 11.6
const TARGET = new THREE.Vector3(0, 1.05, -0.15)

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
const error = ref(false)
const hoveredId = ref<HallObjectId | null>(null)
const labelPos = reactive<Record<string, { x: number; y: number }>>({})

const router = useRouter()
const configStore = useConfigStore()

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let raycaster: THREE.Raycaster | null = null
let pickMeshes: THREE.Mesh[] = []
let rings = new Map<HallObjectId, THREE.Object3D>()
let anchorVecs = new Map<HallObjectId, THREE.Vector3>()
let sharedHit: HTMLElement | null = null
let resizeObs: ResizeObserver | null = null
let disposed = false
let renderQueued = false
let rafId = 0

let azimuth = BASE_AZIMUTH
let polar = BASE_POLAR
let drag: { id: number; lastX: number; lastY: number; moved: boolean } | null = null
let suppressClick = false

function labelStyle(id: HallObjectId) {
  const p = labelPos[id]
  if (!p) return { opacity: 0, left: '0', top: '0' }
  return {
    opacity: 1,
    left: '0',
    top: '0',
    transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`,
  }
}

function enter(o: HallObject) {
  configStore.setSurfaceState('screen')
  void router.push(o.path)
}

function setHovered(id: HallObjectId | null) {
  if (hoveredId.value === id) return
  hoveredId.value = id
  rings.forEach((ring, key) => { ring.visible = key === id })
  requestRender()
}

// ---------- 场景搭建 ----------

const MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>()
function std(color: number, opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number; transparent?: boolean; opacity?: number } = {}) {
  const key = `${color}-${JSON.stringify(opts)}`
  const hit = MAT_CACHE.get(key)
  if (hit) return hit
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.88,
    metalness: opts.metalness ?? 0.02,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  })
  MAT_CACHE.set(key, m)
  return m
}

function box(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  color: number,
  x: number, y: number, z: number,
  opts?: Parameters<typeof std>[1],
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color, opts))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function cylinder(
  parent: THREE.Object3D,
  rTop: number, rBottom: number, h: number, seg: number,
  color: number,
  x: number, y: number, z: number,
  opts?: Parameters<typeof std>[1],
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), std(color, opts))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function buildRoom() {
  const s = new THREE.Scene()
  s.background = null

  // 灯光：暖纸窗主光 + 顶部环境 + 灯笼补光（均无阴影，省 GPU）
  s.add(new THREE.HemisphereLight(0xf4e2c4, 0x17120e, 1.15))
  const key = new THREE.DirectionalLight(0xffd8a0, 2.1)
  key.position.set(-3.2, 5.5, 3.2)
  s.add(key)
  const lanternLight = new THREE.PointLight(0xffb066, 7.5, 8, 2)
  lanternLight.position.set(1.65, 2.45, 0.55)
  s.add(lanternLight)

  // 地面 / 墙体 / 梁柱
  box(s, 8.4, 0.2, 6.4, 0x1d1712, 0, -0.1, 0, { roughness: 0.95 })
  box(s, 8.4, 3.4, 0.18, 0x2c231b, 0, 1.7, -3.12)
  box(s, 0.18, 3.4, 6.4, 0x2a2119, -4.12, 1.7, 0)
  // 墙裙
  box(s, 8.0, 0.85, 0.06, 0x382b20, 0, 0.425, -3.0)
  box(s, 0.06, 0.85, 6.0, 0x35291e, -4.0, 0.425, 0)
  // 顶部横梁与四角柱
  box(s, 8.4, 0.18, 0.24, 0x4a3627, 0, 3.36, -3.0)
  box(s, 0.24, 0.18, 6.4, 0x4a3627, -4.0, 3.36, 0)
  for (const [px, pz] of [[-3.95, -2.95], [3.95, -2.95], [-3.95, 2.95], [3.95, 2.95]] as const) {
    box(s, 0.24, 3.3, 0.24, 0x4b3728, px, 1.65, pz)
  }
  // 席毡（压住中心视觉，避免地面空旷）
  const rug = box(s, 4.8, 0.02, 3.2, 0x2f2923, 0.05, 0.011, 0.35, { roughness: 1 })
  rug.receiveShadow = false

  // 纸窗（后墙左侧）：暖光面 + 木格
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.5),
    new THREE.MeshBasicMaterial({ color: 0xf0cf98, transparent: true, opacity: 0.94 }),
  )
  glow.position.set(-2.2, 1.85, -3.015)
  s.add(glow)
  // 外框
  box(s, 1.95, 0.08, 0.12, 0x4a3627, -2.2, 2.64, -2.98)
  box(s, 1.95, 0.08, 0.12, 0x4a3627, -2.2, 1.06, -2.98)
  box(s, 0.08, 1.66, 0.12, 0x4a3627, -3.16, 1.85, -2.98)
  box(s, 0.08, 1.66, 0.12, 0x4a3627, -1.24, 1.85, -2.98)
  // 窗棂格（细木条）
  for (const gx of [-2.82, -2.2, -1.58]) {
    box(s, 0.035, 1.5, 0.09, 0x5a4330, gx, 1.85, -2.97)
  }
  for (const gy of [1.36, 1.85, 2.34]) {
    box(s, 1.75, 0.035, 0.09, 0x5a4330, -2.2, gy, -2.97)
  }

  // 吊灯（暖点缀）
  cylinder(s, 0.012, 0.012, 0.75, 6, 0x2c231b, 1.65, 2.98, 0.55, { roughness: 1 })
  cylinder(s, 0.2, 0.28, 0.3, 8, 0xf0b070, 1.65, 2.55, 0.55, { emissive: 0xff9d4a, emissiveIntensity: 0.9, roughness: 0.6 })

  // ---- 物件 1：书案（中心偏左，纸窗下） ----
  box(s, 2.1, 0.09, 0.92, 0x6b4a31, -1.6, 0.82, -1.3)
  box(s, 1.88, 0.12, 0.72, 0x4f3724, -1.6, 0.72, -1.3)
  box(s, 0.12, 0.8, 0.78, 0x533a27, -2.48, 0.4, -1.3)
  box(s, 0.12, 0.8, 0.78, 0x533a27, -0.72, 0.4, -1.3)
  // 镇纸 / 宣纸 / 砚台 / 笔
  box(s, 0.78, 0.02, 0.38, 0xe8dcc3, -1.88, 0.877, -1.26, { roughness: 0.95 })
  box(s, 0.16, 0.03, 0.05, 0x3a2a1f, -2.3, 0.892, -1.1)
  box(s, 0.24, 0.035, 0.17, 0x1b1b1f, -1.42, 0.885, -1.42, { roughness: 0.5 })
  const brush = cylinder(s, 0.012, 0.012, 0.42, 6, 0x3a2a1f, -1.05, 0.895, -1.32, { roughness: 0.7 })
  brush.rotation.z = 0.52
  brush.rotation.x = 0.18

  // ---- 物件 2：茶席（右中） ----
  box(s, 2.15, 0.02, 1.35, 0x352e26, 1.65, 0.018, -0.75, { roughness: 1 })
  box(s, 1.5, 0.08, 0.82, 0x5c402b, 1.65, 0.42, -0.75)
  box(s, 1.28, 0.1, 0.64, 0x4a3323, 1.65, 0.33, -0.75)
  for (const [lx, lz] of [[0.95, -1.12], [2.35, -1.12], [0.95, -0.38], [2.35, -0.38]] as const) {
    box(s, 0.08, 0.36, 0.08, 0x4a3323, lx, 0.18, lz)
  }
  // 茶盘 + 壶 + 两盏
  box(s, 0.92, 0.025, 0.5, 0x3f2d1f, 1.65, 0.473, -0.75)
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), std(0x8fa89a, { roughness: 0.55 }))
  teapot.scale.set(1, 0.82, 1)
  teapot.position.set(1.4, 0.61, -0.78)
  s.add(teapot)
  cylinder(s, 0.02, 0.012, 0.16, 6, 0x8fa89a, 1.56, 0.62, -0.78).rotation.z = -0.9
  cylinder(s, 0.055, 0.055, 0.025, 12, 0x8fa89a, 1.4, 0.74, -0.78)
  cylinder(s, 0.06, 0.045, 0.075, 12, 0x9fb3a5, 1.88, 0.52, -0.62, { roughness: 0.5 })
  cylinder(s, 0.06, 0.045, 0.075, 12, 0x9fb3a5, 2.04, 0.52, -0.82, { roughness: 0.5 })

  // ---- 物件 3：卧榻（左前） ----
  box(s, 1.98, 0.32, 1.06, 0x4a3628, -2.75, 0.16, 1.65)
  box(s, 1.68, 0.16, 0.84, 0x6f4f40, -2.75, 0.4, 1.65, { roughness: 0.95 })
  box(s, 1.98, 0.44, 0.12, 0x4a3628, -2.75, 0.44, 2.12)
  box(s, 0.12, 0.4, 1.06, 0x4a3628, -3.68, 0.38, 1.65)
  const bolster = cylinder(s, 0.11, 0.11, 0.62, 12, 0x7c5d4b, -2.75, 0.56, 1.3, { roughness: 0.95 })
  bolster.rotation.z = Math.PI / 2

  // ---- 物件 4：书架（右后） ----
  box(s, 1.78, 2.16, 0.08, 0x36271c, 2.55, 1.1, -2.68)
  box(s, 0.11, 2.24, 0.42, 0x4a3627, 1.67, 1.12, -2.5)
  box(s, 0.11, 2.24, 0.42, 0x4a3627, 3.43, 1.12, -2.5)
  for (const sy of [0.16, 0.66, 1.16, 1.66, 2.16]) {
    box(s, 1.86, 0.06, 0.42, 0x4a3627, 2.55, sy, -2.5)
  }
  const bookColors = [0x8b6f52, 0x6f7f73, 0xb59b72, 0x7a5f52, 0x94866a, 0x5f6c78]
  for (let row = 0; row < 4; row++) {
    let bx = 1.82
    for (let i = 0; i < 7; i++) {
      const bw = 0.075 + ((i + row) % 3) * 0.02
      const bh = 0.34 + ((i * 2 + row) % 3) * 0.045
      box(s, bw, bh, 0.24, bookColors[(i + row * 2) % bookColors.length], bx + bw / 2, 0.19 + row * 0.5 + bh / 2, -2.47)
      bx += bw + 0.012
      if (bx > 3.28) break
    }
  }

  return s
}

function addPickTarget(s: THREE.Scene) {
  // 半透明命中盒：只给 Raycaster 用，不参与渲染观感
  const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  const specs: [HallObjectId, number, number, number, number, number, number][] = [
    ['desk', 2.45, 1.25, 1.25, -1.6, 0.72, -1.3],
    ['tea', 2.1, 0.85, 1.45, 1.65, 0.42, -0.75],
    ['window', 2.0, 1.75, 0.5, -2.2, 1.85, -2.9],
    ['couch', 2.1, 0.85, 1.25, -2.75, 0.38, 1.65],
    ['shelf', 1.98, 2.35, 0.75, 2.55, 1.16, -2.5],
  ]
  for (const [id, w, h, d, x, y, z] of specs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pickMat)
    m.position.set(x, y, z)
    m.userData.hallObjectId = id
    s.add(m)
    pickMeshes.push(m)
  }
}

function addRings(s: THREE.Scene) {
  for (const o of OBJECTS) {
    const layout = LAYOUT[o.id]
    const geo = new THREE.RingGeometry(layout.radius - 0.045, layout.radius, 48)
    const mat = new THREE.MeshBasicMaterial({ color: 0xd4a574, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    const ring = new THREE.Mesh(geo, mat)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(layout.ring[0], layout.ring[1], layout.ring[2])
    ring.visible = hoveredId.value === o.id
    s.add(ring)
    rings.set(o.id, ring)
  }
}

function addAnchors() {
  for (const o of OBJECTS) {
    anchorVecs.set(o.id, new THREE.Vector3(...LAYOUT[o.id].anchor))
  }
}

// ---------- 渲染（按需单帧） ----------

function updateCamera() {
  if (!camera) return
  const r = BASE_RADIUS
  const sinP = Math.sin(polar)
  camera.position.set(
    TARGET.x + r * sinP * Math.sin(azimuth),
    TARGET.y + r * Math.cos(polar),
    TARGET.z + r * sinP * Math.cos(azimuth),
  )
  camera.lookAt(TARGET)
}

function projectLabels() {
  if (!camera) return
  const w = window.innerWidth
  const h = window.innerHeight
  const v = new THREE.Vector3()
  anchorVecs.forEach((anchor, id) => {
    v.copy(anchor).project(camera!)
    const x = (v.x * 0.5 + 0.5) * w
    const y = (-v.y * 0.5 + 0.5) * h
    const prev = labelPos[id]
    if (!prev) {
      labelPos[id] = { x, y }
    } else if (Math.abs(prev.x - x) > 0.3 || Math.abs(prev.y - y) > 0.3) {
      prev.x = x
      prev.y = y
    }
  })
}

function renderFrame() {
  if (!renderer || !scene || !camera) return
  updateCamera()
  renderer.render(scene, camera)
  projectLabels()
  if (!ready.value) ready.value = true
}

function requestRender() {
  if (disposed || renderQueued || !renderer) return
  renderQueued = true
  rafId = requestAnimationFrame(() => {
    renderQueued = false
    renderFrame()
  })
}

// ---------- 交互（经由 SurfaceStage 共享命中层） ----------

function pickAt(clientX: number, clientY: number): HallObjectId | null {
  if (!raycaster || !camera) return null
  const nx = (clientX / window.innerWidth) * 2 - 1
  const ny = -(clientY / window.innerHeight) * 2 + 1
  raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera)
  const hits = raycaster.intersectObjects(pickMeshes, false)
  const id = hits[0]?.object.userData.hallObjectId as HallObjectId | undefined
  return id ?? null
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  drag = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, moved: false }
  suppressClick = false
  try { sharedHit?.setPointerCapture(e.pointerId) } catch { /* noop */ }
}

function onPointerMove(e: PointerEvent) {
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    azimuth = Math.min(BASE_AZIMUTH + MAX_AZIMUTH_DELTA, Math.max(BASE_AZIMUTH - MAX_AZIMUTH_DELTA, azimuth - dx * 0.0042))
    polar = Math.min(BASE_POLAR + MAX_POLAR_DELTA, Math.max(BASE_POLAR - MAX_POLAR_DELTA, polar + dy * 0.0016))
    requestRender()
    return
  }
  // 命中由共享 .shell-hit-layer 接管（全屏 z 更高）；标注按钮自生 pointer-events:auto
  const hit = pickAt(e.clientX, e.clientY)
  if (hit !== hoveredId.value) setHovered(hit)
}

function endDrag(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  suppressClick = drag.moved
  drag = null
  try { sharedHit?.releasePointerCapture(e.pointerId) } catch { /* noop */ }
  if (suppressClick) setTimeout(() => { suppressClick = false }, 0)
}

function onPointerLeave() {
  if (!drag) setHovered(null)
}

function onClick(e: MouseEvent) {
  if (suppressClick) return
  const id = pickAt(e.clientX, e.clientY)
  if (!id) return
  const obj = OBJECTS.find(o => o.id === id)
  if (obj) enter(obj)
}

function onResize() {
  if (!renderer || !camera) return
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / Math.max(1, h)
  camera.updateProjectionMatrix()
  requestRender()
}

onMounted(async () => {
  const canvas = canvasRef.value
  if (!canvas) return
  const w = window.innerWidth
  const h = window.innerHeight
  const lowPower = w < 768 || (navigator.hardwareConcurrency || 4) <= 4
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      alpha: true,
      powerPreference: 'low-power',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(w, h, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06

    scene = buildRoom()
    addPickTarget(scene)
    addRings(scene)
    addAnchors()

    camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 100)
    raycaster = new THREE.Raycaster()
    updateCamera()
    renderFrame()
  } catch {
    error.value = true
    ready.value = false
    renderer?.dispose()
    renderer = null
    return
  }

  if (disposed) {
    cleanup()
    return
  }

  // 共享命中层：拖拽环视 + hover + 点击物件；标注按钮自身可点
  sharedHit = (rootRef.value?.closest('.surface-stage') as HTMLElement | null)
    ?.querySelector('.shell-hit-layer') as HTMLElement | null
  if (sharedHit) {
    sharedHit.style.touchAction = 'none'
    sharedHit.addEventListener('pointerdown', onPointerDown)
    sharedHit.addEventListener('pointermove', onPointerMove)
    sharedHit.addEventListener('pointerup', endDrag)
    sharedHit.addEventListener('pointercancel', endDrag)
    sharedHit.addEventListener('pointerleave', onPointerLeave)
    sharedHit.addEventListener('click', onClick)
  }
  window.addEventListener('resize', onResize)
  resizeObs = new ResizeObserver(() => onResize())
  resizeObs.observe(document.documentElement)
})

function cleanup() {
  disposed = true
  cancelAnimationFrame(rafId)
  resizeObs?.disconnect()
  resizeObs = null
  window.removeEventListener('resize', onResize)
  if (sharedHit) {
    sharedHit.removeEventListener('pointerdown', onPointerDown)
    sharedHit.removeEventListener('pointermove', onPointerMove)
    sharedHit.removeEventListener('pointerup', endDrag)
    sharedHit.removeEventListener('pointercancel', endDrag)
    sharedHit.removeEventListener('pointerleave', onPointerLeave)
    sharedHit.removeEventListener('click', onClick)
    sharedHit.style.touchAction = ''
    sharedHit = null
  }
  pickMeshes = []
  rings.clear()
  anchorVecs.clear()
  if (scene) {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach(m => m.dispose())
      else if (mat) mat.dispose()
    })
  }
  MAT_CACHE.forEach(m => m.dispose())
  MAT_CACHE.clear()
  renderer?.dispose()
  renderer = null
  scene = null
  camera = null
  raycaster = null
}

onUnmounted(cleanup)
</script>

<style scoped>
.hall-3d-surface {
  position: fixed;
  inset: 0;
  /* 高于 SurfaceStage 的共享命中层（raised+4），否则标注按钮会被命中层盖住；
     根节点 pointer-events:none，空白处事件穿透给命中层处理拖拽/点击 */
  z-index: calc(var(--hf-z-raised) + 5);
  pointer-events: none;
  overflow: hidden;
  background:
    radial-gradient(120% 90% at 28% 8%, #241c15 0%, #14110e 52%, #080808 100%);
}
.hall-3d-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}
.hall-labels {
  position: fixed;
  inset: 0;
  pointer-events: none;
}
.hall-label {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(212, 165, 116, 0.28);
  background: rgba(14, 11, 9, 0.72);
  color: #efe0c7;
  font-size: var(--hf-f-xs);
  line-height: 1;
  letter-spacing: 0.4px;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
}
.hall-label:hover,
.hall-label:focus-visible,
.hall-label.is-active {
  border-color: rgba(212, 165, 116, 0.86);
  background: rgba(46, 33, 22, 0.9);
  color: #fff3de;
}
.hall-label-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent, #d4a574);
  box-shadow: 0 0 8px rgba(212, 165, 116, 0.7);
}
.hall-label-hint {
  color: rgba(239, 224, 199, 0.52);
  font-size: var(--hf-f-xs);
  margin-left: 2px;
}
.surface-hint {
  position: fixed;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: color-mix(in srgb, var(--accent-text, var(--accent)) 80%, transparent);
  background: rgba(8, 11, 20, 0.5);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  backdrop-filter: blur(4px);
  pointer-events: none;
  opacity: 0.7;
  white-space: nowrap;
}
.hall-fallback {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #efe0c7;
  padding: 24px;
  text-align: center;
  pointer-events: auto;
}
.hall-fallback-title { margin: 0; font-size: 16px; letter-spacing: 1px; }
.hall-fallback-sub { margin: 0; font-size: var(--hf-f-sm); opacity: 0.68; }
.hall-fallback-list { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 6px; }
.hall-fallback-btn {
  padding: 8px 14px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(212, 165, 116, 0.35);
  background: rgba(24, 19, 15, 0.85);
  color: #efe0c7;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.hall-fallback-btn:hover,
.hall-fallback-btn:focus-visible { border-color: rgba(212, 165, 116, 0.9); }

@media (max-width: 640px) {
  .hall-label { padding: 5px 8px; }
  .hall-label-hint { display: none; }
  .surface-hint { font-size: 11px; bottom: 78px; }
}
</style>