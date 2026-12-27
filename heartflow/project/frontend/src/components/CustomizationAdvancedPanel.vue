<template>
  <section class="ca-panel" aria-label="高级定制">
    <div class="hf-panel-head ca-panel-head">
      <span class="hf-panel-title ca-panel-title">🎨 高级定制</span>
      <span class="hf-panel-sub ca-panel-sub">主题 · 材质 · 动画 · 快照</span>
    </div>

    <!-- 当前生效 -->
    <div class="ca-block">
      <span class="ca-block-label">当前生效</span>
      <div class="ca-active-row">
        <span class="ca-active-chip" :style="{ borderColor: (activeTheme?.primaryColor ?? '#3b82f6') + '66' }">🎨 {{ activeTheme?.name ?? '未创建主题' }}</span>
        <span class="ca-active-chip">🧱 {{ activeMaterial?.name }}</span>
        <span class="ca-active-chip">✨ {{ activeAnimation?.name }}</span>
      </div>
    </div>

    <!-- 主题管理 -->
    <div class="ca-block">
      <span class="ca-block-label">主题管理 · {{ themes.length }}</span>
      <div class="ca-row">
        <input v-model="themeName" class="ca-input" placeholder="主题名称" />
        <label class="ca-toggle"><input type="checkbox" v-model="themeDark" /> 暗色</label>
        <button class="hf-btn hf-btn--primary" @click="addTheme" :disabled="!themeName.trim()">创建</button>
      </div>
      <ul v-if="themes.length" class="ca-list">
        <li v-for="t in themes" :key="t.id" class="ca-item" :class="{ active: t.id === activeThemeId }">
          <span class="ca-swatch" :style="{ background: t.primaryColor }" />
          <span class="ca-item-name">{{ t.name }}</span>
          <span class="ca-item-meta">{{ t.isDark ? '暗' : '亮' }}</span>
          <button class="ca-mini" @click="activateTheme(t.id)">启用</button>
          <button class="ca-mini" @click="removeTheme(t.id)" aria-label="删除这套主题"><UiIcon name="close" /></button>
        </li>
      </ul>
      <p v-else class="ca-empty">还没有主题，创建一个开始定制。</p>
    </div>

    <!-- 内置主题预设 -->
    <div class="ca-block">
      <span class="ca-block-label">内置主题预设</span>
      <div class="ca-chips">
        <button
          v-for="p in THEME_PRESETS"
          :key="p.name"
          class="ca-chip"
          @click="applyPreset(p.name)"
        >🖌 {{ p.name }}</button>
      </div>
      <p class="ca-empty ca-preset-hint">一键套用预设，之后仍可继续微调（宪法第2条·超级自定义）。</p>
    </div>

    <!-- 材质 / 动画 -->
    <div class="ca-block">
      <span class="ca-block-label">材质预设</span>
      <div class="ca-chips">
        <button
          v-for="m in MATERIAL_PRESETS"
          :key="m.id"
          class="ca-chip"
          :class="{ active: m.id === activeMaterialId }"
          @click="applyMaterial(m.id)"
        >{{ MATERIAL_TYPE_META[m.type].icon }} {{ m.name }}</button>
      </div>
      <span class="ca-block-label ca-sub-label">动画预设</span>
      <div class="ca-chips">
        <button
          v-for="a in ANIMATION_PRESETS"
          :key="a.id"
          class="ca-chip"
          :class="{ active: a.id === activeAnimationId }"
          @click="applyAnimation(a.id)"
        >✨ {{ a.name }}</button>
      </div>
    </div>

    <!-- 空间快照 -->
    <div class="ca-block">
      <span class="ca-block-label">空间快照 · {{ snapshots.length }}</span>
      <div class="ca-row">
        <input v-model="snapName" class="ca-input" placeholder="快照名称" />
        <button class="hf-btn hf-btn--primary" @click="addSnapshot" :disabled="!snapName.trim()">存档</button>
      </div>
      <ul v-if="snapshots.length" class="ca-list">
        <li v-for="s in snapshots" :key="s.id" class="ca-item">
          <span class="ca-item-name">{{ s.name }}</span>
          <span class="ca-item-meta">{{ dayOf(s.createdAt) }}</span>
          <button class="ca-mini" @click="restoreSnapshot(s.id)">恢复</button>
          <button class="ca-mini" @click="removeSnapshot(s.id)" aria-label="删除这个快照"><UiIcon name="close" /></button>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { getLocalDateKey } from '../utils/time'
import { ref, computed } from 'vue'
import {
  useCustomizationAdvanced,
  MATERIAL_PRESETS,
  ANIMATION_PRESETS,
  MATERIAL_TYPE_META,
  THEME_PRESETS,
} from '../modules/customization/customization-advanced'

/** 本地日历日（dayOf）：UTC 串切日会把凌晨记录归到前一天 */
function dayOf(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

const c = useCustomizationAdvanced()

const themes = computed(() => c.themes.value)
const snapshots = computed(() => c.snapshots.value)
const activeTheme = computed(() => c.activeTheme.value)
const activeMaterial = computed(() => c.activeMaterial.value)
const activeAnimation = computed(() => c.activeAnimation.value)
const activeThemeId = computed(() => c.activeThemeId.value)
const activeMaterialId = computed(() => c.activeMaterialId.value)
const activeAnimationId = computed(() => c.activeAnimationId.value)

const themeName = ref('')
const themeDark = ref(false)
const snapName = ref('')

function addTheme() {
  if (!themeName.value.trim()) return
  c.createTheme(themeName.value.trim(), themeDark.value)
  themeName.value = ''
}
/** 一键应用内置主题预设（如「水墨晕染」），创建后立即启用 */
function applyPreset(name: string) {
  const theme = c.createThemeFromPreset(name)
  if (theme) c.activateTheme(theme.id)
}
function removeTheme(id: string) {
  c.deleteTheme(id)
}
function activateTheme(id: string) {
  c.activateTheme(id)
}
function applyMaterial(id: string) {
  c.applyMaterial(id)
}
function applyAnimation(id: string) {
  c.applyAnimation(id)
}
function addSnapshot() {
  if (!snapName.value.trim()) return
  c.createSnapshot(snapName.value.trim(), '')
  snapName.value = ''
}
function removeSnapshot(id: string) {
  c.deleteSnapshot(id)
}
function restoreSnapshot(id: string) {
  c.restoreSnapshot(id)
}
</script>

<style scoped>
.ca-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.ca-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.ca-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.ca-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.ca-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.ca-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.ca-sub-label {
  margin-top: var(--hf-s-sm);
}
.ca-active-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.ca-active-chip {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-2);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
}
.ca-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ca-input {
  flex: 1;
  min-width: 120px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.ca-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.ca-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ca-btn-primary {
  background: rgba(var(--accent-rgb), .12);
  border-color: rgba(var(--accent-rgb), .3);
  color: var(--accent-text);
}
.ca-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.ca-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ca-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.ca-item.active {
  border-color: rgba(107, 159, 196, 0.4);
  background: rgba(107, 159, 196, 0.06);
}
.ca-swatch {
  width: 14px;
  height: 14px;
  border-radius: var(--hf-r-xs);
  flex-shrink: 0;
}
.ca-item-name {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ca-item-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.ca-mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-overlay-white-7);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.ca-mini:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ca-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.ca-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--bg-surface);
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);

  min-height: var(--hf-ctrl-mini);
}
.ca-chip.active {
  background: rgba(107, 159, 196, 0.12);
  border-color: rgba(107, 159, 196, 0.35);
  color: var(--accent-text);
}
.ca-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  text-align: center;
}
</style>
