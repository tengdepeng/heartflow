<template>
  <div ref="rootRef" class="hall-3d-surface" aria-label="3D 院落 · 可环视可点触">
    <canvas ref="canvasRef" class="hall-3d-canvas" aria-hidden="true"></canvas>

    <!-- 院落标注：键盘可达、与 3D 区域同一热点（点击进入对应房间 / 影壁收回屏风） -->
    <div v-if="ready && !error" class="hall-labels">
      <button
        v-for="z in ZONES"
        :key="z.id"
        type="button"
        class="hall-label"
        :class="{ 'is-active': hoveredId === z.id }"
        :style="labelStyle(z.id)"
        :aria-label="zoneAria(z)"
        @mouseenter="setHovered(z.id)"
        @mouseleave="setHovered(null)"
        @focus="setHovered(z.id)"
        @blur="setHovered(null)"
        @click="enter(z)"
      >
        <span class="hall-label-dot" aria-hidden="true"></span>
        <span class="hall-label-name">{{ z.name }}</span>
        <span class="hall-label-hint">{{ z.hint }}</span>
      </button>
    </div>

    <!-- WebGL 不可用时的纯 DOM 降级：仍能进入各功能 -->
    <div v-if="error" class="hall-fallback" role="status">
      <p class="hall-fallback-title">3D 院落暂不可用</p>
      <p class="hall-fallback-sub">当前设备未启用 WebGL，可直接进入：</p>
      <div class="hall-fallback-list">
        <button v-for="z in ZONES" :key="z.id" type="button" class="hall-fallback-btn" @click="enter(z)">
          {{ z.name }} · {{ z.hint }}
        </button>
      </div>
    </div>

    <div class="surface-hint">3D 院落 · 拖拽环视 ±22° · 点建筑 / 院落进入</div>
  </div>
</template>

<script setup lang="ts">
// ============================================================
// 中层交互面 · 3D 院落（宋明留白风微缩庭院 · 建筑/院落即入口）
// 走查后按用户反馈重做：不是室内单间，而是完整院子——
//   后墙/侧墙/前矮墙围合的院落，中轴正堂 + 东西厢房 + 后花园 + 影壁 + 角门，
//   中央石板庭院、松树、石灯、竹影；斜 45° 固定机位，拖拽仅水平 ±22° / 俯仰小范围。
// 交互：影壁→收回屏风；前院→心流 `/`；正堂→研习 `/study`；
//       西厢→阅读 `/reading`；后院→休息 `/rest`；角门→时间线 `/timeline`。
// 性能：静止不跑 rAF（仅拖拽 / hover / resize / 视口变化渲一帧）；DPR ≤ 1.5；
//       低算力/移动端关抗锯齿；按视口宽高比自适应相机距离（竖屏不裁切、不挤标注）；
//       three.js 随本异步组件拆包，屏风态零成本；无 WebGL 降级为 DOM 入口。
// ============================================================

import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import * as THREE from 'three'
import { useConfigStore } from '../../stores/config'

type ZoneId = 'screen' | 'front' | 'hall' | 'west' | 'back' | 'corner'

interface CourtyardZone {
  id: ZoneId
  name: string
  hint: string
  /** 缺省表示特殊动作（影壁→收回屏风） */
  path?: string
}

const ZONES: CourtyardZone[] = [
  { id: 'screen', name: '影壁', hint: '回到屏风' },
  { id: 'front', name: '前院', hint: '心流专注', path: '/' },
  { id: 'hall', name: '正堂', hint: '研习思考', path: '/study' },
  { id: 'west', name: '西厢', hint: '阅读沉淀', path: '/reading' },
  { id: 'back', name: '后院', hint: '休憩安放', path: '/rest' },
  { id: 'corner', name: '角门', hint: '时序脉络', path: '/timeline' },
]

function zoneAria(z: CourtyardZone) {
  return z.path ? `进入${z.name}（${z.hint}）` : `${z.name} · ${z.hint}`
}

