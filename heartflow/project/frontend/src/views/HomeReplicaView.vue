<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance hr">
    <!-- 3D 复刻舞台（程序化生成，无需外部资产） -->
    <div v-if="webglOk" class="hr-stage">
      <canvas ref="canvasRef" class="hr-canvas" :class="{ 'hr-canvas--pending': !sceneReady }"></canvas>

      <!-- 骨架：WebGL 初始化延后到首帧之后，期间先显示轻量占位，避免整页空白卡顿 -->
      <div v-if="!sceneReady" class="hr-scene-skeleton" role="status" aria-live="polite">
        <span class="hf-spinner" aria-hidden="true"></span>
        <span class="hr-scene-skeleton__text">正在生成 3D 家空间…</span>
      </div>

      <!-- 房间导航面板 -->
      <aside class="hr-rooms">
        <!-- 当前房间信息 -->
        <div class="hr-rooms__current">
          <RoomGlyph class="hr-rooms__current-icon" :room-id="currentRoomId" :fallback="currentRoomInfo?.icon" />
          <div class="hr-rooms__current-text">
            <h2 class="hr-rooms__title">{{ currentRoomInfo?.name }}</h2>
            <p class="hr-rooms__desc">{{ currentRoomInfo?.description }}</p>
          </div>
        </div>

        <!-- 氛围色条 -->
        <div class="hr-atmos-bar" :style="{ background: currentRoomInfo?.color }"></div>

        <!-- 导航按钮 -->
        <div class="hr-nav">
          <button class="hr-nav__btn" :disabled="isTransitioning" @click="navPrev" aria-label="上一个"><UiIcon name="previous" /></button>
          <span class="hr-nav__count">{{ roomIndex + 1 }} / {{ roomList.length }}</span>
          <button class="hr-nav__btn" :disabled="isTransitioning" @click="navNext" aria-label="下一个"><UiIcon name="next" /></button>
        </div>

        <!-- 房间列表 -->
        <ul class="hr-rooms__list">
          <li
            v-for="r in roomList"
            :key="r.id"
            class="hr-rooms__item"
            :class="{ active: r.id === currentRoomId }"
            role="button"
            tabindex="0"
            :aria-current="r.id === currentRoomId ? 'page' : undefined"
            :aria-label="'前往 ' + r.name"
            @click="onRoomClick(r.id)"
            @keydown.enter.self.prevent="onRoomClick(r.id)"
            @keydown.space.self.prevent="onRoomClick(r.id)"
          >
            <RoomGlyph class="hr-rooms__item-icon" :room-id="r.id" :fallback="r.icon" />
            <span class="hr-rooms__item-name">{{ r.name }}</span>
            <span class="hr-rooms__item-dot" :style="{ background: r.color }"></span>
          </li>
        </ul>

        <button class="hr-clear" type="button" @click="onClear">清除清单</button>
        <button class="hr-export" type="button" @click="onExport">导出 manifest</button>
        <button class="hr-enter-walk" type="button" @click="enterWalk" v-if="!walkMode">进入漫游</button>
      </aside>
      <!-- 第一人称漫游叠加层 -->
      <div v-if="walkMode" class="hr-walk">
        <div class="hr-crosshair"></div>
        <div class="hr-walk__room">{{ walkRoomName }}</div>
        <div class="hr-walk__hint">WASD / 方向键移动 · 鼠标转视角 · ESC 退出 · 走到门洞穿过房间</div>
        <button class="hr-walk__exit" type="button" @click="exitWalk">退出漫游</button>
      </div>
    </div>

    <!-- WebGL 不可用：降级说明 -->
    <div v-else data-enter class="hr-placeholder">
      <span class="hr-glyph">🏠</span>
      <h1 class="hr-title">家 · 1:1 3D 复刻</h1>
      <p class="hr-sub">蓝图 M3 · 程序化生成</p>
      <p class="hr-note">
        当前环境不支持 WebGL，无法渲染 3D 家空间。请使用支持 WebGL 的现代浏览器访问。
      </p>
      <p class="hr-empty">（数据全部留在本机，绝不外传）</p>
    </div>

    <!-- 清单编辑：导入 / 示例 -->
    <section class="hr-edit">
      <div class="hr-import">
        <label class="hr-import__label">粘贴 manifest JSON 直接导入：</label>
        <textarea
          class="hr-import__text"
          v-model="importText"
          rows="4"
          placeholder='{"version":1,"unit":"m","rooms":[{"id":"living-room","name":"客厅","model":"/home-replica/living-room.glb"}]}'
        aria-label="{&quot;version&quot;:1,&quot;unit&quot;:&quot;m&quot;,&quot;rooms&quot;:[{&quot;id&quot;:&quot;living-room&quot;,&quot;name&quot;:&quot;客厅&quot;,&quot;model&quot;:&quot;/home-replica/living-room.glb&quot;}]}" ></textarea>
        <div class="hr-import__actions">
          <button class="hr-import__btn" type="button" @click="onImport">导入清单</button>
          <button class="hr-import__file" type="button" @click="onPickFile">选择 .json 文件</button>
          <input
            ref="fileInputRef"
            class="hr-import__input"
            type="file"
            accept=".json,application/json"
            @change="onFile"
          aria-label="导入配置清单文件" />
        </div>
        <p v-if="importError" class="hr-import__error">{{ importError }}</p>
      </div>

      <div class="hr-sample">
        <button class="hr-sample__btn" type="button" @click="onLoadSample">
          载入示例家（完整 11 房间 · 含真实 3D 模型）
        </button>
        <p class="hr-sample__hint">一键加载完整内置家：11 个房间骨架 + 5 个真实 3D 模型覆盖，与默认家一致、不再退化空场景。可清除后导入你自己的户型图 / 3D 模型（支持 model / image / plan）。</p>

        <button class="hr-sample__btn hr-sample__btn--alt" type="button" @click="onLoadRealPlan">
          载入真实户型图（网上 CC0）
        </button>
        <p class="hr-sample__hint">从 Wikimedia Commons 取得的 CC0 授权真实户型图，演示 plan 格式平铺地面导入。可清除后导入你自己的户型图 / 3D 模型（支持 model / image / plan）。</p>
        <p v-if="sampleError" class="hr-import__error">{{ sampleError }}</p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import RoomGlyph from '../components/RoomGlyph.vue'
