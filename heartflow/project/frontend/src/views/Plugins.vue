<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance pl">
    <RoomLayout :headless="shellProps.embedded"
      title="插件管理"
      kicker="管理你的插件"
      align="center"
      data-enter
    >
      <!-- 插件市场（隐藏房间父房内链） -->
      <template #actions>
        <button type="button" class="hf-btn pl-btn-toggle" @click="goPluginMarket">插件市场</button>
      </template>

    <!-- Overview Cards -->
    <div data-enter class="pl-overview">
      <div class="pl-overview-card">
        <span class="pl-overview-num">{{ officialPlugins.length }}</span>
        <span class="pl-overview-label">核心插件</span>
      </div>
      <div class="pl-overview-card">
        <span class="pl-overview-num">{{ thirdParty.length }}</span>
        <span class="pl-overview-label">第三方插件</span>
      </div>
      <div class="pl-overview-card">
        <span class="pl-overview-num">{{ plugins.length }}</span>
        <span class="pl-overview-label">总计</span>
      </div>
    </div>

    <!-- 插件生态总览（INCR-384 补挂载孤儿桥接面板 PluginEcosystemPanel：usePluginEcosystemBridge 聚合生态概览/分类/沙箱守卫/调度器/市场健康/权限风险/建议七面, Plugins.vue 原走 resonance usePlugin store+网格, 桥接层聚合 computed 面零呈现, 真缺口） -->
    <PluginEcosystemPanel />

    <!-- 核心插件 -->
    <section data-enter class="pl-core-section">
      <h2 class="pl-section-title">核心插件（内置）</h2>
      <div class="pl-plugin-grid">
        <div
          v-for="p in officialPlugins"
          :key="p.manifest.meta.id"
          class="pl-plugin-card"
          :class="{ disabled: !p.enabled }"
        >
          <div class="pl-plugin-icon">{{ p.manifest.meta.icon }}</div>
          <div class="pl-plugin-info">
            <div class="pl-plugin-name">
              {{ p.manifest.meta.name }}
              <span class="pl-plugin-version">v{{ p.manifest.meta.version }}</span>
            </div>
            <div class="pl-plugin-desc">{{ p.manifest.meta.description }}</div>
            <div v-if="capsOf(p).length" class="plugin-caps">
              <div class="caps-head">
                <span class="caps-head-title">提供的能力</span>
                <span class="caps-count">{{ capsOf(p).length }}</span>
              </div>
              <div class="caps-list">
                <div v-for="cap in capsOf(p)" :key="cap.id" class="cap-row" :title="cap.description">
                  <span class="cap-dot" :class="capState(p, cap)"></span>
                  <span class="cap-label">{{ cap.label }}</span>
                  <span class="cap-state" :class="capState(p, cap)">{{ capStateLabel(capState(p, cap)) }}</span>
                </div>
              </div>
            </div>
            <div class="plugin-perms">
              <div class="perm-head">
                <span class="perm-head-title">所需权限</span>
                <button
                  type="button"
                  class="perm-revoke-all"
                  :disabled="(p.granted ?? p.manifest.permissions).length === 0"
                  @click="revokeAll(p)"
                >撤销全部</button>
              </div>
              <div class="perm-list">
                <div v-for="perm in p.manifest.permissions" :key="perm" class="perm-row">
                  <span class="perm-label">{{ permLabel(perm) }}</span>
                  <button
                    type="button"
                    class="perm-switch"
                    role="switch"
                    :aria-checked="isGranted(p, perm)"
                    :class="{ on: isGranted(p, perm) }"
                    :title="isGranted(p, perm) ? '点击撤销该权限' : '点击授予该权限'"
                    @click="togglePerm(p, perm)"
                  ><span class="perm-knob"></span></button>
                </div>
              </div>
            </div>
          </div>
          <div class="plugin-status">
            <span v-if="p.enabled" class="status-on">● 运行中</span>
            <span v-else class="status-off">○ 已禁用</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 第三方插件 -->
    <section class="pl-third-section" v-if="thirdParty.length > 0">
      <h2 class="pl-section-title">已安装插件</h2>
      <div class="pl-plugin-grid">
        <div
          v-for="p in thirdParty"
          :key="p.manifest.meta.id"
          class="pl-plugin-card"
          :class="[{ disabled: !p.enabled }, `tier-${p.manifest.meta.tier}`]"
        >
          <div class="pl-plugin-icon">{{ p.manifest.meta.icon }}</div>
          <div class="pl-plugin-info">
            <div class="pl-plugin-name">
              {{ p.manifest.meta.name }}
              <span class="pl-plugin-version">v{{ p.manifest.meta.version }}</span>
              <span class="tier-badge" :class="`tier-${p.manifest.meta.tier}`">
                {{ tierLabel(p.manifest.meta.tier) }}
              </span>
            </div>
            <div class="pl-plugin-desc">{{ p.manifest.meta.description }}</div>
            <div v-if="p.manifest.meta.author" class="plugin-author">
              by {{ p.manifest.meta.author }}
            </div>
            <div v-if="capsOf(p).length" class="plugin-caps">
              <div class="caps-head">
                <span class="caps-head-title">提供的能力</span>
                <span class="caps-count">{{ capsOf(p).length }}</span>
              </div>
              <div class="caps-list">
                <div v-for="cap in capsOf(p)" :key="cap.id" class="cap-row" :title="cap.description">
                  <span class="cap-dot" :class="capState(p, cap)"></span>
                  <span class="cap-label">{{ cap.label }}</span>
                  <span class="cap-state" :class="capState(p, cap)">{{ capStateLabel(capState(p, cap)) }}</span>
                </div>
              </div>
            </div>
            <div class="plugin-perms">
              <div class="perm-head">
                <span class="perm-head-title">所需权限</span>
                <button
                  type="button"
                  class="perm-revoke-all"
                  :disabled="(p.granted ?? p.manifest.permissions).length === 0"
                  @click="revokeAll(p)"
                >撤销全部</button>
              </div>
              <div class="perm-list">
                <div v-for="perm in p.manifest.permissions" :key="perm" class="perm-row">
                  <span class="perm-label">{{ permLabel(perm) }}</span>
                  <button
                    type="button"
                    class="perm-switch"
                    role="switch"
                    :aria-checked="isGranted(p, perm)"
                    :class="{ on: isGranted(p, perm) }"
                    :title="isGranted(p, perm) ? '点击撤销该权限' : '点击授予该权限'"
                    @click="togglePerm(p, perm)"
                  ><span class="perm-knob"></span></button>
                </div>
              </div>
            </div>
          </div>
          <div class="pl-plugin-actions">
            <button
              class="hf-btn pl-btn-toggle"
              :class="{ active: p.enabled }"
              @click="pluginBridge.toggle(p.manifest.meta.id)"
            >
              {{ p.enabled ? '禁用' : '启用' }}
            </button>
            <button
              class="hf-btn pl-btn-uninstall"
              @click="uninstall(p.manifest.meta.id)"
              title="卸载"
            >✕</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 空状态 -->
    <EmptyState v-if="plugins.length === 0" icon="🔌" title="插件管理器尚未初始化" :glow="false" cta-label="" />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { askConfirm } from '../composables/useConfirm'