// 世界锚点（标注投影 + 悬停光圈中心 + 半径）
const LAYOUT: Record<ZoneId, { anchor: [number, number, number]; ring: [number, number, number]; radius: number }> = {
  screen: { anchor: [3.2, 2.65, 4.15], ring: [3.2, 0.085, 4.1], radius: 1.25 },
  front: { anchor: [-0.5, 0.72, 1.15], ring: [0, 0.085, 1.0], radius: 2.35 },
  hall: { anchor: [0, 3.68, -3.55], ring: [0, 0.085, -2.25], radius: 2.95 },
  west: { anchor: [-4.92, 2.85, -0.3], ring: [-4.92, 0.085, -0.3], radius: 1.85 },
  back: { anchor: [4.15, 2.05, -3.55], ring: [4.15, 0.085, -3.4], radius: 1.45 },
  corner: { anchor: [4.95, 2.5, 5.05], ring: [5.35, 0.085, 3.5], radius: 1.2 },
}

// 视角基准：斜 45° 固定机位 + 水平 ±22° 受限环视
const BASE_AZIMUTH = 0.62
const BASE_POLAR = 1.0
const MAX_AZIMUTH_DELTA = (22 * Math.PI) / 180
const MAX_POLAR_DELTA = 0.07
const BASE_RADIUS = 16.8
const BASE_FOV = 34
// 院落含檐口与标注的包围半宽/半高（世界单位）：窄屏（竖屏手机）按水平视场推远相机
const SCENE_FIT_HALF_W = 10.1
const SCENE_FIT_HALF_H = 6.3
const TARGET = new THREE.Vector3(0, 1.05, 0.55)

function fittedRadius(aspect: number) {
  const vTan = Math.tan((BASE_FOV * Math.PI) / 360)
  const hTan = Math.max(0.01, vTan * aspect)
  const needW = SCENE_FIT_HALF_W / hTan
  const needH = SCENE_FIT_HALF_H / vTan
  return Math.min(72, Math.max(BASE_RADIUS, needW, needH))
}

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
const error = ref(false)
const hoveredId = ref<ZoneId | null>(null)
const labelPos = reactive<Record<string, { x: number; y: number }>>({})

const router = useRouter()
const configStore = useConfigStore()

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let raycaster: THREE.Raycaster | null = null
let pickMeshes: THREE.Mesh[] = []
let rings = new Map<ZoneId, THREE.Object3D>()
let anchorVecs = new Map<ZoneId, THREE.Vector3>()
let sharedHit: HTMLElement | null = null
let resizeObs: ResizeObserver | null = null
let disposed = false
let renderQueued = false
let rafId = 0

let azimuth = BASE_AZIMUTH
let polar = BASE_POLAR
let drag: { id: number; lastX: number; lastY: number; moved: boolean } | null = null
let suppressClick = false