import { onMounted, onUnmounted, ref, computed, nextTick } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useDeferredSceneInit } from '../composables/useDeferredSceneInit'
import { sceneSkeletonHoldMs } from '../modules/customization/scene-skeleton-hold'
import {
  useHomeReplica,
  type HomeReplicaManifest,
} from '../modules/home/useHomeReplica'
import {
  useHomeReplicaNavigation,
  ROOM_DISPLAY_NAMES,
} from '../modules/home/useHomeReplicaNavigation'
import {
  createProceduralHomeScene,
  type ProceduralScene,
} from '../modules/home/useHomeReplicaProceduralScene'
import { SAMPLE_MANIFEST, REAL_FLOOR_PLAN_SAMPLE } from '../modules/home/homeReplicaSample'

const { entranceRef, entranceClass } = useViewEntrance()
const { manifest, load, save, reset } = useHomeReplica()
const {
  currentRoomId,
  currentRoom,
  roomList,
  isTransitioning,
  focusRoom,
  focusNext,
  focusPrev,
  endTransition,
} = useHomeReplicaNavigation()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const webglOk = ref(true)
const importText = ref('')
const importError = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)
const sampleError = ref('')

const currentRoomInfo = computed(() => {
  const room = currentRoom.value
  if (!room) return null
  return {
    icon: room.icon,
    name: room.name,
    description: room.description,
    color: room.atmosphereColor,
  }
})

const roomIndex = computed(() =>
  roomList.value.findIndex(r => r.id === currentRoomId.value),
)

let scene: ProceduralScene | null = null

function checkWebGL(): boolean {
  const canvas = canvasRef.value
  if (!canvas) return false
  try {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    return !!gl
  } catch {
    return false
  }
}

async function mountScene(): Promise<void> {
  const canvas = canvasRef.value
  if (!canvas) return

  if (!checkWebGL()) {
    webglOk.value = false
    return
  }

  scene?.dispose()
  scene = null

  const s = await createProceduralHomeScene(canvas, manifest.value, {
    initialRoomId: currentRoomId.value,
    onTransitionEnd: () => endTransition(),
  })

  if (s) {
    scene = s
    webglOk.value = true
  } else {
    webglOk.value = false
  }
}

