<template>
  <section class="pup-panel" aria-label="插件更新策略">
    <!-- 头部用共享 hf-panel-head / hf-panel-title / hf-panel-sub -->
    <div class="hf-panel-head">
      <span class="hf-panel-title">🔄 更新策略</span>
      <span class="hf-panel-sub">自动更新 · 策略配置 · 批量安装</span>
    </div>

    <!-- 策略概览 -->
    <div class="pup-block-wrap">
      <span class="hf-block-label">策略概览</span>
      <div class="pup-stat-row">
        <div class="hf-stat">
          <span class="hf-stat-num">{{ policy.autoUpdate ? '自动' : '手动' }}</span>
          <span class="hf-stat-label">更新模式</span>
        </div>
        <div class="hf-stat">
          <span class="hf-stat-num">{{ pendingCount }}</span>
          <span class="hf-stat-label">待更新</span>
        </div>
        <div class="hf-stat">
          <span class="hf-stat-num">{{ allowedLabels }}</span>
          <span class="hf-stat-label">允许类型</span>
        </div>
        <div class="hf-stat">
          <span class="hf-stat-num">{{ policy.backupBeforeUpdate ? '已开' : '未开' }}</span>
          <span class="hf-stat-label">更新前备份</span>
        </div>
      </div>
      <div v-if="policy.lastCheckAt" class="pup-last-check">
        上次检查：{{ formatTime(policy.lastCheckAt) }} · 间隔 {{ policy.checkInterval }}h
      </div>
    </div>

    <!-- 策略配置 -->
    <div class="pup-block-wrap">
      <span class="hf-block-label">策略配置</span>
      <div class="hf-row">
        <label class="pup-toggle">
          <input type="checkbox" :checked="policy.autoUpdate" @change="patchPolicy({ autoUpdate: ($event.target as HTMLInputElement).checked })" />
          自动更新
        </label>
        <label class="pup-toggle">
          <input type="checkbox" :checked="policy.backupBeforeUpdate" @change="patchPolicy({ backupBeforeUpdate: ($event.target as HTMLInputElement).checked })" />
          更新前备份
        </label>
      </div>
      <div class="hf-row">
        <span class="pup-label">允许更新类型</span>
        <button
          v-for="t in TYPE_OPTIONS"
          :key="t.value"
          class="hf-chip"
          :class="{ 'is-on': policy.allowedTypes.includes(t.value) }"
          @click="toggleAllowedType(t.value)"
        >{{ t.label }}</button>
      </div>
      <div class="hf-row">
        <span class="pup-label">检查间隔</span>
        <select :value="policy.checkInterval" class="pup-select" @change="patchPolicy({ checkInterval: Number(($event.target as HTMLSelectElement).value) })">
          <option :value="1">1 小时</option>
          <option :value="6">6 小时</option>
          <option :value="12">12 小时</option>
          <option :value="24">24 小时</option>
          <option :value="72">72 小时</option>
        </select>
      </div>
    </div>

    <!-- 手动操作 -->
    <div class="pup-block-wrap">
      <span class="hf-block-label">手动操作</span>
      <div class="hf-row">
        <!-- 主按钮用 hf-btn--primary -->
        <button class="hf-btn hf-btn--primary" @click="triggerCheck">🔍 检查更新</button>
        <!-- 次级按钮用 hf-btn--secondary -->
        <button
          class="hf-btn hf-btn--secondary"
          :disabled="pendingCount === 0"
          @click="triggerInstallAll"
        >
          批量安装（{{ pendingCount }} 项）
        </button>
      </div>
      <div v-if="updates.length === 0" class="pup-empty">当前无更新记录</div>
      <div v-else class="pup-update-list">
        <div
          v-for="u in updates"
          :key="u.id"
          class="pup-update-item"
          :class="{ installed: u.installed }"
        >
          <span class="pup-update-name">{{ u.pluginId }}</span>
          <span class="pup-update-ver">v{{ u.fromVersion }} → v{{ u.toVersion }}</span>
          <span class="pup-badge" :class="`type-${u.type}`">{{ u.type }}</span>
          <span v-if="u.breaking" class="pup-badge type-breaking">破坏性</span>
          <span class="pup-update-status" :class="{ installed: u.installed }">{{ u.installed ? '已安装' : '待安装' }}</span>
          <!-- 小尺寸按钮用 hf-btn--sm -->
          <button
            v-if="!u.installed"
            class="hf-btn hf-btn--sm"
            :disabled="!policy.allowedTypes.includes(u.type)"
            @click="triggerInstall(u.id)"
            title="不允许的更新类型需先在策略中开启"
          >安装</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePluginMarketplace, type UpdatePolicy } from '../modules/plugin/plugin-marketplace'

