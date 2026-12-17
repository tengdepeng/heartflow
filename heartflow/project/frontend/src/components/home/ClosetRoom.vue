<template>
  <div class="closet-room">
    <!-- 氛围光 -->
    <div class="ambient-light"></div>

    <!-- 场景装饰：衣帽间轮廓 -->
    <div class="room-decoration">
      <div class="wardrobe-outline">
        <div class="wardrobe-door wardrobe-door--left">
          <span class="door-handle"></span>
        </div>
        <div class="wardrobe-door wardrobe-door--right">
          <span class="door-handle"></span>
        </div>
      </div>
      <div class="shelf-line shelf-line--top"></div>
      <div class="shelf-line shelf-line--bottom"></div>
    </div>

    <!-- 标题 -->
    <div class="room-title">
      <span class="title-text">衣帽间</span>
      <span class="title-sub">记忆在此悬挂</span>
    </div>

    <!-- 记忆藏量（真实数据联动） -->
    <div class="closet-summary">
      <span class="summary-item"><b>{{ noteCount }}</b> 笔记</span>
      <span class="summary-dot">·</span>
      <span class="summary-item"><b>{{ crystalCount }}</b> 结晶</span>
      <span class="summary-dot">·</span>
      <span class="summary-item"><b>{{ memoryCount }}</b> 记忆</span>
    </div>

    <!-- 记忆光点 -->
    <div class="memory-points-container">
      <div
        v-for="(point, index) in memoryPoints"
        :key="point.id"
        class="memory-point"
        :class="{
          'memory-point--active': selectedPoint?.id === point.id,
          'memory-point--note': point.type === 'note',
          'memory-point--crystal': point.type === 'crystal',
        }"
        :style="point.style"
        role="button"
        tabindex="0"
        :aria-label="'查看记忆光点 ' + (index + 1)"
        @click="selectPoint(point)"
        @keydown.enter.self.prevent="selectPoint(point)"
        @keydown.space.self.prevent="selectPoint(point)"
      >
        <div class="point-glow"></div>
        <div class="point-core"></div>
        <div class="point-ripple" :style="{ animationDelay: `${index * 0.3 + 2}s` }"></div>
      </div>
    </div>

    <!-- 展开详情 -->
    <Transition name="point-expand">
      <div v-if="selectedPoint" class="point-detail-overlay" @click="selectedPoint = null">
        <div class="point-detail" role="dialog" aria-modal="true" aria-label="记忆详情" @click.stop>
          <button class="close-btn" @click="selectedPoint = null" aria-label="关闭">&times;</button>
          <div class="detail-header">
            <span class="detail-type">{{ typeLabel(selectedPoint.type) }}</span>
            <span class="detail-date">{{ formatDate(selectedPoint.createdAt) }}</span>
          </div>
          <h3 class="detail-title">{{ selectedPoint.title }}</h3>
          <p class="detail-content">{{ selectedPoint.content }}</p>
          <div v-if="selectedPoint.tags && selectedPoint.tags.length" class="detail-tags">
            <span v-for="tag in selectedPoint.tags" :key="tag" class="tag">{{ tag }}</span>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 手动记忆表单 -->
    <Transition name="point-expand">
      <div v-if="showMemoryForm" class="memory-form-overlay" @click="showMemoryForm = false">
        <div class="memory-form" role="dialog" aria-modal="true" aria-label="悬挂一段记忆" @click.stop>
          <button class="close-btn" @click="showMemoryForm = false" aria-label="关闭">&times;</button>
          <h3 class="form-title">悬挂一段记忆</h3>
          <input
            v-model="memoryForm.title"
            class="form-input"
            placeholder="标题（如：那年夏天的风）"
            maxlength="40"
          />
          <textarea
            v-model="memoryForm.content"
            class="form-textarea"
            placeholder="写点什么，让它在衣帽间里发光…"
            rows="4"
          ></textarea>
          <div class="form-actions">
            <button class="form-cancel" @click="showMemoryForm = false">取消</button>
            <button class="form-submit" @click="addMemory">悬挂</button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 底部导航 -->
    <div class="room-footer">
      <button class="add-btn" @click="showMemoryForm = true">
        <span class="add-btn-icon">&#10010;</span>
        添加记忆
      </button>
      <button class="nav-btn" @click="emit('navigate', 'bedroom')">
        <span class="nav-btn-icon">&#8594;</span>
        走向卧室
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { storage, trackStorage } from '../../engine/storage'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../../composables/useBodyScrollLock'