/** 重挂载入口：统一走延迟调度（双 rAF / 骨架），避免 WebGL 同步初始化阻塞首帧。
 *  mountScene 内部已 catch createProceduralHomeScene 的失败，这里保留兜底。 */
function mountSceneSafely(): void {
  void nextTick()
    .then(() => schedule())
    .catch((e: unknown) => {
      console.warn('[home-replica] 场景调度失败：', e)
    })
}

// 延迟初始化：WebGL 上下文/着色器编译是 ~0.6s 原子长任务，延后到骨架首帧之后执行。
// minSkeletonMs 传 getter：超级自定义「骨架完整展示」开启时，补足一个 spinner 周期
// 才让 3D 就绪（缓存命中时骨架不再一闪而过）；默认关闭 ⇒ getter 返回 0 ⇒ 零行为变化。
const { sceneReady, schedule } = useDeferredSceneInit(() => mountScene(), {
  minSkeletonMs: sceneSkeletonHoldMs,
})

function onRoomClick(roomId: string): void {
  if (isTransitioning.value) return
  if (roomId === currentRoomId.value) return
  const ok = focusRoom(roomId)
  if (ok && scene) {
    scene.focusRoom(roomId)
  }
}

function navNext(): void {
  if (isTransitioning.value) return
  focusNext()
  if (scene) {
    scene.focusRoom(currentRoomId.value)
  }
}

function navPrev(): void {
  if (isTransitioning.value) return
  focusPrev()
  if (scene) {
    scene.focusRoom(currentRoomId.value)
  }
}

/** 键盘导航 */
function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault()
    navNext()
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault()
    navPrev()
  }
}

// ---- 第一人称漫游 ----
const walkMode = ref(false)
const walkRoomId = ref(currentRoomId.value)
const walkRoomName = computed(() => ROOM_DISPLAY_NAMES[walkRoomId.value] ?? walkRoomId.value)
function onRoomChange(id: string): void {
  walkRoomId.value = id
}
function enterWalk(): void {
  if (!scene) return
  scene.setOnRoomChange(onRoomChange)
  scene.enterWalkMode()
  walkMode.value = true
  window.removeEventListener('keydown', onKeydown)
}
function exitWalk(): void {
  if (!scene) return
  scene.exitWalkMode()
  walkMode.value = false
  window.addEventListener('keydown', onKeydown)
  focusRoom(walkRoomId.value)
}

function onClear(): void {
  scene?.dispose()
  scene = null
  reset()
  mountSceneSafely()
}

function onExport(): void {
  const m = manifest.value
  if (!m) return
  const json = JSON.stringify(m, null, 2)
  try {
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'home-replica-manifest.json'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  } catch (e) {
    console.warn('[home-replica] 导出失败，manifest：', json, e)
  }
}

function onImport(): void {
  importError.value = ''
  let parsed: unknown
  try {
    parsed = JSON.parse(importText.value)
  } catch (e) {
    importError.value = 'JSON 解析失败：' + (e as Error).message
    return
  }
  if (!save(parsed as HomeReplicaManifest)) {
    importError.value = '清单格式不合法（需 version:1 / unit:"m" / 非空 rooms，每项含 id、name、model）'
    return
  }
  importText.value = ''
  mountSceneSafely()
}

function onPickFile(): void {
  fileInputRef.value?.click()
}

function onFile(e: Event): void {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (!f) return
  const reader = new FileReader()
  reader.onload = () => {
    importText.value = String(reader.result ?? '')
    onImport()
  }
  reader.onerror = () => {
    importError.value = '文件读取失败'
  }
  reader.readAsText(f)
  input.value = ''
}

/** 载入内置示例家 */
function onLoadSample(): void {
  sampleError.value = ''
  if (!save(SAMPLE_MANIFEST)) {
    sampleError.value = '示例清单格式不合法'
    return
  }
  mountSceneSafely()
}

/** 载入真实网上户型图（CC0）示例 */
function onLoadRealPlan(): void {
  sampleError.value = ''
  if (!save(REAL_FLOOR_PLAN_SAMPLE)) {
    sampleError.value = '示例清单格式不合法'
    return
  }
  mountSceneSafely()
}

onMounted(() => {
  load()
  schedule()
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  scene?.dispose()
  scene = null
})
</script>