const marketplace = usePluginMarketplace()

const policy = marketplace.updatePolicy
const updates = marketplace.updates
const pendingCount = marketplace.pendingUpdateCount

const TYPE_OPTIONS = [
  { value: 'patch' as const, label: '补丁' },
  { value: 'minor' as const, label: '次版本' },
  { value: 'major' as const, label: '主版本' },
]

const allowedLabels = computed(() =>
  policy.value.allowedTypes
    .map(t => TYPE_OPTIONS.find(o => o.value === t)?.label ?? t)
    .join('/') || '无'
)

function patchPolicy(partial: Partial<UpdatePolicy>) {
  marketplace.updatePolicySettings(partial)
}

function toggleAllowedType(type: UpdatePolicy['allowedTypes'][number]) {
  const current = policy.value.allowedTypes
  const has = current.includes(type)
  const next = has ? current.filter(t => t !== type) : [...current, type]
  patchPolicy({ allowedTypes: next.length ? next : ['patch'] })
}

function triggerCheck() {
  const currentMap = marketplace.installedPlugins.value
  if (currentMap.size === 0) {
    patchPolicy({ lastCheckAt: new Date().toISOString() })
  } else {
    marketplace.checkForUpdates(new Map())
  }
}

function triggerInstallAll() {
  marketplace.installAllUpdates()
}

function triggerInstall(updateId: string) {
  marketplace.installUpdate(updateId)
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return iso }
}
</script>

<style scoped>
/* ---- 面板根容器 ---- */
.pup-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

/* ---- 区块包裹（共享 hf-block 只提供 flex column，margin 由面板自选） ---- */
.pup-block-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

/* ---- stat grid（面板特有布局） ---- */
.pup-stat-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.pup-last-check {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.5);
}

/* ---- checkbox toggle ---- */
.pup-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.7);
  cursor: pointer;
}

.pup-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.55);
  margin-right: var(--hf-s-sm);
}

.pup-select {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  color: var(--text-primary);
}

/* ---- 空状态 & 更新列表（面板特有） ---- */
.pup-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
  padding: var(--hf-s-sm) 0;
}
.pup-update-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pup-update-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
}
.pup-update-item.installed { opacity: 0.5; }
.pup-update-name { font-weight: var(--hf-fw-medium); color: var(--text-primary); }
.pup-update-ver { font-family: var(--font-mono, monospace); color: rgba(var(--text-primary-rgb), 0.6); }

/* ---- badge（面板特有语义色） ---- */
.pup-badge {
  font-size: var(--hf-f-micro);
  padding: 1px 6px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--text-primary-rgb), 0.7);
}
.pup-badge.type-patch { background: rgba(127,209,167,0.14); color: #7fd1a7; }
.pup-badge.type-minor { background: rgba(232,184,122,0.14); color: #e8b87a; }
.pup-badge.type-major { background: rgba(232,115,115,0.14); color: #e87373; }
.pup-badge.type-breaking { background: rgba(232,115,115,0.2); color: #e87373; font-weight: var(--hf-fw-semibold); }

.pup-update-status {
  margin-left: auto;
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.5);
}
.pup-update-status.installed { color: #7fd1a7; }

@media (max-width: 600px) {
  .pup-stat-row { grid-template-columns: repeat(2, 1fr); }
  .pup-update-item { flex-wrap: wrap; }
}
</style>
