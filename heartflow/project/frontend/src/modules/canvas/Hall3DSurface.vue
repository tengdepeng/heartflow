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

    <!-- 拖动环视后出现：一键回正（双击空白也可回正） -->
    <button
      v-if="ready && !error && isRotated"
      type="button"
      class="hall-reset"
      aria-label="复位院落视角"
      @click="resetView"
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 4v6h6" />
        <path d="M20 20v-6h-6" />
        <path d="M5.5 15a7.5 7.5 0 0 0 12.9 2.3" />
        <path d="M18.5 9A7.5 7.5 0 0 0 5.6 6.7" />
      </svg>
      <span>回正</span>
    </button>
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
const isRotated = ref(false)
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
let boundCanvas: HTMLCanvasElement | null = null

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

function syncRotated() {
  const changed = Math.abs(azimuth - BASE_AZIMUTH) > 0.015 || Math.abs(polar - BASE_POLAR) > 0.012
  if (isRotated.value !== changed) isRotated.value = changed
}

function resetView() {
  azimuth = BASE_AZIMUTH
  polar = BASE_POLAR
  setHovered(null)
  syncRotated()
  requestRender()
}

function setHovered(id: ZoneId | null) {
  if (hoveredId.value === id) return
  hoveredId.value = id
  rings.forEach((ring, key) => { ring.visible = key === id })
  requestRender()
}

// ---------- 场景搭建 ----------
// 宋式庭院：粉墙黛瓦、木构檐廊、格扇门窗、翘角垂脊、曲池太湖石、松竹石灯。
// 全部程序化几何 + 一张 128px 瓦垄纹理，无外部资源；总面数低，静止零渲染。

const WALL = 0xd3c9b6
const WALL_DADO = 0x7b7263
const WOOD = 0x402b20
const WOOD_LIGHT = 0x5a4030
const ROOF = 0x27313a
const RIDGE = 0x5d6a75
const BRONZE = 0x9a7c54
const STONE = 0x726d63
const STONE_LIGHT = 0x918a7c
const STONE_DARK = 0x4d4a43
const PAPER = 0xf3d095
const MOSS = 0x3d5644

let roofTexShared: THREE.CanvasTexture | null = null
let roofMatShared: THREE.MeshStandardMaterial | null = null

function getRoofTexture() {
  if (roofTexShared) return roofTexShared
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#28323b'
    ctx.fillRect(0, 0, 128, 128)
    // 瓦垄：竖向筒瓦明暗条纹
    for (let x = 0; x < 128; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0)
      g.addColorStop(0, '#1b232b')
      g.addColorStop(0.4, '#3b4752')
      g.addColorStop(0.65, '#323d47')
      g.addColorStop(1, '#1b232b')
      ctx.fillStyle = g
      ctx.fillRect(x, 0, 8, 128)
    }
    // 瓦片叠压横线
    ctx.strokeStyle = 'rgba(8, 12, 16, 0.42)'
    ctx.lineWidth = 1.5
    for (let y = 4; y < 128; y += 24) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(128, y)
      ctx.stroke()
    }
  }
  roofTexShared = new THREE.CanvasTexture(c)
  roofTexShared.wrapS = roofTexShared.wrapT = THREE.RepeatWrapping
  roofTexShared.colorSpace = THREE.SRGBColorSpace
  roofTexShared.anisotropy = 2
  return roofTexShared
}

function getRoofMaterial() {
  if (roofMatShared) return roofMatShared
  roofMatShared = new THREE.MeshStandardMaterial({
    map: getRoofTexture(),
    roughness: 0.8,
    metalness: 0.06,
    side: THREE.DoubleSide,
    flatShading: true,
  })
  return roofMatShared
}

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

function rock(
  parent: THREE.Object3D,
  x: number, y: number, z: number,
  sx: number, sy: number, sz: number,
  color = STONE_LIGHT,
  rotY = 0,
) {
  const mesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1, 0),
    std(color, { roughness: 0.96, flatShading: true }),
  )
  mesh.position.set(x, y, z)
  mesh.scale.set(sx, sy, sz)
  mesh.rotation.y = rotY
  parent.add(mesh)
  return mesh
}

