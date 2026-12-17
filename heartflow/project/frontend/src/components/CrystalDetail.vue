<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="crystal" class="modal-overlay" @click.self="$emit('close')">
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="结晶详情" :style="{ borderColor: crystal.color + '44' }">
          <!-- 结晶展示区 -->
          <div class="crystal-display">
            <div class="crystal-icon" :style="{ color: crystal.color }">
              <svg viewBox="0 0 48 48" width="80" height="80">
                <defs>
                  <clipPath id="cd-img-clip"><circle cx="24" cy="24" r="18" /></clipPath>
                </defs>
                <g v-if="customDisplay" v-html="customDisplay"></g>
                <template v-else>
                  <polygon
                    :points="shapePoints"
                    fill="none"
                    :stroke="crystal.color"
                    stroke-width="1.5"
                    opacity="0.9"
                  />
                  <polygon
                    :points="shapePoints"
                    :fill="crystal.color + '22'"
                    :stroke="crystal.color"
                    stroke-width="0.5"
                    opacity="0.6"
                  />
                  <circle
                    v-for="i in 5" :key="i"
                    :cx="glowCx(i)" :cy="glowCy(i)" :r="glowR(i)"
                    :fill="crystal.color"
                    :opacity="glowOpacity(i)"
                    class="glow-particle"
                  />
                </template>
              </svg>
            </div>
            <div class="crystal-intensity">
              <div class="intensity-bar">
                <div class="intensity-fill" :style="{ width: `${crystal.intensity * 100}%`, background: crystal.color }"></div>
              </div>
              <span class="intensity-label">{{ Math.round(crystal.intensity * 100) }}% 纯度</span>
            </div>
          </div>

          <!-- 结晶信息 -->
          <div class="crystal-info">
            <div class="info-row">
              <span class="info-label">形状</span>
              <span class="info-value">{{ shapeLabel }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">生成时间</span>
              <span class="info-value">{{ formatCreatedAt }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">专注时长</span>
              <span class="info-value">{{ sessionDuration }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">专注状态</span>
              <span class="info-value" :class="sessionStatusClass">{{ sessionStatusLabel }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">繁度</span>
              <span class="info-value">{{ visuals?.complexity ?? '--' }}</span>
            </div>
            <div v-if="crystal.tags.length" class="info-row tags-row">
              <span class="info-label">标签</span>
              <span class="tags-list">
                <span v-for="tag in crystal.tags" :key="tag" class="tag" :style="{ borderColor: crystal.color + '44', color: crystal.color }">
                  {{ tag }}
                </span>
              </span>
            </div>
          </div>

          <!-- 形象定制（宪法第二条超级自定义） -->
          <div class="crystal-custom">
            <div class="hf-panel-title custom-title">形象定制</div>

            <div class="hf-panel-sub custom-sub">图标</div>
            <div class="custom-grid">
              <button
                v-for="m in MOTIFS" :key="m.key"
                class="custom-cell"
                :class="{ active: crystal?.motif === m.key }"
                :style="{ borderColor: crystal?.motif === m.key ? crystal.color : undefined }"
                @click="pickMotif(m.key)"
              >
                <svg viewBox="0 0 48 48" width="28" height="28" v-html="motifSvg(m.key, crystal?.color || '#aab4ff', true)"></svg>
                <span>{{ m.label }}</span>
              </button>
            </div>

            <div class="hf-panel-sub custom-sub">像素</div>
            <div class="custom-grid">
              <button
                v-for="p in PIXELS" :key="p.key"
                class="custom-cell"
                :class="{ active: crystal?.pixel === p.key }"
                :style="{ borderColor: crystal?.pixel === p.key ? crystal.color : undefined }"
                @click="pickPixel(p.key)"
              >
                <svg viewBox="0 0 48 48" width="28" height="28" v-html="pixelSvg(p.key, crystal?.color || '#aab4ff', true)"></svg>
                <span>{{ p.label }}</span>
              </button>
            </div>

            <div class="custom-actions">
              <button class="hf-btn" @click="fileInput?.click()">上传图片</button>
              <button class="hf-btn ghost" @click="clearCustom()">清除形象</button>
              <input ref="fileInput" type="file" accept="image/*" hidden @change="onUpload" />
            </div>
          </div>

          <!-- 感悟 -->
          <div v-if="crystal.insight" class="crystal-insight">
            <div class="insight-text">"{{ crystal.insight }}"</div>
          </div>

          <!-- 关闭按钮 -->
          <button class="close-btn" aria-label="关闭" @click="$emit('close')"><UiIcon name="close" /></button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import type { TimeCrystal, FocusSession } from '../types'
import { formatDate, formatDuration } from '../utils/time'
import { escapeHtml } from '../utils/html'
import { updateCrystal } from '../engine/storage/crystal'
// 接线结晶视觉孤儿 getCrystalVisuals（INCR-437：详情弹窗暴露 complexity 繁度）
import { getCrystalVisuals } from '../modules/crystal'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import {
  MOTIFS,
  PIXELS,
  motifSvg,
  pixelSvg,
} from '../modules/canvas/crystalMotifs'

const props = defineProps<{
  crystal: TimeCrystal | null
  session: FocusSession | null
}>()

const emit = defineEmits<{ close: [] }>()

const crystal = computed(() => props.crystal)
const session = computed(() => props.session)

// Esc 关闭 + 背景滚动锁：全站浮层统一契约
useEscapeDismiss(() => !!crystal.value, () => emit('close'))
useBodyScrollLock(() => !!crystal.value)

// INCR-437：接线结晶视觉孤儿 getCrystalVisuals（详情弹窗暴露 complexity 繁度）
// 仅取 complexity（基因派生·标签维度繁度 1-4）；color 与 crystal.color 等价、shape/glowIntensity
// 因与弹窗实际渲染口径不兼容（基因 shape 非展示 shape、glow 硬编码紫）故不接入渲染，避免回归。
const visuals = computed(() => (crystal.value ? getCrystalVisuals(crystal.value) : null))

/** 生成结晶 SVG 多边形点 */
const shapePoints = computed(() => {
  if (!crystal.value) return '24,4 44,24 24,44 4,24'
  switch (crystal.value.shape) {
    case 'sphere':
      return '24,6 40,18 36,38 12,38 8,18'
    case 'tetrahedron':
      return '24,4 44,36 4,36'
    case 'octahedron':
      return '24,4 44,24 24,44 4,24'
    case 'dodecahedron':
      return '24,2 42,14 38,36 10,36 6,14'
    case 'irregular':
      return '24,4 38,12 44,28 32,44 16,40 6,28 8,12'
    default:
      return '24,4 44,24 24,44 4,24'
  }
})

const shapeLabel = computed(() => {
  const map: Record<string, string> = {
    sphere: '灵球',
    tetrahedron: '四面体',
    octahedron: '八面体',
    dodecahedron: '十二面体',
    irregular: '异形',
  }
  return map[crystal.value?.shape ?? ''] ?? crystal.value?.shape ?? '--'
})

const formatCreatedAt = computed(() => {
  if (!crystal.value?.createdAt) return '--'
  return formatDate(crystal.value.createdAt, 'full')
})

const sessionDuration = computed(() => {
  if (!session.value) return '--'
  return formatDuration(Math.floor(session.value.elapsed / 1000))
})

const sessionStatusLabel = computed(() => {
  if (!session.value) return '--'
  const map: Record<string, string> = {
    completed: '完成',
    interrupted: '中断',
    focusing: '进行中',
  }
  return map[session.value.status] ?? session.value.status
})

const sessionStatusClass = computed(() => {
  return session.value?.status ?? ''
})

// 辉光粒子位置
function glowCx(i: number): number {
  return [24, 16, 32, 20, 28][i - 1] ?? 24
}
function glowCy(i: number): number {
  return [8, 28, 12, 36, 40][i - 1] ?? 24
}
function glowR(i: number): number {
  return [2, 1.5, 2.5, 1, 1.8][i - 1] ?? 2
}
function glowOpacity(i: number): number {
  return [0.6, 0.4, 0.7, 0.3, 0.5][i - 1] ?? 0.5
}

// ---- 形象定制 ----
const fileInput = ref<HTMLInputElement | null>(null)

/** 弹窗主图：有自定义形象时渲染对应 SVG（图片用 <image>） */
const customDisplay = computed(() => {
  const c = crystal.value
  if (!c) return ''
  if (c.image) {
    return `<image href="${escapeHtml(c.image)}" x="6" y="6" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#cd-img-clip)"/>`
  }
  if (c.motif) return motifSvg(c.motif, c.color, true)
  if (c.pixel) return pixelSvg(c.pixel, c.color, true)
  return ''
})

function pickMotif(key: string) {
  if (!crystal.value) return
  updateCrystal(crystal.value.id, { motif: key, pixel: undefined, image: undefined })
}
function pickPixel(key: string) {
  if (!crystal.value) return
  updateCrystal(crystal.value.id, { pixel: key, motif: undefined, image: undefined })
}
function onUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !crystal.value) return
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = reader.result as string
    if (crystal.value) {
      updateCrystal(crystal.value.id, { image: dataUrl, motif: undefined, pixel: undefined })
    }
  }
  reader.readAsDataURL(file)
  input.value = ''
}
function clearCustom() {
  if (!crystal.value) return
  updateCrystal(crystal.value.id, { motif: undefined, pixel: undefined, image: undefined })
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}

.modal-card {
  position: relative;
  width: 380px;
  max-width: 90vw;
  background: var(--bg-surface, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border, var(--glass-border));
  border-radius: var(--hf-r-badge);
  padding: var(--hf-s-3xl);
  max-height: 86vh;
  overflow-y: auto;
  backdrop-filter: blur(16px);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}

/* 结晶展示区 */
.crystal-display {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: var(--hf-s-2xl);
}

.crystal-icon {
  margin-bottom: var(--hf-s-md);
  filter: drop-shadow(0 0 20px currentColor);
}

.glow-particle {
  animation: float 3s var(--hf-ease-in-out) infinite;
}
.glow-particle:nth-child(2) { animation-delay: 0.5s; }
.glow-particle:nth-child(3) { animation-delay: 1s; }
.glow-particle:nth-child(4) { animation-delay: 1.5s; }
.glow-particle:nth-child(5) { animation-delay: 2s; }

@keyframes float {
  0%, 100% { opacity: 0.3; transform: translateY(0); }
  50% { opacity: 0.8; transform: translateY(-3px); }
}

.intensity-bar {
  width: 160px;
  height: 4px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  border-radius: var(--hf-r-hair);
  overflow: hidden;
}

.intensity-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  transition: width 0.6s var(--hf-ease-base);
}

