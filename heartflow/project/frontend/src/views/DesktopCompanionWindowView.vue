<!-- 幕僚球独立置顶窗：只渲染她本人，不加载 SPA 壳 -->
<template>
  <!-- 拖拽交给窗口层：角色在窗内位移会被 180×270 边界截断 -->
  <div ref="shellRef" class="dcw-shell" data-tauri-drag-region :class="{ 'is-menu-open': meteorOpen }">
    <CompanionSprite
      :width="160"
      :src="carrierSrc"
      :mood="mood"
      :attention="true"
      :line="`${name}，我在呢。`"
      @tap="onTap"
    />
    <!-- 流星功能菜单：三形态共享表现层，半径 66 适配 180 宽窗口 -->
    <CompanionMeteorMenu
      :open="meteorOpen"
      :items="meteorItems"
      :center="meteorCenter"
      :fired-key="firedKey"
      @select="onMeteorSelect"
      @close="closeMeteors"
    />
    <!-- 就地状态气泡：桌面窗没有 SPA 面板，轻量展示今日专注/好感 -->
    <Transition name="dcw-status">
      <div v-if="statusShow" class="dcw-status" role="status">{{ statusText }}</div>
    </Transition>
    <button class="dcw-close" data-tauri-drag-region="false" title="关闭幕僚球（双端总闸一并关闭）" aria-label="关闭幕僚球" @click="onClose"><UiIcon name="close" /></button>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CompanionSprite from '../components/companion/CompanionSprite.vue'
import CompanionMeteorMenu from '../components/companion/CompanionMeteorMenu.vue'
import { METEOR_R_COMPACT, meteorItemsOf, type IMeteorItem } from '../components/companion/companion-meteor-geometry'
import { useDesktopCompanion } from '../modules/desktop-companion'
import { moodFromCare } from '../components/companion/companion-moods'
import { useAdvisorStore } from '../stores/advisor'
import { hideDesktopCompanion } from '../modules/desktop-companion/window'
import { useAppearance } from '../modules/customization/useAppearance'
import { useDesktopCarrierSrc } from '../components/companion/use-desktop-carrier-src'
import { emitCompanionCommand, type CompanionCommandKey } from '../modules/companion/cross-window'
import type { AdvisorProfile } from '../types/advisor'

const companion = useDesktopCompanion()
const advisorStore = useAdvisorStore()
const name = computed(() => companion.state.value.name || '镜我')
const mood = computed(() => companion.state.value.temperament ?? moodFromCare(companion.mood.value.key))
/** 用户在幕僚设置导入的形态图，直接作为桌面立绘（无则默认） */
const carrierSrc = useDesktopCarrierSrc({ advisors: () => advisorStore.advisors as AdvisorProfile[] })

/** ✕ 是关闭而非临时隐藏：总闸回写，否则冷启动会按 KV 又把球弹回来。 */
function onClose() {
  useAppearance().setAdvisorFloatOn(false)
  void hideDesktopCompanion()
}

// ---- 流星菜单（半径 66 适配 180 宽窗口）----
const shellRef = ref<HTMLElement | null>(null)
const meteorOpen = ref(false)
const firedKey = ref<string | null>(null)
const meteorCenter = ref({ x: 0, y: 0 })
// 菜单几何只算一次（bob 随机值记忆化，重开菜单不重掷），避免重渲染重置空闲动画
const meteorItems: IMeteorItem[] = meteorItemsOf(METEOR_R_COMPACT)

function computeCenter() {
  const r = shellRef.value?.getBoundingClientRect()
  if (r) meteorCenter.value = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}
/** 点立绘：保留原有涨好感反馈，同时展开/收起功能菜单（与应用内球同交互语言）。 */
function onTap() {
  try { useAdvisorStore().onTap?.() } catch { /* 幕僚子系统不可用时静默跳过 */ }
  if (meteorOpen.value) closeMeteors()
  else burstMeteors()
}
function burstMeteors() {
  computeCenter()
  statusShow.value = false
  meteorOpen.value = true
}
function closeMeteors() {
  meteorOpen.value = false
  firedKey.value = null
}

// ---- 就地状态气泡 ----
const statusShow = ref(false)
const statusText = computed(() => `${name.value} · Lv.${companion.state.value.level} · 亲密 ${companion.state.value.affection}`)
let statusTimer: ReturnType<typeof setTimeout> | null = null
function showStatus() {
  statusShow.value = true
  if (statusTimer) clearTimeout(statusTimer)
  statusTimer = setTimeout(() => { statusShow.value = false }, 2600)
}

/** 菜单项执行：hide/status 就地；其余走跨窗通道交主窗执行（桌面窗无 router）。 */
function onMeteorSelect(m: IMeteorItem) {
  if (firedKey.value) return
  firedKey.value = m.key
  setTimeout(() => { firedKey.value = null }, 600)
  const key = m.key as CompanionCommandKey
  if (key === 'hide') {
    onClose()
    closeMeteors()
    return
  }
  if (key === 'status') {
    showStatus()
    closeMeteors()
    return
  }
  void emitCompanionCommand(key)
  closeMeteors()
}

/** 独立窗常驻桌面：每次获得焦点时同步外部事件涨的好感。 */
function onWindowFocus() { companion.refreshAffinity() }
onMounted(() => {
  companion.refreshAffinity()
  window.addEventListener('focus', onWindowFocus)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', onWindowFocus)
  if (statusTimer) clearTimeout(statusTimer)
})
</script>

<style scoped>
.dcw-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
  user-select: none;
}
/* 菜单展开时立绘缩到 0.9 让位（与应用内球 is-active 浮现同一交互语言） */
.dcw-shell:deep(.cs-root) {
  transition: transform var(--hf-motion-lg) var(--hf-ease-base), opacity var(--hf-motion-lg) var(--hf-ease-base);
}
.dcw-shell.is-menu-open:deep(.cs-root) {
  opacity: 0.92;
}
.dcw-status {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  max-width: 168px;
  padding: 6px 12px;
  border-radius: var(--hf-r-pill);
  background: rgba(26, 24, 30, 0.92);
  border: 1px solid var(--glass-clear-rim, rgba(212, 165, 116, 0.35));
  color: var(--text-primary);
  font-size: var(--hf-f-xs, 11px);
  white-space: nowrap;
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.4);
  pointer-events: none;
  z-index: calc(var(--z-jade, 20) + 6);
}
.dcw-status-enter-active, .dcw-status-leave-active { transition: opacity var(--hf-motion-lg) var(--hf-ease-base); }
.dcw-status-enter-from, .dcw-status-leave-to { opacity: 0; }
.dcw-close {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), .3);
  background: rgba(20, 16, 12, .7);
  color: var(--accent);
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--hf-motion-sm);
}
.dcw-shell:hover .dcw-close { opacity: 1; }
</style>