/** 四坡宋式屋顶：程序化瓦垄纹理 + 浅色正脊 + 四角起翘垂脊 */
function hipRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  h: number,
  x: number, y: number, z: number,
  upturn = true,
) {
  const hw = w / 2
  const hd = d / 2
  const rw = w * 0.31
  const verts: [number, number, number][] = [
    // 后坡
    [-hw, 0, -hd], [hw, 0, -hd], [rw, h, 0],
    [-hw, 0, -hd], [rw, h, 0], [-rw, h, 0],
    // 前坡
    [hw, 0, hd], [-hw, 0, hd], [-rw, h, 0],
    [hw, 0, hd], [-rw, h, 0], [rw, h, 0],
    // 左坡
    [-hw, 0, hd], [-hw, 0, -hd], [-rw, h, 0],
    // 右坡
    [hw, 0, -hd], [hw, 0, hd], [rw, h, 0],
  ]
  const pos = new Float32Array(verts.length * 3)
  const uv = new Float32Array(verts.length * 2)
  verts.forEach(([vx, vy, vz], i) => {
    pos[i * 3] = vx
    pos[i * 3 + 1] = vy
    pos[i * 3 + 2] = vz
    uv[i * 2] = (vx + hw) / (2 * hw)
    uv[i * 2 + 1] = (vz + hd) / (2 * hd)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, getRoofMaterial())
  mesh.position.set(x, y, z)
  parent.add(mesh)

  // 正脊 + 两端鸱尾意象（青铜色小件）
  box(parent, rw * 2 + 0.34, 0.15, 0.2, RIDGE, x, y + h + 0.03, z, { roughness: 0.7, metalness: 0.08 })
  box(parent, 0.18, 0.28, 0.18, BRONZE, x - rw - 0.14, y + h + 0.1, z, { roughness: 0.55, metalness: 0.35 })
  box(parent, 0.18, 0.28, 0.18, BRONZE, x + rw + 0.14, y + h + 0.1, z, { roughness: 0.55, metalness: 0.35 })

  // 檐下木枋（前后左右一圈，压住瓦口）
  box(parent, w + 0.05, 0.09, 0.1, WOOD, x, y - 0.03, z + d / 2 - 0.03)
  box(parent, w + 0.05, 0.09, 0.1, WOOD, x, y - 0.03, z - d / 2 + 0.03)
  box(parent, 0.1, 0.09, d + 0.05, WOOD, x + w / 2 - 0.03, y - 0.03, z)
  box(parent, 0.1, 0.09, d + 0.05, WOOD, x - w / 2 + 0.03, y - 0.03, z)

  // 四角垂脊 + 檐角起翘
  if (upturn) {
    const ridgeMat = std(0x4c5964, { roughness: 0.68, metalness: 0.1 })
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tipPts = [
          new THREE.Vector3(sx * rw, h + 0.09, 0),
          new THREE.Vector3(sx * (hw * 0.7), h * 0.58 + 0.08, sz * hd * 0.62),
          new THREE.Vector3(sx * hw, 0.09, sz * hd),
          new THREE.Vector3(sx * (hw + 0.13), 0.15, sz * (hd + 0.13)),
          new THREE.Vector3(sx * (hw + 0.24), 0.31, sz * (hd + 0.24)),
        ]
        const curve = new THREE.CatmullRomCurve3(tipPts, false, 'catmullrom', 0.45)
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.058, 4, false), ridgeMat)
        tube.position.set(x, y, z)
        parent.add(tube)
      }
    }
  }
  return mesh
}

/** 格扇门窗：发暖光纸面 + 细木棂格（cols×rows 小格） */
function latticePanel(
  parent: THREE.Object3D,
  x: number, y: number, w: number, h: number, z: number,
  cols = 2,
  rows = 4,
  dark = false,
) {
  const glowMat = dark
    ? new THREE.MeshBasicMaterial({ color: 0x18232a })
    : new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0.92 })
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowMat)
  glow.position.set(x, y, z)
  parent.add(glow)

  const ft = 0.045
  const fz = z + 0.028
  const frameColor = WOOD
  // 外框
  box(parent, w + ft, ft, 0.055, frameColor, x, y + h / 2, fz)
  box(parent, w + ft, ft, 0.055, frameColor, x, y - h / 2, fz)
  box(parent, ft, h + ft, 0.055, frameColor, x - w / 2, y, fz)
  box(parent, ft, h + ft, 0.055, frameColor, x + w / 2, y, fz)
  // 内棂
  const bar = 0.022
  for (let c = 1; c < cols; c++) {
    const bx = x - w / 2 + (w * c) / cols
    box(parent, bar, h, 0.032, WOOD_LIGHT, bx, y, z + 0.018)
  }
  for (let r = 1; r < rows; r++) {
    const by = y - h / 2 + (h * r) / rows
    box(parent, w, bar, 0.032, WOOD_LIGHT, x, by, z + 0.018)
  }
}

/** 檐下简化的宋式斗拱：小坐斗 + 横栱 */
function bracketRow(parent: THREE.Object3D, count: number, span: number, y: number, z: number) {
  for (let i = 0; i < count; i++) {
    const px = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1)
    box(parent, 0.14, 0.1, 0.13, WOOD, px, y, z)
    box(parent, 0.32, 0.06, 0.15, WOOD_LIGHT, px, y + 0.08, z)
    box(parent, 0.2, 0.05, 0.17, WOOD, px, y + 0.135, z)
  }
}

/** 檐下纸灯笼（暖光小点） */
function lantern(parent: THREE.Object3D, x: number, topY: number, z: number) {
  cylinder(parent, 0.012, 0.012, 0.24, 5, 0x2a201a, x, topY - 0.12, z)
  cylinder(parent, 0.09, 0.1, 0.06, 8, WOOD, x, topY - 0.25, z)
  cylinder(parent, 0.12, 0.12, 0.26, 8, 0xffb168, x, topY - 0.42, z, {
    emissive: 0xff9a45,
    emissiveIntensity: 1.25,
    roughness: 0.62,
  })
  cylinder(parent, 0.09, 0.08, 0.05, 8, WOOD, x, topY - 0.57, z)
  box(parent, 0.025, 0.13, 0.025, 0x8a3f2c, x, topY - 0.66, z)
}