.intensity-label {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  margin-top: var(--hf-s-xs);
  display: block;
  text-align: center;
}

/* 信息区 */
.crystal-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.info-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  font-size: var(--hf-f-base);
}

.info-label {
  opacity: 0.4;
  flex-shrink: 0;
}

.info-value {
  text-align: right;
}

.tags-row {
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid;
  font-size: var(--hf-f-xs);
  opacity: 0.8;
}

/* 形象定制 */
.crystal-custom {
  margin-bottom: var(--hf-s-lg);
  border-top: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  padding-top: var(--hf-s-md);
}
.custom-title {
  font-size: var(--hf-f-sm);
  font-weight: 600;
  margin-bottom: var(--hf-s-sm);
  opacity: 0.85;
}
.custom-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.45;
  margin: var(--hf-s-sm) 0 var(--hf-s-xs);
}
.custom-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.custom-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border, rgba(255, 255, 255, 0.1));
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.03);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  cursor: pointer;
  transition: all 0.18s var(--hf-ease-base);
}
.custom-cell:hover {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
}
.custom-cell.active {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
}
.custom-cell span {
  font-size: var(--hf-f-micro);
  opacity: 0.7;
}
.custom-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}
.custom-btn {
  flex: 1;
  padding: var(--hf-s-sm) 0;
  border-radius: var(--hf-r-md);
  border: none;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all 0.18s var(--hf-ease-base);
}
.custom-btn:hover {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.16);
}
.custom-btn.ghost {
  background: transparent;
  border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
  opacity: 0.7;
}

/* 专注状态颜色 */
.completed { color: #81c784; }
.interrupted { color: #ffb74d; }
.focusing { color: #64b5f6; }

/* 感悟 */
.crystal-insight {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-lg);
  margin-bottom: var(--hf-s-sm);
}

.insight-text {
  font-size: var(--hf-f-sm);
  font-style: italic;
  line-height: 1.6;
  opacity: 0.8;
}

/* 关闭按钮 */
.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-base);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.close-btn:hover {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  color: var(--text-primary);
}

/* 弹窗动画 */
.modal-enter-active {
  transition: all 0.3s var(--hf-ease-out);
}
.modal-leave-active {
  transition: all 0.2s var(--hf-ease-in);
}
.modal-enter-from {
  opacity: 0;
}
.modal-enter-from .modal-card {
  transform: scale(0.9) translateY(20px);
}
.modal-leave-to {
  opacity: 0;
}
.modal-leave-to .modal-card {
  transform: scale(0.95) translateY(10px);
}
</style>