import { usePlugin } from '../resonance/bridges/plugin'
import type {
  PluginTier,
  PluginRuntime,
  PluginPermission,
  PluginCapability,
} from '../modules/plugin/types'
import { PERMISSION_LABELS } from '../modules/plugin/types'
import { useViewEntrance } from '../composables/useViewEntrance'
import PluginEcosystemPanel from '../components/PluginEcosystemPanel.vue'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'

const router = useRouter()
const { entranceRef, entranceClass } = useViewEntrance()
const pluginBridge = usePlugin()
const { plugins, officialPlugins } = pluginBridge

/** 插件市场是独立路由（经 /plugin-market 重定向到造物工坊对应 tab），不是房间图节点 */
function goPluginMarket(): void {
  void router.push('/plugin-market')
}

onMounted(() => {
  pluginBridge.init()
})

const thirdParty = computed(() =>
  plugins.value.filter(p => p.manifest.meta.tier !== 'official')
)

function tierLabel(t: PluginTier): string {
  const map: Record<PluginTier, string> = {
    official: '官方',
    community: '社区',
    experimental: '实验',
  }
  return map[t] ?? t
}

/** 权限中文名（缺省回退原始串） */
function permLabel(perm: string): string {
  return PERMISSION_LABELS[perm as PluginPermission] ?? perm
}

/** 该权限当前是否已授予 */
function isGranted(p: PluginRuntime, perm: string): boolean {
  const granted = p.granted ?? p.manifest.permissions
  return (granted as string[]).includes(perm)
}

/** 逐项开关：授予 / 撤销 */
function togglePerm(p: PluginRuntime, perm: string) {
  pluginBridge.setPermission(p.manifest.meta.id, perm as PluginPermission, !isGranted(p, perm))
}

/** 一键撤销：清空该插件全部权限 */
function revokeAll(p: PluginRuntime) {
  pluginBridge.revokeAllPermissions(p.manifest.meta.id)
}

/** 该插件对外声明的能力 */
function capsOf(p: PluginRuntime): PluginCapability[] {
  return p.manifest.capabilities ?? []
}

/** 能力就绪状态（与能力注册表前四重门控一致：插件启用 + 权限已授予） */
type CapState = 'ready' | 'unauthorized' | 'disabled'
function capState(p: PluginRuntime, cap: PluginCapability): CapState {
  if (!p.enabled) return 'disabled'
  if (!isGranted(p, cap.permission)) return 'unauthorized'
  return 'ready'
}