function labelStyle(id: ZoneId) {
  const p = labelPos[id]
  if (!p) return { opacity: 0, left: '0', top: '0' }
  return {
    opacity: 1,
    left: '0',
    top: '0',
    transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`,
  }
}

function enter(z: CourtyardZone) {
  configStore.setSurfaceState('screen')
  if (z.path) void router.push(z.path)
}

function setHovered(id: ZoneId | null) {
  if (hoveredId.value === id) return
  hoveredId.value = id
  rings.forEach((ring, key) => { ring.visible = key === id })
  requestRender()
}

// ---------- 场景搭建 ----------

const WALL = 0x9a8c76
const WOOD = 0x4a3427
const ROOF = 0x232a32
const STONE = 0x5c5952

const MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>()
function std(
  color: number,
  opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number; transparent?: boolean; opacity?: number; flatShading?: boolean; side?: THREE.Side } = {},
) {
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
    flatShading: opts.flatShading ?? false,
    side: opts.side ?? THREE.FrontSide,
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

/** 四坡屋顶（梯形谷面 + 正脊）：宋明深灰瓦 + 浅木正脊 */
function hipRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  h: number,
  x: number, y: number, z: number,
  color = ROOF,
) {
  const hw = w / 2
  const hd = d / 2
  const rw = w * 0.3
  const pos = new Float32Array([
    // 后坡
    -hw, 0, -hd, hw, 0, -hd, rw, h, 0,
    -hw, 0, -hd, rw, h, 0, -rw, h, 0,
    // 前坡
    hw, 0, hd, -hw, 0, hd, -rw, h, 0,
    hw, 0, hd, -rw, h, 0, rw, h, 0,
    // 左坡
    -hw, 0, hd, -hw, 0, -hd, -rw, h, 0,
    // 右坡
    hw, 0, -hd, hw, 0, hd, rw, h, 0,
  ])
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color,
    roughness: 0.92,
    metalness: 0.03,
    side: THREE.DoubleSide,
    flatShading: true,
  }))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  // 正脊与两端吻兽意象
  box(parent, rw * 2 + 0.28, 0.12, 0.16, 0x8b7659, x, y + h + 0.02, z)
  box(parent, 0.16, 0.22, 0.16, 0x8b7659, x - rw - 0.12, y + h + 0.08, z)
  box(parent, 0.16, 0.22, 0.16, 0x8b7659, x + rw + 0.12, y + h + 0.08, z)
  return mesh
}

/** 发光纸窗 + 木棂格（位于局部 +z 立面） */
function paperPanel(
  parent: THREE.Object3D,
  x: number, y: number, w: number, h: number, z: number,
  door = false,
) {
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: 0xf1cf96, transparent: true, opacity: door ? 0.9 : 0.8 }),
  )
  glow.position.set(x, y, z)
  parent.add(glow)
  const barZ = z + 0.015
  if (door) {
    box(parent, 0.035, h, 0.035, WOOD, x, y, barZ)
    box(parent, w, 0.035, 0.035, WOOD, x, y + h * 0.18, barZ)
  } else {
    box(parent, 0.03, h, 0.03, WOOD, x, y, barZ)
    box(parent, w, 0.03, 0.03, WOOD, x, y, barZ)
  }
}

/** 通用屋舍：石台基 + 台阶 + 墙身 + 木柱 + 发暖光纸窗/门 + 四坡顶 */
function house(
  parent: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  d: number,
  bodyH: number,
  roofH: number,
  rotY = 0,
) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  parent.add(g)

  // 石台基 + 前阶
  box(g, w + 0.7, 0.24, d + 0.7, 0x4f4c46, 0, 0.12, 0)
  box(g, Math.min(1.5, w * 0.34), 0.12, 0.34, 0x6b665c, 0, 0.06, d / 2 + 0.5)
  box(g, Math.min(1.2, w * 0.28), 0.12, 0.24, 0x7a7468, 0, 0.18, d / 2 + 0.34)

  const baseY = 0.24
  // 墙身
  box(g, w, bodyH, d, WALL, 0, baseY + bodyH / 2, 0)
  // 墙裙
  box(g, w + 0.03, bodyH * 0.28, d + 0.03, 0x6f6250, 0, baseY + bodyH * 0.14, 0)
  // 四角木柱 + 前檐枋
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(g, 0.14, bodyH + 0.12, 0.14, WOOD, sx * (w / 2 - 0.02), baseY + bodyH / 2, sz * (d / 2 - 0.02))
    }
  }
  box(g, w + 0.16, 0.13, 0.16, WOOD, 0, baseY + bodyH - 0.02, d / 2 + 0.02)
  box(g, w + 0.16, 0.13, 0.16, WOOD, 0, baseY + bodyH - 0.02, -d / 2 - 0.02)

  // 门（居中）+ 两侧纸窗（局部 +z 面向院内）
  const doorW = Math.min(1.0, w * 0.26)
  const doorH = bodyH * 0.62
  paperPanel(g, 0, baseY + doorH / 2 + 0.02, doorW, doorH, d / 2 + 0.012, true)
  // 门框
  box(g, doorW + 0.16, 0.08, 0.07, WOOD, 0, baseY + doorH + 0.06, d / 2 + 0.03)
  box(g, 0.08, doorH + 0.08, 0.07, WOOD, -doorW / 2 - 0.04, baseY + doorH / 2, d / 2 + 0.03)
  box(g, 0.08, doorH + 0.08, 0.07, WOOD, doorW / 2 + 0.04, baseY + doorH / 2, d / 2 + 0.03)
  const sideW = Math.min(0.72, (w - doorW) * 0.22)
  const sideH = bodyH * 0.4
  if (sideW > 0.25) {
    paperPanel(g, -w * 0.3, baseY + bodyH * 0.56, sideW, sideH, d / 2 + 0.012, false)
    paperPanel(g, w * 0.3, baseY + bodyH * 0.56, sideW, sideH, d / 2 + 0.012, false)
  }

  // 檐下横木 + 四坡屋顶
  const roofY = baseY + bodyH
  box(g, w + 0.7, 0.08, d + 0.74, 0x3a2a20, 0, roofY + 0.01, 0)
  hipRoof(g, w + 0.9, d + 0.94, roofH, 0, roofY + 0.04, 0)
  return g
}

function buildCourtyard() {
  const s = new THREE.Scene()
  s.background = null

  // 灯光：暮色冷月主光 + 暖灯窗点光（无阴影，省 GPU）
  s.add(new THREE.HemisphereLight(0xc4d0dc, 0x17130f, 0.95))
  const moon = new THREE.DirectionalLight(0xd6e2f0, 1.45)
  moon.position.set(-5, 7, 4)
  s.add(moon)
  const hallGlow = new THREE.PointLight(0xffb066, 6.5, 9, 2)
  hallGlow.position.set(0, 2.0, -1.4)
  s.add(hallGlow)
  const courtGlow = new THREE.PointLight(0xffb066, 4.2, 6, 2)
  courtGlow.position.set(2.9, 1.05, 1.9)
  s.add(courtGlow)

  // 大地台 + 院内地面
  box(s, 13.6, 0.4, 12.2, 0x17140f, 0, -0.2, 0, { roughness: 1 })
  box(s, 12.9, 0.04, 11.5, 0x322e27, 0, 0.0, 0, { roughness: 1 })

  // ---- 围墙：后墙 / 左墙 / 右墙（留角门）/ 前矮墙（剖切便于看清院内） ----
  box(s, 12.4, 1.85, 0.26, WALL, 0, 0.925, -5.55)
  box(s, 12.7, 0.13, 0.4, ROOF, 0, 1.9, -5.55)
  box(s, 0.26, 1.55, 10.7, WALL, -6.2, 0.775, 0)
  box(s, 0.4, 0.12, 10.9, ROOF, -6.2, 1.6, 0)
  // 右墙：z ∈ [-5.6, 2.85] 与 [4.15, 5.6] 两段，中间留角门
  box(s, 0.26, 1.55, 8.45, WALL, 6.2, 0.775, -1.375)
  box(s, 0.4, 0.12, 8.6, ROOF, 6.2, 1.6, -1.375)
  box(s, 0.26, 1.55, 1.45, WALL, 6.2, 0.775, 4.875)
  box(s, 0.4, 0.12, 1.6, ROOF, 6.2, 1.6, 4.875)
  // 前矮墙（剖切）：高 0.95，不挡院内视野
  box(s, 12.7, 0.95, 0.26, WALL, 0, 0.475, 5.55)
  box(s, 12.9, 0.12, 0.38, ROOF, 0, 1.0, 5.55)

  // ---- 建筑布局 ----
  // 中轴正堂（面向庭院 +z）
  house(s, 0, -3.55, 5.4, 2.35, 1.85, 1.05, 0)
  // 西厢（左侧，面向院内 → local +z 转 +x，rotY=+90°）
  house(s, -4.95, -0.3, 3.4, 1.8, 1.45, 0.72, Math.PI / 2)
  // 东侧留白：不建东厢，避免右前景高屋顶挡住影壁/角门/后院，并让庭院更疏朗

  // ---- 前院：石板庭院 + 中轴甬道 + 砖缝 ----
  box(s, 4.8, 0.03, 4.1, 0x5d5950, 0, 0.035, 1.0)
  box(s, 1.05, 0.03, 4.4, 0x767064, 0, 0.045, 0.45)
  // 砖缝：横向 4 条 / 纵向 3 条（细而克制）
  for (const gz of [-0.9, 0.1, 1.1, 2.1, 3.0]) {
    box(s, 4.74, 0.012, 0.028, 0x46433d, 0, 0.052, gz)
  }
  for (const gx of [-1.6, -0.55, 0.55, 1.6]) {
    box(s, 0.028, 0.012, 4.04, 0x46433d, gx, 0.052, 1.0)
  }

  // ---- 影壁（右前角门内，面迎角门） ----
  box(s, 2.55, 0.22, 0.52, STONE, 3.2, 0.11, 4.15)
  box(s, 2.1, 1.18, 0.22, WALL, 3.2, 0.8, 4.15)
  box(s, 2.5, 0.12, 0.44, ROOF, 3.2, 1.45, 4.15)
  box(s, 2.2, 0.09, 0.1, 0x8b7659, 3.2, 1.54, 4.15)
  // 影壁中心木框装饰
  box(s, 0.48, 0.2, 0.04, 0x3b2b20, 3.2, 0.84, 4.275)
  box(s, 0.36, 0.1, 0.03, 0x9a7a54, 3.2, 0.84, 4.3)

  // ---- 角门（右侧围墙中部，屋顶小门楼 + 闭合木门） ----
  const gate = new THREE.Group()
  gate.position.set(6.2, 0, 3.5)
  gate.rotation.y = Math.PI / 2
  s.add(gate)
  box(gate, 1.85, 0.2, 0.72, STONE, 0, 0.1, 0)
  box(gate, 0.18, 1.75, 0.2, WOOD, -0.72, 0.95, 0)
  box(gate, 0.18, 1.75, 0.2, WOOD, 0.72, 0.95, 0)
  box(gate, 1.8, 0.18, 0.26, WOOD, 0, 1.78, 0)
  // 两扇闭合木门 + 门钉
  box(gate, 0.56, 1.45, 0.1, 0x5a3b29, -0.3, 0.8, 0)
  box(gate, 0.56, 1.45, 0.1, 0x5a3b29, 0.3, 0.8, 0)
  box(gate, 0.05, 0.05, 0.14, 0x9a7a54, -0.1, 0.92, 0)
  box(gate, 0.05, 0.05, 0.14, 0x9a7a54, 0.1, 0.92, 0)
  hipRoof(gate, 1.9, 1.25, 0.5, 0, 1.86, 0)

  // ---- 庭院松树（左前，石砌树池 + 低多边形松冠） ----
  cylinder(s, 0.62, 0.7, 0.26, 10, 0x55524b, -2.65, 0.13, 2.25)
  cylinder(s, 0.1, 0.17, 1.4, 8, 0x4a3628, -2.65, 0.88, 2.25)
  const branch = cylinder(s, 0.06, 0.09, 0.8, 6, 0x4a3628, -2.25, 1.35, 2.2)
  branch.rotation.z = -0.55
  const foliageMat = { roughness: 0.95, flatShading: true }
  const canopy = (x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), std(color, foliageMat))
    m.position.set(x, y, z)
    m.scale.set(rx, ry, rz)
    s.add(m)
  }
  canopy(-2.65, 2.2, 2.25, 0.95, 0.55, 0.85, 0x3c5845)
  canopy(-2.12, 1.78, 2.2, 0.62, 0.36, 0.58, 0x456650)
  canopy(-3.18, 1.86, 2.15, 0.56, 0.34, 0.55, 0x36503f)
  // 树下矮石与草
  box(s, 0.48, 0.22, 0.36, 0x5a5750, -3.35, 0.11, 2.75)
  box(s, 0.3, 0.15, 0.26, 0x67635b, -3.12, 0.075, 2.45)

  // ---- 石灯（右中庭院，暖光小点） ----
  cylinder(s, 0.24, 0.3, 0.14, 6, STONE, 2.9, 0.07, 1.95)
  cylinder(s, 0.09, 0.12, 0.55, 6, 0x67635b, 2.9, 0.4, 1.95)
  box(s, 0.36, 0.34, 0.36, 0xffc27a, 2.9, 0.83, 1.95, { emissive: 0xffa24c, emissiveIntensity: 1.1, roughness: 0.6 })
  box(s, 0.5, 0.08, 0.5, ROOF, 2.9, 1.04, 1.95)
  box(s, 0.18, 0.12, 0.18, 0x8b7659, 2.9, 1.13, 1.95)

  // 庭院水缸（右侧，陶色小景）
  cylinder(s, 0.26, 0.3, 0.46, 10, 0x4f5d5a, 3.15, 0.25, 0.35, { roughness: 0.7 })
  cylinder(s, 0.24, 0.24, 0.03, 10, 0x3b6a68, 3.15, 0.49, 0.35, { roughness: 0.25, metalness: 0.15 })
  // 东侧矮花池（贴右侧围墙，低矮不遮视线）
  box(s, 0.62, 0.28, 2.0, 0x55524b, 5.62, 0.14, 0.9)
  box(s, 0.5, 0.06, 1.86, 0x35463a, 5.62, 0.3, 0.9)
  canopy(5.62, 0.52, 0.35, 0.34, 0.24, 0.34, 0x42604a)
  canopy(5.62, 0.46, 1.05, 0.28, 0.2, 0.28, 0x3a5643)
  canopy(5.62, 0.5, 1.55, 0.3, 0.22, 0.3, 0x486b4e)

  // ---- 后院（右后，竹丛 + 石水钵 + 苔地） ----
  box(s, 2.55, 0.03, 2.7, 0x36483b, 4.15, 0.04, -3.55)
  for (const [bx, bz, bh] of [[4.0, -4.1, 2.2], [4.3, -4.25, 2.5], [4.55, -4.05, 2.0], [4.75, -4.3, 2.35]] as const) {
    cylinder(s, 0.035, 0.05, bh, 6, 0x5c7a5a, bx, bh / 2 + 0.05, bz)
    canopy(bx, bh + 0.12, bz, 0.28, 0.2, 0.28, 0x486b4e)
  }
  cylinder(s, 0.42, 0.48, 0.38, 8, 0x5c5952, 4.55, 0.21, -2.75)
  cylinder(s, 0.34, 0.34, 0.03, 8, 0x356463, 4.55, 0.41, -2.75, { roughness: 0.25, metalness: 0.15 })
  box(s, 0.36, 0.18, 0.3, 0x5a5750, 3.4, 0.09, -3.1)
  // 后院小径
  box(s, 0.55, 0.025, 2.0, 0x6b665c, 3.15, 0.05, -2.2)

  return s
}

function addPickTargets(s: THREE.Scene) {
  // 透明命中盒：只给 Raycaster 用，不参与观感
  const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  const specs: [ZoneId, number, number, number, number, number, number][] = [
    ['screen', 2.6, 1.65, 0.7, 3.2, 0.86, 4.15],
    ['front', 4.9, 0.6, 4.3, 0, 0.32, 0.9],
    ['hall', 6.3, 3.2, 3.2, 0, 1.6, -3.55],
    ['west', 2.3, 2.5, 3.9, -4.95, 1.25, -0.3],
    ['back', 2.9, 2.0, 2.8, 4.15, 1.0, -3.55],
    ['corner', 2.0, 2.1, 1.5, 6.15, 1.05, 3.5],
  ]
  for (const [id, w, h, d, x, y, z] of specs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pickMat)
    m.position.set(x, y, z)
    m.userData.hallZoneId = id
    s.add(m)
    pickMeshes.push(m)
  }
}

function addRings(s: THREE.Scene) {
  for (const z of ZONES) {
    const layout = LAYOUT[z.id]
    const geo = new THREE.RingGeometry(layout.radius - 0.05, layout.radius, 48)
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe0b57d,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const ring = new THREE.Mesh(geo, mat)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(layout.ring[0], layout.ring[1], layout.ring[2])
    ring.visible = hoveredId.value === z.id
    s.add(ring)
    rings.set(z.id, ring)
  }
}

function addAnchors() {
  for (const z of ZONES) {
    anchorVecs.set(z.id, new THREE.Vector3(...LAYOUT[z.id].anchor))
  }
}

// ---------- 渲染（按需单帧） ----------

function updateCamera() {
  if (!camera) return
  const r = fittedRadius(camera.aspect)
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

function pickAt(clientX: number, clientY: number): ZoneId | null {
  if (!raycaster || !camera) return null
  const nx = (clientX / window.innerWidth) * 2 - 1
  const ny = -(clientY / window.innerHeight) * 2 + 1
  raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera)
  const hits = raycaster.intersectObjects(pickMeshes, false)
  const id = hits[0]?.object.userData.hallZoneId as ZoneId | undefined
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
    azimuth = Math.min(BASE_AZIMUTH + MAX_AZIMUTH_DELTA, Math.max(BASE_AZIMUTH - MAX_AZIMUTH_DELTA, azimuth - dx * 0.0038))
    polar = Math.min(BASE_POLAR + MAX_POLAR_DELTA, Math.max(BASE_POLAR - MAX_POLAR_DELTA, polar + dy * 0.0014))
    requestRender()
    return
  }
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
  const zone = ZONES.find(z => z.id === id)
  if (zone) enter(zone)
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

onMounted(() => {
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
    renderer.toneMappingExposure = 1.08

    scene = buildCourtyard()
    addPickTargets(scene)
    addRings(scene)
    addAnchors()

    camera = new THREE.PerspectiveCamera(BASE_FOV, w / Math.max(1, h), 0.3, 200)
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

  // 共享命中层：拖拽环视 + hover + 点击区域；标注按钮自身可点
  sharedHit = (rootRef.value?.closest('.surface-stage') as HTMLElement | null)
    ?.querySelector('.shell-hit-layer') as HTMLElement | null
  if (sharedHit) {
    sharedHit.style.touchAction = 'none'
    sharedHit.style.userSelect = 'none'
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
    sharedHit.style.userSelect = ''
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
  user-select: none;
  -webkit-user-select: none;
  background:
    radial-gradient(120% 90% at 30% 8%, #20262d 0%, #12151a 52%, #07090c 100%);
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
  background: rgba(12, 11, 10, 0.74);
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
  background: rgba(46, 33, 22, 0.92);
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
  /* 置顶居中：避免与院落底部的前景标注及底部浮岛重叠 */
  top: calc(10px + env(safe-area-inset-top, 0px));
  transform: translateX(-50%);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: color-mix(in srgb, var(--accent-text, var(--accent)) 80%, transparent);
  background: rgba(8, 11, 20, 0.5);
  padding: 4px var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  backdrop-filter: blur(4px);
  pointer-events: none;
  opacity: 0.62;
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
  .surface-hint { font-size: 11px; }
}

/* 竖屏手机：院落横向较宽、按宽度适配后标注会挤在一起，
   改为院落下方两行胶囊入口，点位仍与 3D 区域 hover 联动 */
@media (max-width: 520px) and (orientation: portrait) {
  .hall-labels {
    inset: auto 16px auto 16px;
    top: 63%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
  .hall-label {
    position: static !important;
    transform: none !important;
    opacity: 1 !important;
    padding: 6px 8px;
    font-size: 12px;
  }
  .hall-label-dot { width: 4px; height: 4px; }
}
</style>