/** 宋式厅堂/厢房：石台基 + 前阶 + 檐廊木柱 + 格扇 + 斗拱 + 瓦顶 */
function house(
  parent: THREE.Object3D,
  cfg: {
    x: number
    z: number
    w: number
    d: number
    bodyH: number
    roofH: number
    rotY?: number
    kind?: 'main' | 'wing'
  },
) {
  const { x, z, w, d, bodyH, roofH, rotY = 0, kind = 'wing' } = cfg
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  parent.add(g)

  const baseY = 0.26
  // 台基（前出檐廊） + 压边石
  box(g, w + 0.98, baseY, d + 0.96, STONE, 0, baseY / 2, 0.16)
  box(g, w + 1.02, 0.045, 0.1, STONE_LIGHT, 0, baseY, d / 2 + 0.62)
  // 前阶两级
  box(g, Math.min(1.65, w * 0.34), 0.09, 0.3, 0x7e786d, 0, 0.045, d / 2 + 0.8)
  box(g, Math.min(1.38, w * 0.29), 0.1, 0.26, 0x8b8477, 0, 0.13, d / 2 + 0.61)

  // 墙身：石墙裙 + 粉墙
  const dadoH = 0.3
  box(g, w + 0.04, dadoH, d + 0.04, WALL_DADO, 0, baseY + dadoH / 2, 0)
  box(g, w, bodyH - dadoH, d, WALL, 0, baseY + dadoH + (bodyH - dadoH) / 2, 0)

  // 四角木柱 + 上下枋 + 墙裙木线
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(g, 0.15, bodyH + 0.06, 0.15, WOOD, sx * (w / 2 - 0.02), baseY + bodyH / 2, sz * (d / 2 - 0.02))
    }
  }
  box(g, w + 0.16, 0.12, 0.14, WOOD, 0, baseY + bodyH - 0.04, d / 2 + 0.02)
  box(g, w + 0.16, 0.12, 0.14, WOOD, 0, baseY + bodyH - 0.04, -d / 2 - 0.02)
  box(g, w + 0.06, 0.07, d + 0.06, WOOD, 0, baseY + dadoH + 0.03, 0)

  // 檐廊：四根木柱落在台基上，撑起出檐
  const porchZ = d / 2 + 0.36
  const colXs = [-w / 2 + 0.24, -w * 0.17, w * 0.17, w / 2 - 0.24]
  for (const cx of colXs) {
    cylinder(g, 0.12, 0.14, 0.09, 8, STONE_LIGHT, cx, baseY + 0.045, porchZ)
    cylinder(g, 0.07, 0.082, bodyH - 0.02, 8, WOOD, cx, baseY + (bodyH - 0.02) / 2 + 0.04, porchZ)
  }
  box(g, w + 0.04, 0.15, 0.16, WOOD, 0, baseY + bodyH - 0.08, porchZ)
  // 廊内挂落（细木条）
  box(g, w - 0.5, 0.035, 0.035, WOOD_LIGHT, 0, baseY + bodyH - 0.34, porchZ)
  for (let i = 0; i < 6; i++) {
    const bx = -w / 2 + 0.5 + ((w - 1.0) * i) / 5
    box(g, 0.03, 0.24, 0.03, WOOD_LIGHT, bx, baseY + bodyH - 0.22, porchZ)
  }

  // 格扇门窗
  const faceZ = d / 2 + 0.032
  const panelCount = kind === 'main' ? 4 : 3
  const panelW = kind === 'main' ? 0.45 : 0.43
  const gap = 0.045
  const panelH = Math.min(1.42, bodyH * 0.72)
  const totalW = panelCount * panelW + (panelCount - 1) * gap
  const baseDoorY = baseY + 0.16 + panelH / 2
  for (let i = 0; i < panelCount; i++) {
    const px = -totalW / 2 + panelW / 2 + i * (panelW + gap)
    latticePanel(g, px, baseDoorY, panelW, panelH, faceZ, 2, 4)
    // 门裙板
    box(g, panelW - 0.02, 0.2, 0.045, WOOD, px, baseY + 0.2, faceZ + 0.02)
  }
  // 门框横楣
  box(g, totalW + 0.22, 0.1, 0.08, WOOD, 0, baseY + 0.16 + panelH + 0.09, faceZ + 0.02)

  // 两侧直棂窗
  const sideWinW = kind === 'main' ? 1.05 : 0.68
  const sideWinH = kind === 'main' ? 0.86 : 0.66
  const sideX = w / 2 - sideWinW / 2 - 0.4
  if (sideX > totalW / 2 + 0.18) {
    for (const sx of [-1, 1]) {
      latticePanel(g, sx * sideX, baseY + bodyH * 0.6, sideWinW, sideWinH, faceZ, 3, 3)
      box(g, sideWinW + 0.14, 0.07, 0.11, STONE_LIGHT, sx * sideX, baseY + bodyH * 0.6 - sideWinH / 2 - 0.045, faceZ + 0.03)
    }
  }

  // 檐下斗拱
  const roofY = baseY + bodyH
  bracketRow(g, kind === 'main' ? 5 : 3, w - 0.6, roofY - 0.15, d / 2 + 0.72)

  // 屋顶（前出檐盖住檐廊）
  const roofOffZ = 0.2
  hipRoof(g, w + 1.12, d + 1.46, roofH, 0, roofY, roofOffZ)

  // 正堂檐下两盏灯笼
  if (kind === 'main') {
    lantern(g, -1.55, roofY - 0.16, d / 2 + 0.66)
    lantern(g, 1.55, roofY - 0.16, d / 2 + 0.66)
  }
  return g
}