const emit = defineEmits<{
  (e: 'navigate', roomId: string): void
}>()

// ---- 类型 ----

interface MemoryPoint {
  id: string
  type: 'note' | 'crystal' | 'memory'
  title: string
  content: string
  tags: string[]
  createdAt: string
  style: {
    left: string
    top: string
    animationDelay: string
    size: string
  }
  color: string
}

interface ClosetMemory {
  id: string
  title: string
  content: string
  tags: string[]
  createdAt: string
}

// ---- 状态 ----

const memoryPoints = ref<MemoryPoint[]>([])
const selectedPoint = ref<MemoryPoint | null>(null)
const closetMemories = ref<ClosetMemory[]>([])
const showMemoryForm = ref(false)
const memoryForm = ref({ title: '', content: '' })

// Esc 关闭契约：详情浮层与记忆表单可叠（表单更晚渲染 ⇒ 处于栈顶）
useEscapeDismiss(() => !!selectedPoint.value, () => { selectedPoint.value = null })
useEscapeDismiss(() => showMemoryForm.value, () => { showMemoryForm.value = false })
useBodyScrollLock(() => !!selectedPoint.value || showMemoryForm.value)

// ---- 记忆藏量（真实数据联动）----
// trackStorage() 必须写在 getter 内：loadSchema 不碰任何 ref，
// 不显式建立依赖边的话 computed 会永久缓存（数字不刷新且零报错）。见 engine/storage.ts。
const noteCount = computed(() => {
  trackStorage()
  return storage.getNotes().filter((n) => !n.archived && !n.deletedAt).length
})
const crystalCount = computed(() => {
  trackStorage()
  return storage.getCrystals().length
})
const memoryCount = computed(() => {
  trackStorage()
  return storage.getKV<ClosetMemory[]>('hf:home:closet:memories', []).length
})

// ---- 工具 ----

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min
}

// ---- 加载数据 ----

onMounted(() => {
  const points: MemoryPoint[] = []

  // 加载笔记
  const notes = storage.getNotes()
  for (const note of notes) {
    if (note.archived || note.deletedAt) continue
    points.push({
      id: `note-${note.id}`,
      type: 'note',
      title: note.title || '无标题',
      content: note.content,
      tags: note.tags || [],
      createdAt: note.createdAt,
      style: {
        left: `${randomBetween(8, 85)}%`,
        top: `${randomBetween(12, 72)}%`,
        animationDelay: `${randomBetween(0, 4)}s`,
        size: `${randomBetween(6, 14)}px`,
      },
      color: '#d4a574',
    })
  }

  // 加载结晶
  const crystals = storage.getCrystals()
  for (const crystal of crystals) {
    points.push({
      id: `crystal-${crystal.id}`,
      type: 'crystal',
      title: `时间结晶 · ${crystal.shape}`,
      content: crystal.insight || '一段专注的时光凝聚而成',
      tags: crystal.tags || [],
      createdAt: crystal.createdAt,
      style: {
        left: `${randomBetween(8, 85)}%`,
        top: `${randomBetween(12, 72)}%`,
        animationDelay: `${randomBetween(0, 4)}s`,
        size: `${randomBetween(8, 16)}px`,
      },
      color: crystal.color || '#5ab8a0',
    })
  }

  // 加载衣帽间手动记忆
  closetMemories.value = storage.getKV<ClosetMemory[]>('hf:home:closet:memories', [])
  for (const mem of closetMemories.value) {
    points.push({
      id: `mem-${mem.id}`,
      type: 'memory',
      title: mem.title,
      content: mem.content,
      tags: mem.tags,
      createdAt: mem.createdAt,
      style: {
        left: `${randomBetween(8, 85)}%`,
        top: `${randomBetween(12, 72)}%`,
        animationDelay: `${randomBetween(0, 4)}s`,
        size: `${randomBetween(6, 14)}px`,
      },
      color: '#e5c07b',
    })
  }

  memoryPoints.value = points
})