function capStateLabel(s: CapState): string {
  return s === 'ready' ? '就绪' : s === 'unauthorized' ? '未授权' : '已禁用'
}

async function uninstall(id: string) {
  if (await askConfirm('确定要卸载此插件吗？卸载后数据不受影响。', { danger: true })) {
    pluginBridge.uninstallPlugin(id)
  }
}
</script>

<style scoped>
/* ===== Global ===== */
.pl {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  padding: var(--hf-s-5xl) var(--hf-s-2xl) 80px;
  position: relative;
  z-index: var(--hf-z-raised);
  background: transparent;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .pl { max-width: var(--hf-content-width-wide, 860px); }
}

.pl :deep(.room-layout__body) {
  /* 房间模块尺寸统一契约：水平/顶部 padding 从视图根移交 body（外层不再二次限宽/留白） */
  padding: var(--hf-s-5xl) var(--hf-s-2xl) 0;
  gap: 0;
}

/* Ambient glow pseudo-elements */
.pl::before,
.pl::after {
  content: '';
  position: fixed;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.pl::before {
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.07) 0%, transparent 70%);
  top: -120px;
  left: 50%;
  transform: translateX(-50%);
}

.pl::after {
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.05) 0%, transparent 70%);
  bottom: -80px;
  right: -80px;
}

/* ===== Overview Cards ===== */
.pl-overview {
  display: flex;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-3xl);
  margin-bottom: var(--hf-s-4xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.pl-overview-card {
  flex: 1;
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-lg) var(--hf-s-md);
  text-align: center;
  backdrop-filter: blur(4px);
  transition: border-color var(--hf-motion-xl);
}

.pl-overview-card:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}

.pl-overview-num {
  display: block;
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-text);
  line-height: 1.2;
}

.pl-overview-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-pl-overview-label-fg, 0.8));
  margin-top: var(--hf-s-xs);
  letter-spacing: 1px;
}

/* ===== Sections ===== */
.pl-core-section,
.pl-third-section {
  margin-bottom: var(--hf-s-3xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.pl-section-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-md) 0;
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.12);
  letter-spacing: 0.5px;
}

/* ===== Plugin Grid ===== */
.pl-plugin-grid {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pl-plugin-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-md);
  transition: all var(--hf-motion-xl);
  position: relative;
  overflow: hidden;
}

.pl-plugin-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.04) 0%, transparent 50%);
  pointer-events: none;
}

.pl-plugin-card:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-white-3);
}

.pl-plugin-card.disabled {
  opacity: 0.5;
}

.pl-plugin-card.tier-experimental {
  border-color: rgba(var(--accent-rgb), 0.15);
}

.pl-plugin-icon {
  font-size: var(--hf-icon-lg);
  flex-shrink: 0;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  position: relative;
  z-index: var(--hf-z-raised);
}

.pl-plugin-info {
  flex: 1;
  min-width: 0;
  position: relative;
  z-index: var(--hf-z-raised);
}

.pl-plugin-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  margin-bottom: var(--hf-s-xxs);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.pl-plugin-version {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-pl-plugin-version-fg, 0.8));
  font-weight: var(--hf-fw-regular);
}

.tier-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  font-weight: var(--hf-fw-medium);
}

.tier-badge.tier-community {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}

.tier-badge.tier-experimental {
  background: rgba(255, 193, 7, 0.12);
  color: var(--w2-fg-warn, #ffc107);
}

.pl-plugin-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-pl-plugin-desc-fg, 0.8));
  margin-bottom: var(--hf-s-xs);
}

.plugin-author {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-plugin-author-fg, 0.8));
  margin-bottom: var(--hf-s-xs);
}

.plugin-perms {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.plugin-caps {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
}

.caps-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.caps-head-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-caps-head-title-fg, 0.8));
  letter-spacing: 1px;
}

.caps-count {
  font-size: var(--hf-f-micro);
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.caps-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.cap-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.cap-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.25);
}

.cap-dot.ready {
  background: #a5d6a7;
  box-shadow: 0 0 6px rgba(165, 214, 167, 0.5);
}

.cap-dot.unauthorized {
  background: #ffc107;
}

.cap-dot.disabled {
  background: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.2);
}

.cap-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72);
}

.cap-state {
  margin-left: auto;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.5px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.8);
}

.cap-state.ready {
  color: var(--w2-fg-ok, #a5d6a7);
}

.cap-state.unauthorized {
  color: var(--w2-fg-warn, #ffc107);
}

.cap-state.disabled {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}

.perm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.perm-head-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-perm-head-title-fg, 0.8));
  letter-spacing: 1px;
}