/** 宋式松：弯曲主干 + 层叠平展松云 */
function pine(parent: THREE.Object3D, x: number, z: number) {
  // 石砌树池 + 土面 + 苔
  cylinder(parent, 0.68, 0.78, 0.22, 10, STONE, x, 0.11, z)
  cylinder(parent, 0.58, 0.58, 0.05, 10, 0x3a4638, x, 0.235, z)
  // 主干两段微弯
  const t1 = cylinder(parent, 0.09, 0.16, 0.95, 8, 0x4b3627, x, 0.72, z)
  t1.rotation.z = 0.08
  const t2 = cylinder(parent, 0.065, 0.1, 0.85, 8, 0x4b3627, x - 0.1, 1.55, z + 0.04)
  t2.rotation.z = -0.28
  const b1 = cylinder(parent, 0.045, 0.075, 0.8, 6, 0x4b3627, x + 0.32, 1.62, z + 0.02)
  b1.rotation.z = -0.85
  const b2 = cylinder(parent, 0.04, 0.065, 0.65, 6, 0x4b3627, x - 0.38, 1.72, z - 0.02)
  b2.rotation.z = 0.75
  // 松云：扁平多面体分层
  const pad = (px: number, py: number, pz: number, sx: number, sy: number, sz: number, color: number, rotY = 0) => {
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      std(color, { roughness: 0.95, flatShading: true }),
    )
    m.position.set(px, py, pz)
    m.scale.set(sx, sy, sz)
    m.rotation.y = rotY
    parent.add(m)
  }
  pad(x - 0.62, 2.1, z + 0.04, 0.8, 0.26, 0.66, 0x3a5644, 0.3)
  pad(x + 0.1, 2.38, z, 0.92, 0.28, 0.74, 0x446251, 0.6)
  pad(x + 0.74, 1.98, z + 0.02, 0.68, 0.22, 0.6, 0x395341, -0.4)
  pad(x - 0.18, 1.78, z - 0.26, 0.62, 0.2, 0.5, 0x3f5c49, 0.9)
  pad(x + 0.35, 1.68, z + 0.28, 0.52, 0.18, 0.46, 0x36503f, -0.2)
  // 松下置石
  rock(parent, x - 0.78, 0.16, z + 0.52, 0.32, 0.22, 0.26, 0x6d685e, 0.5)
  rock(parent, x - 0.48, 0.11, z + 0.68, 0.2, 0.14, 0.18, 0x7d766a, 1.1)
}

/** 庭院石桌石凳（左前松旁，宋人煮茶小景） */
function stoneTable(parent: THREE.Object3D, x: number, z: number) {
  // 石墩 + 石桌面
  cylinder(parent, 0.28, 0.34, 0.44, 8, STONE, x, 0.22, z)
  cylinder(parent, 0.44, 0.4, 0.09, 10, STONE_LIGHT, x, 0.48, z)
  // 茶壶与两只小杯
  cylinder(parent, 0.08, 0.1, 0.1, 8, 0x46574f, x - 0.1, 0.575, z + 0.04, { roughness: 0.5 })
  cylinder(parent, 0.06, 0.06, 0.035, 8, 0x46574f, x - 0.1, 0.645, z + 0.04, { roughness: 0.5 })
  cylinder(parent, 0.022, 0.025, 0.07, 6, 0x46574f, x - 0.2, 0.585, z + 0.04).rotation.z = 1.05
  cylinder(parent, 0.045, 0.035, 0.05, 7, 0x59665c, x + 0.12, 0.55, z - 0.08, { roughness: 0.5 })
  cylinder(parent, 0.045, 0.035, 0.05, 7, 0x59665c, x + 0.05, 0.55, z + 0.16, { roughness: 0.5 })
  // 两只石凳
  cylinder(parent, 0.19, 0.23, 0.34, 8, STONE, x + 0.78, 0.17, z + 0.06)
  cylinder(parent, 0.19, 0.23, 0.34, 8, STONE, x - 0.5, 0.17, z + 0.58)
}

/** 后院竹丛：竹节 + 顶部扁平叶簇 */
function bamboo(parent: THREE.Object3D, x: number, z: number, h: number, lean: number) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.z = lean
  g.rotation.x = lean * 0.45
  parent.add(g)
  const culmColor = 0x5c7658
  cylinder(g, 0.038, 0.055, h, 6, culmColor, 0, h / 2 + 0.03, 0)
  // 竹节
  for (let y = 0.55; y < h - 0.2; y += 0.55) {
    cylinder(g, 0.058, 0.058, 0.035, 6, 0x3f5a44, 0, y, 0)
  }
  const leaf = (lx: number, ly: number, lz: number, s: number, ry: number) => {
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 0),
      std(0x4a6953, { roughness: 0.95, flatShading: true }),
    )
    m.position.set(lx, ly, lz)
    m.scale.set(0.34 * s, 0.07 * s, 0.15 * s)
    m.rotation.y = ry
    g.add(m)
  }
  leaf(0.12, h - 0.12, 0.04, 1.15, 0.4)
  leaf(-0.2, h - 0.28, -0.06, 0.95, -0.7)
  leaf(0.28, h - 0.46, -0.04, 0.8, 0.2)
  leaf(-0.06, h - 0.64, 0.16, 0.75, 1.2)
}