// ---- 交互 ----

function selectPoint(point: MemoryPoint) {
  selectedPoint.value = point
}

function typeLabel(t: MemoryPoint['type']): string {
  if (t === 'note') return '笔记'
  if (t === 'memory') return '记忆'
  return '时间结晶'
}

function addMemory() {
  const title = memoryForm.value.title.trim()
  const content = memoryForm.value.content.trim()
  if (!title && !content) return
  const now = new Date().toISOString()
  const mem: ClosetMemory = {
    id: `${Date.now()}`,
    title: title || '未命名记忆',
    content,
    tags: ['衣帽间'],
    createdAt: now,
  }
  closetMemories.value = [...closetMemories.value, mem]
  storage.setKV('hf:home:closet:memories', closetMemories.value)
  memoryPoints.value = [
    ...memoryPoints.value,
    {
      id: `mem-${mem.id}`,
      type: 'memory',
      title: mem.title,
      content: mem.content,
      tags: mem.tags,
      createdAt: mem.createdAt,
      style: {
        left: `${randomBetween(8, 85)}%`,
        top: `${randomBetween(12, 72)}%`,
        animationDelay: `${randomBetween(0, 4)}s`,
        size: `${randomBetween(6, 14)}px`,
      },
      color: '#e5c07b',
    },
  ]
  memoryForm.value = { title: '', content: '' }
  showMemoryForm.value = false
}
</script>

<style scoped>
/* ============================================================
   衣帽间 · 深夜食堂暖琥珀主题
   ============================================================ */

.closet-room {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 560px;
  background: transparent;
  overflow: hidden;
  font-family: inherit;
}

/* ---- 内部区块入场错位动画 ---- */
.room-title,
.memory-points-container,
.room-footer {
  animation: closet-rise calc(var(--hf-motion-3xl) - 50ms) var(--hf-ease-smooth) both;
}
.room-title { animation-delay: calc(var(--hf-motion-xs) - 60ms); }
.memory-points-container { animation-delay: calc(var(--hf-motion-sm) + 10ms); }
.room-footer { animation-delay: calc(var(--hf-motion-lg) - 30ms); }

/* 摘要行已用 translateX(-50%) 居中，仅做淡入以免覆盖定位 */
.closet-summary {
  animation: closet-fade var(--hf-motion-3xl) var(--hf-ease-base) both;
  animation-delay: var(--hf-motion-xs);
}

@keyframes closet-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes closet-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .room-title,
  .closet-summary,
  .memory-points-container,
  .room-footer { animation: none; }
}

/* ---- 氛围光 ---- */

.ambient-light {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  background: radial-gradient(
    ellipse at 50% 30%,
    rgba(var(--text-primary-rgb), 0.04) 0%,
    transparent 60%
  );
}

/* ---- 场景装饰 ---- */

.room-decoration {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.wardrobe-outline {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 280px;
  height: 340px;
  display: flex;
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-white-rgb), 0.01);
}

.wardrobe-door {
  flex: 1;
  position: relative;
  border-right: 1px solid rgba(var(--accent-rgb), 0.06);
}

.wardrobe-door:last-child {
  border-right: none;
}

.door-handle {
  position: absolute;
  right: var(--hf-s-lg);
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 40px;
  background: rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-hair);
}

.wardrobe-door:last-child .door-handle {
  right: auto;
  left: var(--hf-s-lg);
}

.shelf-line {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: 180px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(var(--accent-rgb), 0.1),
    transparent
  );
}

.shelf-line--top {
  top: 30%;
}

.shelf-line--bottom {
  top: 70%;
}

/* ---- 标题 ---- */

.room-title {
  position: absolute;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
  z-index: calc(var(--hf-z-local) - 8);
  pointer-events: none;
}

.title-text {
  display: block;
  font-size: var(--hf-f-base);
  letter-spacing: 4px;
  color: var(--text-primary);
  font-weight: var(--hf-fw-regular);
}