.perm-revoke-all {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(239, 154, 154, 0.25);
  background: transparent;
  color: var(--w2-fg-danger, rgba(239, 154, 154, 0.8));
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-lg);

  min-height: var(--hf-ctrl-mini);
}

.perm-revoke-all:hover:not(:disabled) {
  background: rgba(239, 154, 154, 0.1);
  border-color: rgba(239, 154, 154, 0.45);
  color: var(--w2-fg-danger, #ef9a9a);
}

.perm-revoke-all:disabled {
  opacity: 0.35;
  cursor: default;
  border-color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.12);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.3);
}

.perm-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.perm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.perm-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.8);
}

/* 权限开关 */
.perm-switch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  position: relative;
  width: 38px;
  height: 20px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.08);
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
  transition: all var(--hf-motion-lg);

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}

.perm-switch .perm-knob {
  position: absolute;
  top: 50%;
  left: var(--hf-s-xxs);
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  transition: all var(--hf-motion-lg);
}

.perm-switch.on {
  background: rgba(var(--accent-rgb), 0.35);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.perm-switch.on .perm-knob {
  left: var(--hf-s-xl);
  background: var(--accent, #d4a574);
}

.perm-switch:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.5);
  outline-offset: 2px;
}

.perm-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.8);
  font-family: var(--font-mono, monospace);
}

.plugin-status {
  flex-shrink: 0;
  position: relative;
  z-index: var(--hf-z-raised);
}

.status-on {
  font-size: var(--hf-f-xs);
  color: var(--w2-fg-ok, #a5d6a7);
}

.status-off {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.8);
}

/* ===== Actions ===== */
.pl-plugin-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
  position: relative;
  z-index: var(--hf-z-raised);
}

.pl-btn-toggle {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.8);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-xl);
}

.pl-btn-toggle:hover {
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--text-primary);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.pl-btn-toggle.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.35);
  color: var(--accent-text);
}

.pl-btn-uninstall {
  width: 28px;
  height: 28px;
  border-radius: var(--hf-r-xs);
  border: 1px solid transparent;
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), var(--w2-pl-btn-uninstall-fg, 0.7));
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-xl);
}

.pl-btn-uninstall:hover {
  color: var(--danger);
  border-color: rgba(var(--danger-rgb), .3);
  background: rgba(var(--danger-rgb), .08);
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .pl { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .pl-overview { gap: var(--hf-s-sm); }
  .pl-overview-card { padding: var(--hf-s-md) var(--hf-s-sm); }
  .pl-plugin-grid { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .pl { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .pl-overview { flex-direction: column; }
  .pl-section-title { font-size: var(--hf-f-xs); }
}

@media (max-width: 480px) {
  .pl { padding: var(--hf-s-md); }
  .pl-overview { flex-direction: column; gap: var(--hf-s-xs); }
  .pl-section-title { font-size: var(--hf-f-sm); }
}

/* W2 第42批：暖墨通道低 alpha 簇（/plugins 路由深底 wcagFail 30 条 + 浅底同源失败）。
   本簇 7 类共用 --hf-ink-warm-232-221-208-rgb，alpha 0.3~0.5 在深底(bg 20,18,24)与
   浅底(bg 250,249,247，通道自动翻 62,52,40) 两侧均不达标：
     深底 2.7 / 3.67 / 4.25 / 2.3(glyph)
     浅底 1.96 / 2.46 / 2.77 / 1.76(glyph)
   通道在浅底已自动翻深墨 ⇒ 提 alpha 在双主题上同向提升对比度，故深浅统一取值，
   无需 [data-bg="light"] 覆写（实测深底 9.15、浅底 6.30~8.55）。
   ⚠️ 令牌只放 alpha 数值：var() 位于 rgba() 的 alpha 位，写成完整 rgba() 会嵌套失效。 */
/* W2 第43批：语义状态色的浅底覆写。
   就绪绿 #a5d6a7 / 警告琥珀 #ffc107 / 危险粉 #ef9a9a 都是为「深底」设计的高明度彩色，
   压到浅底(250,249,247 / 251,242,218)上实测仅 1.46~1.76 ⇒ 必须翻同色相的深版。
   fallback 一律写原字面量 ⇒ 深底逐字节守恒；浅底令牌挂在视图根 .pl，
   由 .status-on / .cap-state.* / .tier-badge.tier-experimental / .perm-revoke-all
   （含其 :hover）继承，避免逐类覆写，也不与 .基类--变体 抢优先级。
   ⚠️ 禁用态（.cap-state.disabled、.perm-revoke-all:disabled）按 WCAG 1.4.3
   对「非激活组件」豁免，保持低 alpha 不变。 */
[data-bg="light"] .pl {
  --w2-fg-ok: #2f6b3a;
  --w2-fg-warn: #7a5a14;
  --w2-fg-danger: #a32c2c;
}
</style>