<style scoped>
.hr {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xl);
  padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl);
}
.hr-edit {
  width: 100%;
  max-width: 920px;
  box-sizing: border-box;
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-xl) var(--hf-s-xl);
  text-align: left;
}
.hr-stage {
  position: relative;
  display: flex;
  gap: var(--hf-s-xl);
  width: 100%;
  max-width: 920px;
  height: calc(100dvh - 140px);
  min-height: 420px;
}
.hr-canvas {
  flex: 1;
  min-width: 0;
  width: 100%;
  height: 100%;
  border-radius: var(--hf-r-lg);
  background: radial-gradient(120% 120% at 50% 20%, rgba(var(--accent-rgb), 0.06), transparent);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}
/* 骨架层：定位覆盖 canvas 区域，双 rAF 期间先绘制，场景就绪后移除 */
.hr-canvas--pending { visibility: hidden; }
.hr-scene-skeleton {
  position: absolute;
  /* 覆盖左侧 canvas 区域：右侧留给固定 260px 的导航面板 + 20px gap */
  inset: 0 calc(260px + var(--hf-s-xl)) 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: radial-gradient(120% 120% at 50% 20%, rgba(var(--accent-rgb), 0.06), transparent);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  color: var(--text-muted);
  pointer-events: none;
}
.hr-scene-skeleton__text { font-size: var(--hf-fs-sm, 13px); letter-spacing: 0.04em; }

/* ---- 房间导航面板 ---- */
.hr-rooms {
  width: 260px;
  flex: none;
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
.hr-rooms__current {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}
.hr-rooms__current-icon {
  font-size: var(--hf-icon-xl);
  line-height: 1;
  flex: none;
}
.hr-rooms__current-text {
  min-width: 0;
}
.hr-rooms__title {
  font-size: var(--hf-f-base);
  margin: 0 0 var(--hf-s-xs);
  color: var(--text-primary);
}
.hr-rooms__desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.5;
  margin: 0;
}

/* 氛围色条 */
.hr-atmos-bar {
  height: 3px;
  border-radius: var(--hf-r-hair);
  margin-bottom: var(--hf-s-md);
  opacity: 0.7;
  transition: background calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

/* 导航按钮 */
.hr-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}
.hr-nav__btn {
  background: rgba(var(--accent-rgb), 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: var(--text-primary);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  transition: background var(--hf-motion-sm);
}
.hr-nav__btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.24);
}
.hr-nav__btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.hr-nav__count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

/* 房间列表 */
.hr-rooms__list {
  list-style: none;
  padding: 0;
  margin: 0 0 var(--hf-s-md);
  flex: 1;
  overflow-y: auto;
}
.hr-rooms__item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) - 30ms);
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
}
.hr-rooms__item:hover {
  background: rgba(var(--accent-rgb), 0.08);
}
.hr-rooms__item.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--text-primary);
}
.hr-rooms__item-icon {
  font-size: var(--hf-icon-micro);
  flex: none;
}
.hr-rooms__item-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hr-rooms__item-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
  opacity: 0.7;
}

/* 操作按钮 */
.hr-clear {
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  color: var(--text-secondary);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  margin-bottom: var(--hf-s-xs);
}
.hr-clear:hover {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--text-primary);
}
.hr-export {
  background: rgba(var(--accent-rgb), 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: var(--text-primary);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  font-size: var(--hf-f-sm);
}
.hr-export:hover {
  background: rgba(var(--accent-rgb), 0.2);
}

/* ---- 降级说明 ---- */
.hr-placeholder {
  max-width: 520px;
  text-align: center;
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-3xl) var(--hf-s-3xl);
}
.hr-glyph {
  font-size: var(--hf-f-6xl);
}
.hr-title {
  font-size: var(--hf-f-xl);
  margin: var(--hf-s-md) 0 var(--hf-s-xs);
  color: var(--text-primary);
}
.hr-sub {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 1px;
}
.hr-note {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--text-secondary);
}
.hr-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-muted);
  margin-top: var(--hf-s-lg);
}