.title-sub {
  display: block;
  font-size: var(--hf-f-micro);
  letter-spacing: 2px;
  color: rgba(var(--text-primary-rgb), 0.25);
  margin-top: var(--hf-s-xs);
}

/* ---- 记忆藏量 ---- */
.closet-summary {
  position: absolute;
  top: var(--hf-s-6xl);
  left: 50%;
  transform: translateX(-50%);
  z-index: calc(var(--hf-z-local) - 8);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: rgba(var(--text-primary-rgb), 0.45);
  pointer-events: none;
  white-space: nowrap;
}

.summary-item b {
  color: var(--accent-text, var(--accent));
  font-weight: var(--hf-fw-semibold);
  font-variant-numeric: tabular-nums;
}

.summary-dot {
  opacity: 0.35;
}

/* ---- 记忆光点容器 ---- */

.memory-points-container {
  position: absolute;
  inset: 0;
  z-index: calc(var(--hf-z-local) - 7);
}

/* ---- 记忆光点 ---- */

.memory-point {
  position: absolute;
  cursor: pointer;
  transform: translate(-50%, -50%);
  transition: transform var(--hf-motion-xl) var(--hf-ease-base), opacity var(--hf-motion-xl) var(--hf-ease-base);
}

.memory-point:hover {
  transform: translate(-50%, -50%) scale(1.4);
  z-index: var(--hf-z-local);
}

.memory-point--active {
  transform: translate(-50%, -50%) scale(1.6);
  z-index: var(--hf-z-local);
}

.point-core {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--point-color, var(--accent));
  position: relative;
  z-index: calc(var(--hf-z-local) - 8);
  transition: box-shadow var(--hf-motion-xl) var(--hf-ease-base);
}

.memory-point--note .point-core {
  background: var(--accent);
  box-shadow: 0 0 6px rgba(var(--accent-rgb), 0.5);
}

.memory-point--crystal .point-core {
  background: var(--accent-cyan);
  box-shadow: 0 0 6px rgba(90, 184, 160, 0.5);
}

.memory-point:hover .point-core {
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.7);
}

.memory-point--crystal:hover .point-core {
  box-shadow: 0 0 12px rgba(90, 184, 160, 0.7);
}

.point-glow {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(var(--accent-rgb), 0.15) 0%,
    transparent 70%
  );
  animation: glow-pulse 3s var(--hf-ease-in-out) infinite;
  pointer-events: none;
}

.memory-point--crystal .point-glow {
  background: radial-gradient(
    circle,
    rgba(90, 184, 160, 0.15) 0%,
    transparent 70%
  );
}

.point-ripple {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  animation: ripple-expand 5s var(--hf-ease-out) infinite;
  pointer-events: none;
}

.memory-point--crystal .point-ripple {
  border-color: rgba(90, 184, 160, 0.08);
}

@keyframes glow-pulse {
  0%, 100% { opacity: 0.4; transform: translate(-50%, -50%) scale(1); }
  50% { opacity: 0.8; transform: translate(-50%, -50%) scale(1.3); }
}

@keyframes ripple-expand {
  0% { opacity: 0.4; transform: translate(-50%, -50%) scale(0.8); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(2.5); }
}

/* ---- 详情弹窗 ---- */

.point-detail-overlay {
  position: absolute;
  inset: 0;
  z-index: calc(var(--hf-z-local) + 10);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-black-10);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.point-detail {
  width: 320px;
  max-width: 88vw;
  max-height: 70vh;
  overflow-y: auto;
  background: rgba(16, 13, 10, 0.96);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl) var(--hf-s-xl) var(--hf-s-xl);
  box-shadow:
    var(--hf-shadow-xl),
    0 0 24px rgba(var(--accent-rgb), 0.03);
  position: relative;
}

.close-btn {
  position: absolute;
  top: 10px;
  right: 14px;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: var(--hf-f-xl);
  cursor: pointer;
  line-height: 1;
  padding: var(--hf-s-xs);
  transition: color var(--hf-motion-md) var(--hf-ease-base);
  font-family: inherit;
}