/** 曲池 · 太湖石 · 汀步 · 睡莲 */
function pond(parent: THREE.Object3D, cx: number, cz: number, rx: number, rz: number) {
  const flat = (geo: THREE.BufferGeometry, color: number, y: number, opacity?: number) => {
    const mat = std(color, {
      roughness: color === 0x1e464d ? 0.14 : 0.9,
      metalness: color === 0x1e464d ? 0.42 : 0.02,
      transparent: opacity !== undefined,
      opacity: opacity ?? 1,
      side: THREE.DoubleSide,
    })
    const m = new THREE.Mesh(geo, mat)
    m.rotation.x = -Math.PI / 2
    m.position.set(cx, y, cz)
    m.scale.set(rx, rz, 1)
    parent.add(m)
    return m
  }
  // 石岸 + 暗色水岸 + 水面
  flat(new THREE.RingGeometry(0.93, 1.16, 48), 0x777268, 0.058)
  flat(new THREE.RingGeometry(0.82, 0.95, 48), 0x36443a, 0.062)
  flat(new THREE.CircleGeometry(0.85, 48), 0x1e464d, 0.066)
  // 水面两道微光涟漪
  flat(new THREE.RingGeometry(0.28, 0.31, 28), 0x739894, 0.071, 0.28)
  flat(new THREE.RingGeometry(0.55, 0.57, 36), 0x5e8380, 0.07, 0.18)
  // 池岸散石
  const rimStones: [number, number, number, number, number, number][] = [
    [-0.95, -0.45, 0.26, 0.16, 0.2, 0.3],
    [-0.55, -0.82, 0.2, 0.12, 0.15, 0.9],
    [0.35, -0.86, 0.3, 0.18, 0.22, 1.6],
    [0.95, -0.42, 0.24, 0.15, 0.2, 2.2],
    [1.05, 0.34, 0.22, 0.14, 0.18, 0.7],
    [0.5, 0.84, 0.26, 0.15, 0.2, 1.2],
    [-0.35, 0.86, 0.22, 0.13, 0.18, 2.6],
    [-0.92, 0.4, 0.25, 0.16, 0.2, 0.1],
  ]
  for (const [ox, oz, sx, sy, sz, ry] of rimStones) {
    rock(parent, cx + ox * rx, sy, cz + oz * rz, sx, sy, sz, 0x736e64, ry)
  }
  // 汀步三块
  const steps: [number, number, number][] = [
    [cx - 0.78, cz + 0.14, 0.22],
    [cx - 0.12, cz - 0.06, 0.24],
    [cx + 0.52, cz + 0.1, 0.21],
  ]
  for (const [sx, sz, r] of steps) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.065, 7), std(0x928b7d, { roughness: 0.92, flatShading: true }))
    m.position.set(sx, 0.078, sz)
    m.rotation.y = r * 7
    parent.add(m)
  }
  // 睡莲叶
  for (const [dx, dz, r] of [[0.35, 0.3, 0.17], [0.6, 0.12, 0.13], [-0.3, -0.38, 0.12], [0.62, 0.52, 0.1]] as const) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(r, 10, 0.35, Math.PI * 1.72), std(0x4e6f58, { roughness: 0.85, side: THREE.DoubleSide }))
    pad.rotation.x = -Math.PI / 2
    pad.position.set(cx + dx, 0.076, cz + dz)
    parent.add(pad)
  }
  // 两朵半开白莲（花瓣耐看点，别抢暖灯）
  const lotus = (dx: number, dz: number) => {
    const bx = cx + dx
    const bz = cz + dz
    const petalMat = std(0xf0d6cb, { roughness: 0.72, flatShading: true })
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 5), petalMat)
      petal.position.set(bx + Math.cos(a) * 0.035, 0.14, bz + Math.sin(a) * 0.035)
      petal.rotation.x = Math.sin(a) * 0.42
      petal.rotation.z = -Math.cos(a) * 0.42
      parent.add(petal)
    }
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.085, 5), std(0xe9b7a8, { roughness: 0.7 }))
    core.position.set(bx, 0.145, bz)
    parent.add(core)
  }
  lotus(0.35, 0.3)
  lotus(-0.3, -0.38)
  // 池边菖蒲几茎（细叶，不占地）
  for (const [dx, dz, h, lean] of [[0.98, -0.62, 0.52, 0.16], [1.1, -0.48, 0.44, 0.22], [-0.82, -0.72, 0.48, -0.18]] as const) {
    const blade = cylinder(parent, 0.012, 0.024, h, 4, 0x506f52, cx + dx * rx, h / 2 + 0.06, cz + dz * rz)
    blade.rotation.z = lean
  }
  // 太湖石（瘦皱漏透意象）：叠石成峰
  const tx = cx + rx * 0.72
  const tz = cz - rz * 0.5
  rock(parent, tx, 0.42, tz, 0.34, 0.46, 0.3, 0x807b70, 0.4)
  rock(parent, tx + 0.08, 0.86, tz + 0.06, 0.25, 0.4, 0.22, 0x8d877b, 1.1)
  rock(parent, tx - 0.06, 1.22, tz - 0.02, 0.17, 0.34, 0.16, 0x767166, 0.7)
  rock(parent, tx - 0.34, 0.24, tz + 0.28, 0.22, 0.24, 0.2, 0x6e6a61, 1.6)
}

/** 石灯：石座 + 暖光灯室 + 四坡小顶 */
function stoneLantern(parent: THREE.Object3D, x: number, z: number) {
  cylinder(parent, 0.24, 0.32, 0.14, 6, STONE, x, 0.07, z)
  cylinder(parent, 0.09, 0.13, 0.56, 6, STONE_LIGHT, x, 0.42, z)
  box(parent, 0.32, 0.34, 0.32, 0xffc27a, x, 0.86, z, {
    emissive: 0xffa24c,
    emissiveIntensity: 1.15,
    roughness: 0.62,
  })
  // 灯室四角小木框
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(parent, 0.035, 0.36, 0.035, WOOD, x + sx * 0.17, 0.86, z + sz * 0.17)
    }
  }
  box(parent, 0.46, 0.07, 0.46, ROOF, x, 1.06, z, { roughness: 0.8 })
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 4), std(0x3a4650, { roughness: 0.8, flatShading: true }))
  cap.rotation.y = Math.PI / 4
  cap.position.set(x, 1.19, z)
  parent.add(cap)
  cylinder(parent, 0.03, 0.04, 0.1, 5, BRONZE, x, 1.33, z, { metalness: 0.4, roughness: 0.5 })
}