/* ---- 清单编辑 ---- */
.hr-sample {
  margin-top: var(--hf-s-lg);
  text-align: center;
}
.hr-sample__btn {
  background: rgba(var(--accent-rgb), 0.18);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  color: var(--text-primary);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  cursor: pointer;
  font-size: var(--hf-f-sm);
}
.hr-sample__btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.28);
}
.hr-sample__btn:disabled {
  opacity: 0.6;
  cursor: default;
}
.hr-sample__hint {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
  margin: var(--hf-s-sm) auto 0;
  max-width: 420px;
}
.hr-import {
  margin-top: var(--hf-s-lg);
  text-align: left;
}
.hr-import__label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-bottom: var(--hf-s-xs);
}
.hr-import__text {
  width: 100%;
  box-sizing: border-box;
  background: var(--hf-overlay-black-9);
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  line-height: 1.5;
  resize: vertical;
}
.hr-import__text:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.85);
}
.hr-import__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
  margin-top: var(--hf-s-sm);
}
.hr-import__btn,
.hr-import__file {
  background: rgba(var(--accent-rgb), 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  color: var(--text-primary);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  /* 原生 file input 在窄屏会吃掉 300px+，按钮若可收缩会被压成 36px 竖排文字。 */
  flex: 0 0 auto;
  white-space: nowrap;
}
.hr-import__btn:hover,
.hr-import__file:hover {
  background: rgba(var(--accent-rgb), 0.24);
}
.hr-import__input {
  /* 仅保留可点击的程序化入口，不再占据 flex 行宽；按钮仍通过 ref.click() 调起。 */
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}
.hr-import__error {
  font-size: var(--hf-f-xs);
  color: #ff8a8a;
  margin: var(--hf-s-sm) 0 0;
}

/* ---- 第一人称漫游 ---- */
.hr-walk {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: calc(var(--hf-z-raised) + 4);
}
.hr-crosshair {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(var(--hf-white-rgb), 0.85);
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.4);
}
.hr-walk__room {
  position: absolute;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--hf-f-base);
  color: var(--text-primary);
  background: var(--hf-overlay-black-11);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  letter-spacing: 1px;
}
.hr-walk__hint {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: var(--hf-overlay-black-11);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  white-space: nowrap;
}
.hr-walk__exit {
  position: absolute;
  bottom: 18px;
  right: 18px;
  pointer-events: auto;
  background: rgba(var(--accent-rgb), 0.2);
  border: 1px solid rgba(var(--accent-rgb), 0.4);
  color: var(--text-primary);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  font-size: var(--hf-f-sm);
}
.hr-walk__exit:hover {
  background: rgba(var(--accent-rgb), 0.32);
}
.hr-enter-walk {
  background: rgba(var(--accent-rgb), 0.18);
  border: 1px solid rgba(var(--accent-rgb), 0.32);
  color: var(--text-primary);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  margin-top: var(--hf-s-xs);
  width: 100%;
}
.hr-enter-walk:hover {
  background: rgba(var(--accent-rgb), 0.28);
}

/* 481–1080px：两列在此区间会挤压舞台（260px 侧栏 + width:100% 画布），
   房间面板会被推到视口外且 .main-content 裁剪后不可达，改为单列。 */
@media (min-width: 481px) and (max-width: 1080px) {
  .hr-stage {
    flex-direction: column;
    height: auto;
    min-height: 0;
    gap: var(--hf-s-lg);
  }

  .hr-canvas {
    flex: none;
    width: 100%;
    min-width: 0;
    height: 52vh;
    min-height: 280px;
  }

  /* 单列：canvas 在顶部 52vh，骨架覆盖同区域 */
  .hr-scene-skeleton {
    inset: 0 0 auto 0;
    height: 52vh;
    min-height: 280px;
  }

  .hr-rooms {
    width: 100%;
    max-width: none;
    flex: none;
    max-height: 320px;
  }
}

/* 480px 及以下 */
@media (max-width: 480px) {
  .hr {
    padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl);
    gap: var(--hf-s-lg);
  }

  .hr-stage {
    flex-direction: column;
    height: auto;
    min-height: 0;
    gap: var(--hf-s-md);
  }

  .hr-canvas {
    width: 100%;
    height: 52vh;
    min-height: 280px;
  }

  .hr-scene-skeleton {
    inset: 0 0 auto 0;
    height: 52vh;
    min-height: 280px;
  }

  .hr-rooms {
    width: 100%;
    flex: none;
    max-height: 320px;
  }

  .hr-edit {
    padding: var(--hf-s-lg) var(--hf-s-md);
  }

  .hr-placeholder {
    padding: var(--hf-s-2xl) var(--hf-s-xl);
  }
}
</style>