.close-btn:hover {
  color: var(--text-bright);
}

.detail-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.detail-type {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.detail-date {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

.detail-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-regular);
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-sm);
  line-height: 1.4;
  letter-spacing: 1px;
}

.detail-content {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--text-primary-rgb), 0.6);
  margin: 0 0 var(--hf-s-md);
  white-space: pre-wrap;
  word-break: break-word;
}

.detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.tag {
  font-size: var(--hf-f-micro);
  letter-spacing: 0.5px;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--accent-text-rgb), 0.85);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

/* ---- 弹窗动画 ---- */

.point-expand-enter-active {
  transition: all var(--hf-motion-xl) var(--hf-ease-out);
}
.point-expand-leave-active {
  transition: all var(--hf-motion-md) var(--hf-ease-in);
}
.point-expand-enter-from {
  opacity: 0;
}
.point-expand-enter-from .point-detail {
  transform: scale(0.92) translateY(8px);
}
.point-expand-leave-to {
  opacity: 0;
}
.point-expand-leave-to .point-detail {
  transform: scale(0.96);
}

.point-detail {
  transition: transform var(--hf-motion-xl) var(--hf-ease-out);
}

/* ---- 底部导航 ---- */

.room-footer {
  position: absolute;
  bottom: var(--hf-s-2xl);
  left: 50%;
  transform: translateX(-50%);
  z-index: calc(var(--hf-z-local) - 5);
  display: flex;
  gap: var(--hf-s-sm);
}

.add-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--bg-primary-rgb), 0.85);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.2);
}

.add-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.35);
  color: var(--text-primary);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3), 0 0 16px rgba(var(--accent-rgb), 0.06);
  transform: translateY(-1px);
}

.add-btn-icon {
  font-size: var(--hf-icon-micro);
  opacity: 0.7;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.add-btn:hover .add-btn-icon {
  transform: rotate(90deg);
  opacity: 1;
}

.nav-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--bg-primary-rgb), 0.85);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.2);
}

.nav-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--text-primary);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3), 0 0 16px rgba(var(--accent-rgb), 0.03);
  transform: translateY(-1px);
}

.nav-btn-icon {
  font-size: var(--hf-icon-micro);
  opacity: 0.5;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.nav-btn:hover .nav-btn-icon {
  transform: translateX(3px);
  opacity: 0.8;
}

/* ---- 手动记忆表单 ---- */

.memory-form-overlay {
  position: absolute;
  inset: 0;
  z-index: calc(var(--hf-z-local) + 20);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-black-11);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.memory-form {
  width: 320px;
  max-width: 88vw;
  background: rgba(16, 13, 10, 0.97);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl) var(--hf-s-xl) var(--hf-s-xl);
  box-shadow: var(--hf-shadow-xl);
  position: relative;
}

.form-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-regular);
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 1px;
  text-align: center;
}

.form-input,
.form-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--accent-rgb), 0.04);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  margin-bottom: var(--hf-s-md);
  resize: none;
}

.form-input:focus,
.form-textarea:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.3);
}

.form-input::placeholder,
.form-textarea::placeholder {
  color: rgba(var(--text-primary-rgb), 0.25);
}

.form-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

.form-cancel,
.form-submit {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.form-cancel {
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-medium);
}

.form-cancel:hover {
  color: var(--text-primary);
}

.form-submit {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.form-submit:hover {
  background: rgba(var(--accent-rgb), 0.18);
}

/* ---- 无数据提示 ---- */

.memory-points-container:empty::after {
  content: '暂无记忆光点，开始专注或记录笔记吧';
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--text-primary-rgb), 0.15);
  pointer-events: none;
}

/* ---- 响应式 ---- */

@media (max-width: 639px) {
  .wardrobe-outline {
    width: 200px;
    height: 260px;
  }

  .shelf-line {
    width: 120px;
  }

  .room-title {
    top: var(--hf-s-md);
  }

  .title-text {
    font-size: var(--hf-f-sm);
  }

  .point-detail {
    width: 280px;
    padding: var(--hf-s-xl) var(--hf-s-lg) var(--hf-s-lg);
  }
}
</style>