/** 影壁：须弥座 + 粉墙 + 圆光砖雕 + 瓦顶翘角 */
function screenWall(parent: THREE.Object3D, x: number, z: number) {
  box(parent, 2.9, 0.18, 0.68, STONE, x, 0.09, z)
  box(parent, 2.55, 0.14, 0.5, STONE_LIGHT, x, 0.25, z)
  box(parent, 2.15, 0.32, 0.26, WALL_DADO, x, 0.48, z)
  box(parent, 2.1, 0.96, 0.22, WALL, x, 1.1, z)
  // 中央圆光（正面 + 背面）
  for (const sz of [1, -1]) {
    const zz = z + sz * 0.125
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), std(0x243238, { roughness: 0.7 }))
    disc.position.set(x, 1.1, zz + sz * 0.004)
    if (sz < 0) disc.rotation.y = Math.PI
    parent.add(disc)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 6, 24), std(BRONZE, { roughness: 0.5, metalness: 0.35 }))
    ring.position.set(x, 1.1, zz)
    parent.add(ring)
  }
  // 瓦顶压檐 + 两端小翘角
  box(parent, 2.52, 0.13, 0.46, ROOF, x, 1.67, z, { roughness: 0.82 })
  box(parent, 2.3, 0.08, 0.12, RIDGE, x, 1.77, z, { roughness: 0.7, metalness: 0.08 })
  for (const sx of [-1, 1]) {
    box(parent, 0.14, 0.16, 0.44, BRONZE, x + sx * 1.27, 1.73, z, { roughness: 0.55, metalness: 0.35 })
  }
}

/** 角门：石门枕 + 木门楼 + 门簪 + 格心横披 + 翘角小顶 */
function cornerGate(parent: THREE.Object3D, x: number, z: number) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = Math.PI / 2
  parent.add(g)
  box(g, 1.95, 0.2, 0.78, STONE, 0, 0.1, 0)
  box(g, 1.35, 0.08, 0.28, STONE_LIGHT, 0, 0.04, 0.46)
  // 门枕石 / 抱鼓石
  for (const sx of [-1, 1]) {
    cylinder(g, 0.2, 0.2, 0.16, 10, STONE_LIGHT, sx * 0.92, 0.28, 0).rotation.z = Math.PI / 2
    box(g, 0.22, 0.18, 0.32, STONE, sx * 0.92, 0.1, 0)
  }
  // 立柱 + 门槛 + 额枋
  for (const sx of [-1, 1]) {
    box(g, 0.16, 1.78, 0.18, WOOD, sx * 0.72, 0.98, 0)
    box(g, 0.22, 0.08, 0.24, STONE_LIGHT, sx * 0.72, 0.12, 0)
  }
  box(g, 1.8, 0.18, 0.24, WOOD, 0, 1.8, 0)
  box(g, 1.45, 0.1, 0.24, WOOD_LIGHT, 0, 1.58, 0)
  box(g, 1.26, 0.12, 0.2, STONE, 0, 0.14, 0)
  // 两扇木门 + 门钉 + 铺首
  for (const sx of [-1, 1]) {
    box(g, 0.55, 1.34, 0.1, 0x5e3f2c, sx * 0.3, 0.83, 0)
    box(g, 0.5, 0.025, 0.115, 0x4a3122, sx * 0.3, 1.26, 0)
    box(g, 0.5, 0.025, 0.115, 0x4a3122, sx * 0.3, 0.44, 0)
    for (const [dx, dy] of [[-0.12, 0.96], [0.12, 0.96], [-0.12, 0.76], [0.12, 0.76]] as const) {
      cylinder(g, 0.03, 0.03, 0.03, 6, BRONZE, sx * 0.3 + dx, dy, 0.065, { metalness: 0.45, roughness: 0.45 })
    }
  }
  const pull = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 5, 12), std(BRONZE, { metalness: 0.5, roughness: 0.4 }))
  pull.position.set(0.07, 0.82, 0.065)
  g.add(pull)
  // 门楣上方横披格心（暖光）
  latticePanel(g, 0, 1.7, 1.12, 0.17, 0.02, 4, 1)
  // 门楼屋顶
  hipRoof(g, 2.0, 1.26, 0.5, 0, 1.9, 0)
  lantern(g, -0.98, 1.94, 0.32)
}

/** 月洞门（后院粉墙上的圆洞意象） */
function moonGate(parent: THREE.Object3D, x: number, y: number, z: number) {
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.56, 24), new THREE.MeshBasicMaterial({ color: 0x0a0f14 }))
  hole.position.set(x, y, z + 0.005)
  parent.add(hole)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 6, 28), std(0xa39b8b, { roughness: 0.85 }))
  ring.position.set(x, y, z + 0.02)
  parent.add(ring)
}

/** 粉墙：石墙裙 + 白粉墙 + 瓦顶压檐 */
function wallRun(
  parent: THREE.Object3D,
  len: number,
  x: number, z: number,
  rotY = 0,
  h = 1.85,
) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  parent.add(g)
  const dadoH = Math.min(0.42, h * 0.26)
  box(g, len, dadoH, 0.28, WALL_DADO, 0, dadoH / 2, 0)
  box(g, len, h - dadoH, 0.24, WALL, 0, dadoH + (h - dadoH) / 2, 0)
  // 瓦顶压檐 + 脊
  box(g, len + 0.14, 0.13, 0.52, ROOF, 0, h + 0.065, 0, { roughness: 0.82 })
  box(g, len + 0.1, 0.07, 0.12, RIDGE, 0, h + 0.16, 0, { roughness: 0.7, metalness: 0.08 })
  return g
}

/** 墙面漏窗（暗色格心，仅装饰） */
function wallLattice(parent: THREE.Object3D, x: number, y: number, z: number, rotY: number) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotY
  parent.add(g)
  latticePanel(g, 0, 0, 0.92, 0.56, 0, 3, 2, true)
  box(g, 1.04, 0.06, 0.1, WOOD, 0, -0.33, 0.03)
}

function buildCourtyard() {
  const s = new THREE.Scene()
  s.background = null

  // 暮色冷月主光 + 暖灯点光（无阴影，单帧成本低）
  s.add(new THREE.HemisphereLight(0xdfe9f4, 0x2b2118, 1.22))
  const moon = new THREE.DirectionalLight(0xe2ecf8, 1.35)
  moon.position.set(-5.5, 7.5, 4.5)
  s.add(moon)
  const hallGlow = new THREE.PointLight(0xffbe7c, 6.8, 8.5, 2)
  hallGlow.position.set(0, 2.0, -1.35)
  s.add(hallGlow)
  const courtGlow = new THREE.PointLight(0xffb570, 4.0, 5.5, 2)
  courtGlow.position.set(1.25, 1.05, 1.85)
  s.add(courtGlow)
  const gateGlow = new THREE.PointLight(0xffb570, 2.6, 4.5, 2)
  gateGlow.position.set(4.35, 1.45, 4.1)
  s.add(gateGlow)

  // 胡桃木托盘底座 + 铜线压边 + 院内地面
  box(s, 14.0, 0.46, 12.6, 0x1e1813, 0, -0.23, 0, { roughness: 0.82 })
  box(s, 13.56, 0.03, 0.07, 0x8a7051, 0, 0.005, 6.02, { metalness: 0.3, roughness: 0.55 })
  box(s, 13.56, 0.03, 0.07, 0x8a7051, 0, 0.005, -6.02, { metalness: 0.3, roughness: 0.55 })
  box(s, 0.07, 0.03, 12.0, 0x8a7051, 6.74, 0.005, 0, { metalness: 0.3, roughness: 0.55 })
  box(s, 0.07, 0.03, 12.0, 0x8a7051, -6.74, 0.005, 0, { metalness: 0.3, roughness: 0.55 })
  box(s, 13.2, 0.05, 11.9, 0x413b32, 0, -0.005, 0, { roughness: 1 })
  // 墙根与庭角苔痕
  box(s, 10.6, 0.025, 0.42, MOSS, -0.4, 0.026, -5.18)
  box(s, 0.42, 0.025, 9.8, MOSS, -5.9, 0.026, 0)
  box(s, 2.3, 0.025, 0.34, MOSS, 3.2, 0.026, -1.68)

  // ---- 围墙（粉墙黛瓦）：后墙 / 左墙 / 右墙（留角门）/ 前矮墙剖切 ----
  wallRun(s, 12.5, 0, -5.55, 0, 1.95)
  wallRun(s, 10.9, -6.2, 0, Math.PI / 2, 1.72)
  // 右墙两段，中间留角门 z∈[2.85,4.15]
  wallRun(s, 8.45, 6.2, -1.375, Math.PI / 2, 1.72)
  wallRun(s, 1.45, 6.2, 4.875, Math.PI / 2, 1.72)
  // 前矮墙（剖切，不挡院内）
  wallRun(s, 12.5, 0, 5.55, 0, 0.98)
  // 左墙漏窗 + 后院月洞门
  wallLattice(s, -6.05, 1.02, 3.75, Math.PI / 2)
  moonGate(s, 4.15, 0.98, -5.4)

  // ---- 建筑：中轴正堂 / 西厢 ----
  house(s, { x: 0, z: -3.55, w: 5.4, d: 2.35, bodyH: 1.9, roofH: 1.12, kind: 'main' })
  house(s, { x: -4.95, z: -0.3, w: 3.4, d: 1.8, bodyH: 1.5, roofH: 0.78, rotY: Math.PI / 2, kind: 'wing' })

  // ---- 前院：方砖庭院 + 中轴石径 + 砖缝 ----
  box(s, 5.1, 0.035, 4.15, 0x6d685f, 0, 0.04, 1.0)
  box(s, 1.12, 0.03, 4.5, 0x8d8374, 0, 0.058, 0.42)
  box(s, 0.07, 0.025, 4.5, 0x5c574e, -0.63, 0.064, 0.42)
  box(s, 0.07, 0.025, 4.5, 0x5c574e, 0.63, 0.064, 0.42)
  // 方砖缝：横向 5 条 / 纵向 4 条
  for (const gz of [-0.9, 0.1, 1.1, 2.1, 3.0]) {
    box(s, 5.02, 0.012, 0.025, 0x4b4741, 0, 0.06, gz)
  }
  for (const gx of [-1.85, -0.75, 0.75, 1.85]) {
    box(s, 0.025, 0.012, 4.08, 0x4b4741, gx, 0.06, 1.0)
  }

  // ---- 影壁（右前角门内，面对角门） ----
  screenWall(s, 3.2, 4.15)

  // ---- 角门（右侧围墙，小门楼） ----
  cornerGate(s, 6.2, 3.5)

  // ---- 庭院松树（左前）+ 曲池（右中）+ 石灯 ----
  pine(s, -2.65, 2.2)
  stoneTable(s, -4.2, 3.35)
  pond(s, 2.75, 0.5, 1.42, 0.98)
  stoneLantern(s, 1.25, 1.85)

  // ---- 后院：竹丛 + 石水钵 + 苔地 + 小径 ----
  box(s, 2.55, 0.035, 2.7, 0x35493b, 4.15, 0.042, -3.55)
  box(s, 1.5, 0.025, 2.2, 0x777065, 3.35, 0.048, -2.9)
  bamboo(s, 3.95, -4.18, 2.35, -0.04)
  bamboo(s, 4.22, -4.34, 2.6, 0.03)
  bamboo(s, 4.48, -4.08, 2.15, 0.06)
  bamboo(s, 4.72, -4.32, 2.45, -0.02)
  bamboo(s, 4.06, -3.86, 1.85, 0.08)
  // 石水钵
  cylinder(s, 0.42, 0.48, 0.36, 9, STONE, 4.55, 0.2, -2.72)
  cylinder(s, 0.35, 0.35, 0.03, 9, 0x2f5b5e, 4.55, 0.39, -2.72, { roughness: 0.18, metalness: 0.35 })
  box(s, 0.55, 0.045, 0.055, WOOD_LIGHT, 4.55, 0.46, -2.72).rotation.z = 0.25
  rock(s, 3.35, 0.14, -3.1, 0.26, 0.2, 0.22, 0x6f6a60, 0.8)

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
  if (sharedHit) sharedHit.style.cursor = 'grabbing'
  try { sharedHit?.setPointerCapture(e.pointerId) } catch { /* noop */ }
}

function onPointerMove(e: PointerEvent) {
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    if (sharedHit) sharedHit.style.cursor = 'grabbing'
    azimuth = Math.min(BASE_AZIMUTH + MAX_AZIMUTH_DELTA, Math.max(BASE_AZIMUTH - MAX_AZIMUTH_DELTA, azimuth - dx * 0.0038))
    polar = Math.min(BASE_POLAR + MAX_POLAR_DELTA, Math.max(BASE_POLAR - MAX_POLAR_DELTA, polar + dy * 0.0014))
    syncRotated()
    requestRender()
    return
  }
  const hit = pickAt(e.clientX, e.clientY)
  if (sharedHit) sharedHit.style.cursor = hit ? 'pointer' : 'grab'
  if (hit !== hoveredId.value) setHovered(hit)
}

function endDrag(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  suppressClick = drag.moved
  drag = null
  if (sharedHit) sharedHit.style.cursor = 'grab'
  try { sharedHit?.releasePointerCapture(e.pointerId) } catch { /* noop */ }
  if (suppressClick) setTimeout(() => { suppressClick = false }, 0)
}

function onPointerLeave() {
  if (!drag) {
    setHovered(null)
    if (sharedHit) sharedHit.style.cursor = 'grab'
  }
}

/** 双击空白处回正视角（点到物件/标注时不触发，避免误跳转） */
function onDblClick(e: MouseEvent) {
  if (pickAt(e.clientX, e.clientY) === null && isRotated.value) resetView()
}

/** WebGL 上下文丢失：降级到 DOM 入口，避免留一块黑屏且无法操作 */
function onContextLost(e: Event) {
  e.preventDefault()
  if (disposed) return
  cancelAnimationFrame(rafId)
  renderQueued = false
  error.value = true
  ready.value = false
  renderer?.dispose()
  renderer = null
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
  boundCanvas = canvas
  canvas.addEventListener('webglcontextlost', onContextLost)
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
    renderer.toneMappingExposure = 1.12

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
    sharedHit.style.cursor = 'grab'
    sharedHit.addEventListener('pointerdown', onPointerDown)
    sharedHit.addEventListener('pointermove', onPointerMove)
    sharedHit.addEventListener('pointerup', endDrag)
    sharedHit.addEventListener('pointercancel', endDrag)
    sharedHit.addEventListener('pointerleave', onPointerLeave)
    sharedHit.addEventListener('click', onClick)
    sharedHit.addEventListener('dblclick', onDblClick)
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
    sharedHit.removeEventListener('dblclick', onDblClick)
    sharedHit.style.touchAction = ''
    sharedHit.style.userSelect = ''
    sharedHit.style.cursor = ''
    sharedHit = null
  }
  boundCanvas?.removeEventListener('webglcontextlost', onContextLost)
  boundCanvas = null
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
  roofMatShared?.dispose()
  roofMatShared = null
  roofTexShared?.dispose()
  roofTexShared = null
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
    radial-gradient(62% 46% at 70% 4%, rgba(170, 192, 214, 0.14), transparent 68%),
    radial-gradient(120% 90% at 30% 8%, #28323d 0%, #141b23 52%, #070a0e 100%);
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
.hall-reset {
  position: fixed;
  left: calc(14px + env(safe-area-inset-left, 0px));
  top: calc(10px + env(safe-area-inset-top, 0px));
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(212, 165, 116, 0.34);
  background: rgba(10, 12, 16, 0.58);
  color: color-mix(in srgb, var(--accent-text, var(--accent)) 86%, #fff 14%);
  font-size: var(--hf-f-xs);
  line-height: 1;
  letter-spacing: 0.5px;
  cursor: pointer;
  pointer-events: auto;
  opacity: 0.78;
  transition: opacity 160ms ease, border-color 160ms ease, background 160ms ease;
}
.hall-reset:hover,
.hall-reset:focus-visible {
  opacity: 1;
  border-color: rgba(212, 165, 116, 0.86);
  background: rgba(34, 25, 18, 0.88);
  outline: none;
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
  /* 窄屏顶部提示条变宽，回正键下移一行避免相叠 */
  .hall-reset { top: calc(42px + env(safe-area-inset-top, 0px)); }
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