<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance pm">
    <!-- 统一房间壳层 -->
    <RoomLayout
      title="本地插件目录"
      kicker="扩展你的殿堂功能"
      data-enter
    >
      <template #meta>
        <!-- Overview Cards -->
        <section data-enter class="pm-section pm-overview-section">
      <div class="pm-overview-cards">
        <div class="pm-overview-card">
          <span class="pm-overview-number">{{ plugins.length }}</span>
          <span class="pm-overview-label">已安装插件</span>
        </div>
        <div class="pm-overview-card">
          <span class="pm-overview-number">{{ catalogTotal }}</span>
          <span class="pm-overview-label">可安装插件</span>
        </div>
        <div class="pm-overview-card">
          <span class="pm-overview-number">{{ categories.length }}</span>
          <span class="pm-overview-label">插件分类</span>
        </div>
        <div class="pm-overview-card">
          <span class="pm-overview-number">{{ updateCount }}</span>
          <span class="pm-overview-label">可用更新</span>
        </div>
      </div>
    </section>
      </template>

    <!-- 已安装插件 -->
    <section data-enter class="pm-section pm-installed-section">
      <h2 class="pm-section-title">
        已安装插件
        <span class="pm-section-count">{{ plugins.length }}</span>
      </h2>
      <EmptyState v-if="plugins.length === 0" icon="📦" title="暂无已安装的插件" :glow="false" cta-label="" />
      <div v-else class="pm-plugin-grid hf-room-grid--wide">
        <div
          v-for="p in plugins"
          :key="p.manifest.meta.id"
          class="pm-plugin-card"
          :class="{ 'pm-disabled': !p.enabled }"
        >
          <div class="pm-plugin-icon">{{ p.manifest.meta.icon }}</div>
          <div class="pm-plugin-info">
            <div class="pm-plugin-name">
              {{ p.manifest.meta.name }}
              <span class="pm-plugin-version">v{{ p.manifest.meta.version }}</span>
              <span class="pm-tier-badge" :class="`pm-tier-${p.manifest.meta.tier}`">
                {{ tierLabel(p.manifest.meta.tier) }}
              </span>
            </div>
            <div class="pm-plugin-desc">{{ p.manifest.meta.description }}</div>
            <div v-if="p.manifest.meta.author" class="pm-plugin-author">
              by {{ p.manifest.meta.author }}
            </div>
          </div>
          <div class="pm-plugin-actions">
            <button
              class="pm-btn-toggle"
              :class="{ active: p.enabled }"
              @click="togglePlugin(p)"
            >
              {{ p.enabled ? '禁用' : '启用' }}
            </button>
            <button
              v-if="p.manifest.meta.tier !== 'official'"
              class="pm-btn-uninstall"
              @click="uninstall(p.manifest.meta.id)"
              title="卸载"
            >✕</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 沙箱运行状态 -->
    <section data-enter class="pm-section pm-sandbox-section" data-testid="sandbox-runtime">
      <h2 class="pm-section-title">
        沙箱运行状态
        <span class="pm-section-count">{{ sandboxSnapshot.guardRunning ? '守卫运行中' : '守卫未启动' }}</span>
      </h2>

      <!-- 守卫与整体概览 -->
      <div class="pm-sandbox-overview">
        <div class="pm-sandbox-stat" :class="{ warn: !sandboxSnapshot.guardRunning }">
          <span class="pm-sandbox-stat-num">{{ sandboxSnapshot.guardedCount }}</span>
          <span class="pm-sandbox-stat-label">被守卫沙箱</span>
          <span class="pm-sandbox-dot" :class="{ on: sandboxSnapshot.guardRunning }"></span>
        </div>
        <div class="pm-sandbox-stat">
          <span class="pm-sandbox-stat-num">{{ sandboxSnapshot.activeSandboxes }}<em>/{{ sandboxSnapshot.totalSandboxes }}</em></span>
          <span class="pm-sandbox-stat-label">活跃 / 总数</span>
        </div>
        <div class="pm-sandbox-stat">
          <span class="pm-sandbox-stat-num">{{ sandboxSnapshot.violationCount }}</span>
          <span class="pm-sandbox-stat-label">累计违规</span>
        </div>
        <div class="pm-sandbox-stat">
          <span class="pm-sandbox-stat-num">{{ sandboxSnapshot.downgradeCount }}</span>
          <span class="pm-sandbox-stat-label">降级次数</span>
        </div>
      </div>

      <!-- 等级分布 -->
      <div class="pm-sandbox-tiers" role="group" aria-label="沙箱等级分布">
        <div
          v-for="t in ['L2', 'L1', 'L0'] as SandboxTier[]"
          :key="t"
          class="pm-sandbox-tier"
        >
          <span class="pm-sandbox-tier-name">{{ tierLabelMX(t) }}</span>
          <span class="pm-sandbox-tier-bar">
            <span
              class="pm-sandbox-tier-fill"
              :class="`tier-${t}`"
              :style="{ width: sandboxRatio(t) + '%' }"
            ></span>
          </span>
          <span class="pm-sandbox-tier-count">{{ sandboxSnapshot.tierDistribution[t] }}</span>
        </div>
      </div>

      <button
        type="button"
        class="pm-btn-update-all pm-btn-guard"
        :disabled="sandboxSnapshot.guardRunning"
        @click="startGuard"
      >
        {{ sandboxSnapshot.guardRunning ? '守卫已启动' : '启动守卫' }}
      </button>

      <!-- 每插件沙箱明细 -->
      <EmptyState v-if="sandboxSnapshot.rows.length === 0" icon="🛡️" title="尚无可用沙箱环境" :glow="false" cta-label="" />
      <div v-else class="pm-sandbox-grid">
        <div
          v-for="row in sandboxSnapshot.rows"
          :key="row.pluginId"
          class="pm-sandbox-row"
          :class="{ active: row.active }"
          :data-plugin-id="row.pluginId"
        >
          <div class="pm-sandbox-icon">{{ row.icon }}</div>
          <div class="pm-sandbox-info">
            <div class="pm-sandbox-name">
              {{ row.name }}
              <span
                v-if="row.sandboxTier"
                class="pm-sandbox-tier-badge"
                :class="`tier-${row.sandboxTier}`"
                :title="row.tierDescription"
              >{{ row.sandboxTier }}</span>
              <span v-else class="pm-sandbox-tier-badge pending" title="尚未创建">未创建</span>
            </div>
            <div class="pm-sandbox-desc">
              等级建议 {{ row.recommendedTier }} · 权限 {{ row.grantedPermissions }} 项
              · API {{ row.apiCallCount }} 次
            </div>
          </div>
          <div class="pm-sandbox-state" :class="{ on: row.active }">
            {{ row.active ? '活跃' : '休眠' }}
          </div>
        </div>
      </div>
    </section>

    <!-- 更新管理 -->
    <section data-enter class="pm-section pm-updates-section">
      <h2 class="pm-section-title">
        更新管理
        <span class="pm-section-count">{{ updateCount }} 项待更</span>
      </h2>
      <EmptyState v-if="updates.length === 0" icon="✅" title="所有插件均已是最新版本" :glow="false" cta-label="" />
      <div v-else>
        <button class="pm-btn-update-all" @click="updateAll">全部更新</button>
        <div class="pm-update-list">
          <div
            v-for="u in updates"
            :key="u.pluginId"
            class="pm-update-item"
            :data-plugin-id="u.pluginId"
          >
            <div class="pm-plugin-icon pm-update-icon">{{ u.icon }}</div>
            <div class="pm-plugin-info">
              <div class="pm-plugin-name">
                {{ u.name }}
                <span class="pm-update-version">
                  v{{ u.fromVersion }} <span class="pm-update-arrow">→</span> v{{ u.toVersion }}
                </span>
                <span v-if="u.breaking" class="pm-update-breaking" title="破坏性更新">破坏性</span>
              </div>
              <div class="pm-plugin-desc">{{ u.description }}</div>
            </div>
            <div class="pm-plugin-actions">
              <button class="pm-btn-install" @click="updatePlugin(u)">更新</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 可安装插件 -->
    <section class="pm-section pm-community-section">
      <h2 class="pm-section-title">可安装插件</h2>

      <!-- 市场工具栏：搜索 + 分类筛选 -->
      <div class="pm-market-toolbar">
        <input
          v-model="searchQuery"
          type="search"
          class="pm-search"
          placeholder="搜索本地插件…"
          aria-label="搜索本地插件"
        />
        <div class="pm-category-chips" role="group" aria-label="按分类筛选">
          <button
            type="button"
            class="pm-chip"
            :class="{ active: selectedCategory === null }"
            @click="selectedCategory = null"
          >
            全部<span class="pm-chip-count">{{ catalogTotal }}</span>
          </button>
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            class="pm-chip"
            :class="{ active: selectedCategory === cat.id }"
            @click="selectedCategory = cat.id"
          >
            {{ cat.label }}<span class="pm-chip-count">{{ cat.count }}</span>
          </button>
        </div>
      </div>

      <EmptyState v-if="availablePlugins.length === 0" icon="🔍" title="没有匹配的本地插件" hint="试试更换关键词或切换分类" :glow="false" cta-label="" />
      <div v-else class="pm-plugin-grid hf-room-grid--wide">
        <div
          v-for="plugin in availablePlugins"
          :key="plugin.manifest.meta.id"
          class="pm-plugin-card pm-community-card"
          :class="{ 'pm-installed': isInstalled(plugin.manifest.meta.id) }"
          :data-plugin-id="plugin.manifest.meta.id"
        >
          <div class="pm-plugin-icon">{{ plugin.manifest.meta.icon }}</div>
          <div class="pm-plugin-info">
            <div class="pm-plugin-name">
              {{ plugin.manifest.meta.name }}
              <span class="pm-plugin-version">v{{ plugin.manifest.meta.version }}</span>
              <span class="pm-tier-badge pm-tier-community">社区</span>
            </div>
            <div class="pm-plugin-desc">{{ plugin.manifest.meta.description }}</div>
            <div class="pm-plugin-author">by {{ plugin.manifest.meta.author }}</div>
            <div class="pm-market-meta">
              <span class="pm-market-stat" title="下载量">⬇ {{ formatDownload(plugin.downloads) }}</span>
              <span class="pm-market-stat" title="社区评分">★ {{ plugin.rating.toFixed(1) }}</span>
            </div>
            <div class="pm-plugin-perms">
              <span
                v-for="perm in plugin.manifest.permissions"
                :key="perm"
                class="pm-perm-badge"
              >{{ perm }}</span>
            </div>
            <div v-if="depsOf(plugin).length" class="pm-plugin-deps">
              <span
                v-for="d in depsOf(plugin)"
                :key="d.pluginId"
                class="pm-dep-badge"
                :class="{ 'pm-dep-missing': !isInstalled(d.pluginId) && !d.optional }"
                :title="d.description || depName(d.pluginId)"
              >
                ⛓ {{ depName(d.pluginId) }}<template v-if="d.optional">（可选）</template>
              </span>
            </div>
          </div>
          <div class="pm-plugin-actions">
            <button
              v-if="!isInstalled(plugin.manifest.meta.id)"
              class="pm-btn-install"
              @click="install(plugin)"
            >安装</button>
            <span v-else class="pm-installed-label">已安装</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 能力 API 文档 -->
    <section class="pm-section pm-docs-section" data-testid="capability-docs">
      <div
        class="pm-docs-header"
        role="button"
        tabindex="0"
        :aria-expanded="docsCollapsed ? 'false' : 'true'"
        @click="docsCollapsed = !docsCollapsed"
        @keydown.enter="docsCollapsed = !docsCollapsed"
      >
        <h2 class="pm-section-title pm-docs-title">
          能力 API 文档
          <span class="pm-section-count">{{ capabilityDocs.liveCapabilities.length }} 项可用能力</span>
        </h2>
        <span class="pm-docs-toggle" :class="{ open: !docsCollapsed }">▾</span>
      </div>

      <div v-if="!docsCollapsed" class="pm-docs-body">
        <!-- 权限模型 -->
        <div class="pm-doc-block">
          <h3 class="pm-doc-subtitle">权限模型</h3>
          <p class="pm-doc-lead">插件声明的权限经门控后映射到沙箱底层权限，可逐项开启形成 granted 子集。</p>
          <div class="pm-doc-table" role="table" aria-label="权限模型">
            <div class="pm-doc-row pm-doc-head">
              <span class="pm-doc-cell pm-doc-perm">权限</span>
              <span class="pm-doc-cell">含义</span>
              <span class="pm-doc-cell">最低沙箱等级</span>
              <span class="pm-doc-cell pm-doc-wide">派生沙箱权限</span>
            </div>
            <div v-for="p in capabilityDocs.permissionModel" :key="p.permission" class="pm-doc-row">
              <code class="pm-doc-cell pm-doc-perm">{{ p.permission }}</code>
              <span class="pm-doc-cell">{{ p.label }}</span>
              <span class="pm-doc-cell"><em class="pm-doc-tier">{{ sandboxTierLabel(p.requiredTier) }}</em></span>
              <span class="pm-doc-cell pm-doc-wide pm-doc-code-wrap">{{ p.sandboxPermissions.join(' · ') }}</span>
            </div>
          </div>
        </div>

        <!-- 沙箱模型 -->
        <div class="pm-doc-block">
          <h3 class="pm-doc-subtitle">沙箱三级模型</h3>
          <div class="pm-doc-tiers">
            <div
              v-for="s in capabilityDocs.sandboxModel"
              :key="s.tier"
              class="pm-doc-tier-card"
              :class="`tier-bg-${s.tier}`"
            >
              <div class="pm-doc-tier-title">{{ sandboxTierLabel(s.tier) }}沙箱 <em>{{ s.tier }}</em></div>
              <p class="pm-doc-tier-desc">{{ s.description }}</p>
              <div class="pm-doc-tier-meta">{{ s.permissions.length }} 项权限 · {{ limitText(s.limits) }}</div>
            </div>
          </div>
          <div class="pm-doc-mapping">
            <span
              v-for="t in capabilityDocs.tierMapping"
              :key="t.pluginTier"
              class="pm-doc-map-chip"
            >{{ t.label }} → {{ sandboxTierLabel(t.sandboxTier) }}沙箱</span>
          </div>
        </div>

        <!-- 能力 API 引用 -->
        <div class="pm-doc-block">
          <h3 class="pm-doc-subtitle">能力 API 引用</h3>
          <div class="pm-doc-api-list">
            <div v-for="api in capabilityDocs.capabilityApis" :key="api.name" class="pm-doc-api-item">
              <code class="pm-doc-api-name">{{ api.signature }}</code>
              <span class="pm-doc-api-desc">{{ api.description }}</span>
            </div>
          </div>
        </div>

        <!-- 门控流程 -->
        <div class="pm-doc-block">
          <h3 class="pm-doc-subtitle">调用门控流程</h3>
          <ol class="pm-doc-gates">
            <li v-for="g in capabilityDocs.runtimeGates" :key="g.order" class="pm-doc-gate">
              <span class="pm-doc-gate-no">{{ g.order }}</span>
              <div class="pm-doc-gate-text"><strong>{{ g.name }}</strong> —— {{ g.description }}</div>
            </li>
          </ol>
        </div>

        <!-- Manifest 规范 -->
        <div class="pm-doc-block">
          <h3 class="pm-doc-subtitle">Manifest 规范</h3>
          <div class="pm-doc-table" role="table" aria-label="Manifest 字段规范">
            <div class="pm-doc-row pm-doc-head">
              <span class="pm-doc-cell pm-doc-perm">字段</span>
              <span class="pm-doc-cell">类型</span>
              <span class="pm-doc-cell">必填</span>
              <span class="pm-doc-cell pm-doc-wide">说明</span>
            </div>
            <div v-for="f in capabilityDocs.manifestSpec" :key="f.field" class="pm-doc-row">
              <code class="pm-doc-cell pm-doc-perm">{{ f.field }}</code>
              <span class="pm-doc-cell pm-doc-code-wrap">{{ f.type }}</span>
              <span class="pm-doc-cell">{{ f.required ? '✔' : '—' }}</span>
              <span class="pm-doc-cell pm-doc-wide">{{ f.description }}</span>
            </div>
          </div>
        </div>

        <!-- 实时可用能力 -->
        <div class="pm-doc-block">
          <h3 class="pm-doc-subtitle">当前可用能力</h3>
          <p class="pm-doc-lead">仅插件已启用且权限已授予的能力出现在这里，随启停与授权实时更新。</p>
          <EmptyState v-if="capabilityDocs.liveCapabilities.length === 0" icon="" title="当前没有可用能力" :glow="false" cta-label="" />
          <div v-else class="pm-doc-live">
            <div
              v-for="(c, i) in capabilityDocs.liveCapabilities"
              :key="`${c.pluginId}:${c.capability.id}`"
              class="pm-doc-live-item"
            >
              <span class="pm-doc-live-no">{{ i + 1 }}</span>
              <div class="pm-doc-live-main">
                <div class="pm-doc-live-name">{{ c.capability.label }} <code>{{ c.capability.id }}</code></div>
                <div class="pm-doc-live-desc">{{ c.capability.description }}</div>
              </div>
              <div class="pm-doc-live-meta">
                <span class="pm-doc-live-chip">{{ c.pluginName }}</span>
                <span class="pm-doc-live-chip">{{ permissionLabel(c.capability.permission) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { usePlugin } from '../resonance/bridges/plugin'
import type { PluginTier } from '../modules/plugin/types'
import type { SandboxTier } from '../modules/plugin/sandbox/types'
import type { MarketplaceEntry, PluginCategoryId } from '../modules/plugin/plugin-registry'
import type { MarketplaceUpdate } from '../resonance/bridges/plugin'
import type { PluginDependency } from '../modules/plugin/plugin-marketplace'
import type { CapabilityApiDocs } from '../modules/plugin/capability-docs'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const pluginBridge = usePlugin()
const { plugins } = pluginBridge

onMounted(() => {
  pluginBridge.init()
  startGuard()
})

// ---- 能力 API 文档（从真实常量派生的开发指南数据源） ----
const capabilityDocs = ref<CapabilityApiDocs>(pluginBridge.capabilityDocs())

/** 文档区块折叠开关 */
const docsCollapsed = ref(false)

/** 刷新文档（能力启用/授权状态变化后实时更新「可用能力」） */
function refreshDocs() {
  capabilityDocs.value = pluginBridge.capabilityDocs()
}

/** 沙箱等级中文名 */
function sandboxTierLabel(tier: string): string {
  const map: Record<string, string> = { L0: '只读', L1: '受限', L2: '完全' }
  return map[tier] ?? tier
}

/** 资源限制可读化（取内存上限） */
function limitText(limit: { maxMemoryMB: number; maxAPICallsPerMinute: number }): string {
  return `${limit.maxMemoryMB} MB · ${limit.maxAPICallsPerMinute} 次/分`
}

/** 能力所需权限的权限中文名 */
function permissionLabel(perm: string): string {
  const m: Record<string, string> = {
    'read:current': '读当前上下文',
    'read:history': '读历史',
    'write:data': '写数据',
    'export:data': '导出',
    network: '网络',
    filesystem: '文件系统',
    read_sessions: '读会话',
    read_notes: '读笔记',
  }
  return m[perm] ?? perm
}

// ---- 沙箱运行状态 ----

/** 沙箱运行时快照（ref，随守卫轮询刷新；读 bridge 暴露的实时状态） */
const sandboxSnapshot = ref(pluginBridge.sandboxRuntime.snapshot())

/** 守卫与刷新轮询 */
let sandboxTimer: ReturnType<typeof setInterval> | null = null

function refreshSandbox() {
  sandboxSnapshot.value = pluginBridge.sandboxRuntime.snapshot()
}

function startGuard() {
  pluginBridge.sandboxRuntime.startGuard()

  // 同步已启用插件 → 沙箱（核心插件默认启用，立即纳入守卫）
  for (const p of plugins.value) {
    if (p.enabled) {
      pluginBridge.sandboxRuntime.enable(p.id)
    }
  }

  // 定时刷新快照，感知守卫检查/资源计数/挂钩变化
  if (!sandboxTimer) {
    sandboxTimer = setInterval(refreshSandbox, 3000)
  }
  refreshSandbox()
  refreshDocs()
}

onUnmounted(() => {
  if (sandboxTimer) {
    clearInterval(sandboxTimer)
    sandboxTimer = null
  }
})

/** 沙箱等级中文名 */
const SANDBOX_TIER_LABEL: Record<SandboxTier, string> = { L2: '完全沙箱', L1: '受限沙箱', L0: '只读沙箱' }
function tierLabelMX(t: SandboxTier): string {
  return SANDBOX_TIER_LABEL[t] ?? t
}

/** 某等级沙箱占比（0-100） */
function sandboxRatio(t: SandboxTier): number {
  const total = sandboxSnapshot.value.totalSandboxes
  if (total === 0) return 0
  return Math.round((sandboxSnapshot.value.tierDistribution[t] / total) * 100)
}

// ---- 市场源注册表 ----
const marketplace = pluginBridge.marketplace

/** 市场可选插件总数（真实统计） */
const catalogTotal = computed(() => marketplace.count())

/** 市场分类（含计数，真实统计） */
const categories = computed(() => marketplace.getCategories())

/** 搜索关键词 */
const searchQuery = ref('')

/** 当前选中分类（null = 全部） */
const selectedCategory = ref<PluginCategoryId | null>(null)

/** 可安装插件（经关键词搜索 + 分类筛选后的市场条目） */
const availablePlugins = computed<MarketplaceEntry[]>(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  const matchIds = kw ? new Set(marketplace.search(searchQuery.value).map(m => m.meta.id)) : null
  return marketplace.getAll().filter(e => {
    const m = e.manifest
    if (selectedCategory.value && m.meta.category !== selectedCategory.value) return false
    if (matchIds && !matchIds.has(m.meta.id)) return false
    return true
  })
})

/** 下载量格式化（千/万可读化） */
function formatDownload(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function isInstalled(id: string): boolean {
  return plugins.value.some(p => p.manifest.meta.id === id)
}

/** 可用更新（已安装但版本落后于市场目录） */
const updates = computed(() => marketplace.listUpdates())

/** 可用更新数 */
const updateCount = computed(() => updates.value.length)

/** 插件声明的依赖列表 */
function depsOf(entry: MarketplaceEntry): PluginDependency[] {
  return entry.dependencies ?? []
}

/** 尚未安装的必选依赖（可选依赖不阻断安装） */
function missingDeps(entry: MarketplaceEntry): PluginDependency[] {
  return depsOf(entry).filter(d => !isInstalled(d.pluginId) && !d.optional)
}

/** 依赖中文名（市场注册表查名） */
function depName(id: string): string {
  const entry = marketplace.getAll().find(e => e.manifest.meta.id === id)
  return entry?.manifest.meta.name ?? id
}

/** 安装反馈动画 */
function animateInstalled(pluginId: string) {
  const card = document.querySelector(`[data-plugin-id="${pluginId}"]`)
  if (card) {
    card.classList.add('installed-anim')
    setTimeout(() => card.classList.remove('installed-anim'), 600)
  }
}

/** 安装插件：先按依赖解析安装未安装的依赖，存在缺失/冲突/循环时中止 */
function install(entry: MarketplaceEntry) {
  const id = entry.manifest.meta.id
  const resolution = marketplace.resolveDependencies(id)
  const missing = missingDeps(entry)

  if (!resolution.resolved || missing.length > 0) {
    const reasons: string[] = []
    if (missing.length) {
      reasons.push(`缺失依赖：${missing.map(d => `${depName(d.pluginId)} ${d.minVersion}`).join('、')}`)
    }
    if (resolution.conflicts.length) reasons.push('存在依赖版本冲突')
    if (resolution.cycles.length) reasons.push('存在循环依赖')
    alert(`无法安装「${entry.manifest.meta.name}」：\n` + (reasons.join('\n') || '依赖解析失败'))
    return
  }

  // 待安装项 = 解析出的安装顺序中尚未安装者（依赖优先）
  const toInstall = resolution.installOrder.filter(p => !isInstalled(p))
  if (toInstall.length > 1) {
    const plan = toInstall.map(p => {
      const isSelf = p === id
      return ` · ${depName(p)}${isSelf ? '（本次安装）' : ''}`
    }).join('\n')
    if (!confirm(`将按顺序安装依赖并安装「${entry.manifest.meta.name}」：\n${plan}\n\n是否继续？`)) return
  }

  for (const pid of toInstall) {
    const e = marketplace.getAll().find(item => item.manifest.meta.id === pid)
    if (!e) continue
    if (!pluginBridge.installPlugin(e.manifest)) {
      alert(`安装失败：${depName(pid)}`)
      return
    }
    // 接线：为新增插件创建沙箱环境
    pluginBridge.sandboxRuntime.install(e.manifest)
  }
  refreshSandbox()
  animateInstalled(id)
}

/** 启用/禁用插件，并同步沙箱环境 */
function togglePlugin(p: { manifest: { meta: { id: string } }; enabled: boolean }) {
  pluginBridge.toggle(p.manifest.meta.id)
  if (p.enabled) {
    pluginBridge.sandboxRuntime.disable(p.manifest.meta.id)
  } else {
    pluginBridge.sandboxRuntime.enable(p.manifest.meta.id)
  }
  refreshSandbox()
  refreshDocs()
}

/** 安装单个更新 */
function updatePlugin(u: MarketplaceUpdate) {
  const entry = marketplace.getAll().find(e => e.manifest.meta.id === u.pluginId)
  if (!entry) return
  if (pluginBridge.installPlugin(entry.manifest)) {
    pluginBridge.sandboxRuntime.enable(u.pluginId)
    refreshSandbox()
    animateInstalled(u.pluginId)
  }
}

/** 全部更新 */
function updateAll() {
  const n = updates.value.length
  if (n === 0) return
  if (!confirm(`将安装 ${n} 个可用更新，是否继续？`)) return
  let ok = 0
  for (const u of updates.value) {
    const entry = marketplace.getAll().find(e => e.manifest.meta.id === u.pluginId)
    if (entry && pluginBridge.installPlugin(entry.manifest)) {
      pluginBridge.sandboxRuntime.enable(u.pluginId)
      ok++
    }
  }
  refreshSandbox()
  if (ok > 0) {
    alert(`已更新 ${ok} 个插件`)
  }
}

function uninstall(id: string) {
  if (confirm('确定要卸载此插件吗？卸载后数据不受影响。')) {
    pluginBridge.uninstallPlugin(id)
    pluginBridge.sandboxRuntime.uninstall(id)
    refreshSandbox()
  }
}

function tierLabel(t: PluginTier): string {
  const map: Record<PluginTier, string> = {
    official: '官方',
    community: '社区',
    experimental: '实验',
  }
  return map[t] ?? t
}
</script>

<style scoped>
/* ============================================================
   PluginMarket — Warm Amber Visual Theme
   Background: gradient var(--bg-primary)→var(--bg-deep)→var(--bg-surface-alt)→var(--bg-deepest)
   Accent:     var(--accent)
   Max-width:  600px
   ============================================================ */

/* ---- Root Container ---- */
.pm {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  position: relative;
  background: transparent;
  min-height: 100%;
  /* W2 第七批：本页私有色板集中为局部令牌，深底值为原字面量（值守恒），
     浅底档见文末 [data-bg="light"] .pm 覆写块。 */
  --pm-warm: #ede0d4;
  --pm-experimental: #ffc107;
  --pm-danger: #e87373;
  --pm-ok: #7fd1a7;
  --pm-warn: #e8b87a;
  --pm-cool: #aeb9d4;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .pm { max-width: var(--hf-content-width-wide, 860px); }
}

.pm :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* Ambient glow pseudo-elements */
.pm::before {
  content: '';
  position: fixed;
  top: -120px;
  left: 50%;
  transform: translateX(-50%);
  width: 500px;
  height: 300px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.08) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.pm::after {
  content: '';
  position: fixed;
  bottom: -80px;
  right: -120px;
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.05) 0%, transparent 65%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}


/* ---- Overview Section ---- */
.pm-overview-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-3xl);
}

.pm-overview-cards {
  display: flex;
  gap: var(--hf-s-sm);
}

.pm-overview-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  position: relative;
  overflow: hidden;
}

.pm-overview-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 0%, rgba(var(--accent-rgb), 0.08), transparent 70%);
  pointer-events: none;
}

.pm-overview-number {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-text);
  line-height: 1.1;
  position: relative;
}

.pm-overview-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-overview-label-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.68));
  font-weight: var(--hf-fw-regular);
  position: relative;
}

/* ---- Section ---- */
.pm-section {
  margin-bottom: var(--hf-s-3xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.pm-section-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--pm-warm);
  margin-bottom: var(--hf-s-md);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.12);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.pm-section-count {
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-medium);
  color: var(--w2-pm-section-count-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.68));
  background: rgba(var(--accent-rgb), 0.08);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}

/* ---- 市场工具栏：搜索 + 分类筛选 ---- */
.pm-market-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.pm-search {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-md);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  color: var(--pm-warm);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  border-radius: var(--hf-r-sm);
  outline: none;
  transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}

.pm-search::placeholder {
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.44);
}

.pm-search:focus {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.08);
}

.pm-category-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.pm-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: transparent;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.7);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.pm-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--pm-warm);
}

.pm-chip.active {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: var(--accent);
  color: var(--accent-text);
}

.pm-chip-count {
  font-size: var(--hf-f-micro);
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(237,224,212,0.08);
  color: var(--w2-pm-chip-count-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.55));
}

.pm-chip.active .pm-chip-count {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text);
}

/* ---- 市场条目附加元信息（下载量 / 评分） ---- */
.pm-market-meta {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-xs);
}

.pm-market-stat {
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-market-stat-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.6));
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', monospace);
}


/* ---- Plugin Grid ---- */
/* ② 自适应整改：由单列 flex 改为 auto-fit 多列网格，
   窗口够宽自动多列、窄屏自动降为单列，减少纵向滚屏。 */
.pm-plugin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr));
  gap: var(--hf-s-sm);
}

.pm-plugin-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-md);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  position: relative;
}

.pm-plugin-card:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  background: var(--hf-overlay-white-3);
}

.pm-plugin-card.pm-disabled {
  opacity: 0.45;
}

.pm-plugin-card.pm-community-card {
  border-color: rgba(var(--accent-rgb), 0.10);
}

.pm-plugin-card.pm-community-card:hover {
  border-color: rgba(var(--accent-rgb), 0.22);
}

.pm-plugin-card.pm-installed {
  opacity: 0.55;
  border-color: rgba(var(--accent-rgb), 0.15);
}

/* ---- Plugin Icon ---- */
.pm-plugin-icon {
  font-size: var(--hf-icon-lg);
  flex-shrink: 0;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
}

/* ---- Plugin Info ---- */
.pm-plugin-info {
  flex: 1;
  min-width: 0;
}

.pm-plugin-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--pm-warm);
  margin-bottom: var(--hf-s-xxs);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.pm-plugin-version {
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-plugin-version-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.6));
  font-weight: var(--hf-fw-regular);
}

.pm-tier-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  font-weight: var(--hf-fw-medium);
}

.pm-tier-badge.pm-tier-community {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}

.pm-tier-badge.pm-tier-experimental {
  background: rgba(255,193,7,0.12);
  color: var(--pm-experimental);
}

.pm-plugin-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.7);
  margin-bottom: var(--hf-s-xs);
  line-height: 1.4;
}

.pm-plugin-author {
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-plugin-author-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.6));
  margin-bottom: var(--hf-s-xs);
}

.pm-plugin-perms {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.pm-perm-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--w2-pm-perm-badge-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.68));
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', monospace);
}

/* ---- 依赖徽标 ---- */
.pm-plugin-deps {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-xs);
  border-top: 1px dashed rgba(var(--accent-rgb), 0.12);
}

.pm-dep-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  color: var(--w2-pm-dep-badge-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.62));
}

.pm-dep-badge.pm-dep-missing {
  background: rgba(232,115,115,0.08);
  border-color: rgba(232,115,115,0.28);
  color: var(--pm-danger);
}

/* ---- 更新管理 ---- */
.pm-updates-section {
  position: relative;
}


.pm-btn-update-all {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  cursor: pointer;
  font-family: inherit;
  margin-bottom: var(--hf-s-md);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.pm-btn-update-all:hover {
  background: rgba(var(--accent-rgb), 0.2);
}

.pm-update-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pm-update-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.pm-update-item:hover {
  border-color: rgba(var(--accent-rgb), 0.22);
  background: var(--hf-overlay-white-3);
}

.pm-update-icon {
  width: 38px;
  height: 38px;
  font-size: var(--hf-icon-md);
}

.pm-update-version {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  font-weight: var(--hf-fw-regular);
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', monospace);
}

.pm-update-arrow {
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.5);
  padding: 0 var(--hf-s-xxs);
}

.pm-update-breaking {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(232,115,115,0.14);
  color: var(--pm-danger);
  font-weight: var(--hf-fw-medium);
}

/* ---- Actions ---- */
.pm-plugin-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
  align-items: center;
}

.pm-btn-toggle {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.7);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.pm-btn-toggle:hover {
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--pm-warm);
}

.pm-btn-toggle.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: var(--accent);
  color: var(--accent-text);
}

.pm-btn-install {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  white-space: nowrap;
}

.pm-btn-install:hover {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.35);
}

.pm-btn-uninstall {
  width: 28px;
  height: 28px;
  border-radius: var(--hf-r-xs);
  border: 1px solid transparent;
  background: transparent;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.6);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.pm-btn-uninstall:hover {
  color: var(--pm-danger);
  border-color: rgba(232,115,115,0.25);
  background: rgba(232,115,115,0.06);
}

.pm-installed-label {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  opacity: 0.6;
  white-space: nowrap;
}


/* ---- Install Animation (kept for script compat) ---- */
.installed-anim {
  animation: pm-install-pop var(--hf-motion-3xl) var(--hf-ease-base);
}

@keyframes pm-install-pop {
  0%   { transform: scale(1); }
  30%  { transform: scale(1.03); }
  60%  { transform: scale(0.97); }
  100% { transform: scale(1); }
}

/* ---- Sandbox Runtime（沙箱运行状态） ---- */
.pm-sandbox-section {
  position: relative;
}

.pm-sandbox-overview {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.pm-sandbox-stat {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  text-align: center;
}

.pm-sandbox-stat.warn {
  border-color: rgba(232,115,115,0.3);
}

.pm-sandbox-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--pm-warm);
  line-height: 1.1;
}

.pm-sandbox-stat-num em {
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-sandbox-stat-num-em-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.65));
}

.pm-sandbox-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--w2-pm-sandbox-stat-label-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.6));
}

.pm-sandbox-dot {
  position: absolute;
  top: var(--hf-s-sm);
  right: 10px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(237,224,212,0.25);
}

.pm-sandbox-dot.on {
  background: #7fd1a7;
  box-shadow: 0 0 0 3px rgba(127,209,167,0.18);
}

/* ---- 等级分布 ---- */
.pm-sandbox-tiers {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
}

.pm-sandbox-tier {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.pm-sandbox-tier-name {
  width: 64px;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.7);
}

.pm-sandbox-tier-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}

.pm-sandbox-tier-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-xs);
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
  background: rgba(237,224,212,0.3);
}

.pm-sandbox-tier-fill.tier-L2 { background: #7fd1a7; }
.pm-sandbox-tier-fill.tier-L1 { background: #e8b87a; }
.pm-sandbox-tier-fill.tier-L0 { background: #8a9ab8; }

.pm-sandbox-tier-count {
  width: 24px;
  flex-shrink: 0;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: var(--pm-warm);
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', monospace);
}

.pm-btn-guard {
  margin-top: var(--hf-s-xxs);
  width: 100%;
}

/* W2 第七批：disabled 的 opacity 0.55 把按钮文字稀释过半（深态实测 2.92 / 浅态 3.47）。
   0.55→0.85 后深态 5.29 / 浅态 8.2（探针模型实算）；停用语义由 cursor + 边框保留。 */
.pm-btn-guard:disabled {
  opacity: 0.85;
  cursor: not-allowed;
}

/* ---- 每插件沙箱 ---- */
.pm-sandbox-grid {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.pm-sandbox-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  opacity: 0.7;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.pm-sandbox-row.active {
  opacity: 1;
  border-color: rgba(var(--accent-rgb), 0.22);
}

.pm-sandbox-icon {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-icon-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
}

.pm-sandbox-info {
  flex: 1;
  min-width: 0;
}

.pm-sandbox-name {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--pm-warm);
  font-weight: var(--hf-fw-medium);
}

.pm-sandbox-tier-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.5px;
}

.pm-sandbox-tier-badge.tier-L2 { background: rgba(127,209,167,0.16); color: var(--pm-ok); }
.pm-sandbox-tier-badge.tier-L1 { background: rgba(232,184,122,0.16); color: var(--pm-warn); }
.pm-sandbox-tier-badge.tier-L0 { background: rgba(138,154,184,0.16); color: var(--pm-cool); }
.pm-sandbox-tier-badge.pending { background: rgba(237,224,212,0.08); color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.55); }

.pm-sandbox-desc {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-sandbox-desc-fg, rgba(var(--hf-ink-warm-237-224-212-rgb),0.62));
}

.pm-sandbox-state {
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  background: rgba(237,224,212,0.06);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.5);
}

.pm-sandbox-state.on {
  background: rgba(127,209,167,0.14);
  color: var(--pm-ok);
}


/* ---- 响应式 ---- */
@media (max-width: 860px) {
  .pm {
    padding: var(--hf-s-3xl) var(--hf-s-xl) 80px;
  }

  .pm-header {
    margin-bottom: var(--hf-s-2xl);
  }

  .pm-header-ornament {
    gap: var(--hf-s-sm);
    margin-bottom: var(--hf-s-sm);
  }

  .pm-orn-line {
    width: 36px;
  }

  .pm-orn-diamond {
    font-size: var(--hf-f-xs);
  }

  .pm-header-kicker {
    font-size: var(--hf-f-micro);
    letter-spacing: 2px;
  }

  .pm-title {
    font-size: var(--hf-f-xl);
  }

  .pm-overview-cards {
    gap: var(--hf-s-sm);
  }

  .pm-overview-card {
    padding: var(--hf-s-md) var(--hf-s-md);
  }

  .pm-overview-number {
    font-size: var(--hf-f-xl);
  }

  .pm-section-title {
    font-size: var(--hf-f-base);
  }

  .pm-search {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-sm) var(--hf-s-md);
  }

  .pm-chip {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xxs) var(--hf-s-sm);
  }

  .pm-market-stat {
    font-size: var(--hf-f-micro);
  }

  .pm-plugin-card {
    padding: var(--hf-s-md) var(--hf-s-md);
    gap: var(--hf-s-sm);
  }

  .pm-plugin-icon {
    width: 36px;
    height: 36px;
    font-size: var(--hf-icon-md);
  }

  .pm-plugin-name {
    font-size: var(--hf-f-sm);
  }

  .pm-plugin-version {
    font-size: var(--hf-f-micro);
  }

  .pm-plugin-desc {
    font-size: var(--hf-f-xs);
    -webkit-line-clamp: 2;
    overflow: hidden;
  }

  .pm-plugin-author {
    font-size: var(--hf-f-micro);
  }

  .pm-plugin-perms {
    flex-wrap: wrap;
    gap: var(--hf-s-xxs);
  }

  .pm-perm-badge {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xxs) var(--hf-s-xs);
  }

  .pm-plugin-actions {
    flex-shrink: 0;
  }

  .pm-btn-toggle,
  .pm-btn-install,
  .pm-btn-uninstall {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xs) var(--hf-s-sm);
  }

  .pm-installed-label {
    font-size: var(--hf-f-micro);
  }
}

@media (max-width: 639px) {
  .pm {
    padding: var(--hf-s-2xl) var(--hf-s-md) 80px;
  }

  .pm-header {
    margin-bottom: var(--hf-s-2xl);
  }

  .pm-header-ornament {
    gap: var(--hf-s-sm);
  }

  .pm-orn-line {
    width: 28px;
  }

  .pm-orn-diamond {
    font-size: var(--hf-f-micro);
  }

  .pm-title {
    font-size: var(--hf-f-xl);
  }

  .pm-overview-cards {
    gap: var(--hf-s-xs);
  }

  .pm-overview-card {
    padding: var(--hf-s-sm) var(--hf-s-sm);
    min-height: 56px;
  }

  .pm-overview-number {
    font-size: var(--hf-f-lg);
  }

  .pm-overview-label {
    font-size: var(--hf-f-micro);
  }

  .pm-search {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-sm) var(--hf-s-sm);
  }

  .pm-chip {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xxs) var(--hf-s-sm);
    gap: var(--hf-s-xs);
  }

  .pm-plugin-card {
    flex-wrap: wrap;
    padding: var(--hf-s-sm) var(--hf-s-md);
    gap: var(--hf-s-sm);
  }

  .pm-plugin-icon {
    width: 32px;
    height: 32px;
    font-size: var(--hf-icon-sm);
  }

  .pm-plugin-info {
    min-width: calc(100% - 42px);
  }

  .pm-plugin-name {
    font-size: var(--hf-f-xs);
    gap: var(--hf-s-xs);
  }

  .pm-plugin-version {
    font-size: var(--hf-f-micro);
  }

  .pm-plugin-desc {
    -webkit-line-clamp: 1;
  }

  .pm-plugin-actions {
    width: 100%;
    margin-top: var(--hf-s-xs);
  }

  .pm-btn-toggle,
  .pm-btn-install,
  .pm-btn-uninstall {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xs) var(--hf-s-sm);
  }

  .pm-tier-badge {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xxs) var(--hf-s-xs);
  }

}

/* ============================================================
   能力 API 文档区块
   ============================================================ */
.pm-docs-section {
  margin-top: var(--hf-s-xl);
}

.pm-docs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  cursor: pointer;
  user-select: none;
}

.pm-docs-toggle {
  color: var(--w2-pm-docs-toggle-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.48));
  font-size: var(--hf-f-lg);
  transition: transform var(--hf-motion-lg) var(--hf-ease-base);
  display: inline-block;
}

.pm-docs-toggle.open {
  transform: rotate(180deg);
}

.pm-docs-body {
  margin-top: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.pm-doc-block {
  border: 1px solid rgba(237, 224, 212, 0.1);
  background: rgba(237, 224, 212, 0.03);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
}

.pm-doc-subtitle {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.92);
  letter-spacing: 0.03em;
}

.pm-doc-lead {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--w2-pm-doc-lead-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6));
}

/* 文档表格 */
.pm-doc-table {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.pm-doc-row {
  display: grid;
  grid-template-columns: 120px 96px 100px minmax(0, 1fr);
  gap: var(--hf-s-sm);
  align-items: center;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.72);
}

.pm-doc-row.pm-doc-head {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(200, 180, 150, 0.82);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: rgba(237, 224, 212, 0.04);
}
/* W2 第七批补：表头行原字面量 rgba(200,180,150,0.55) 不随主题翻转，浅态实测 1.80
   （探针 v4：8 个 pm-doc-cell 继承该色报 1.80）——下方浅底覆写块此前未覆盖它（非变量）。
   覆写为 --pm-warm 浅底深色版 rgb(64,50,38)（实测 ~9.8）；深底态取值不变（值守恒）。 */
[data-bg="light"] .pm-doc-row.pm-doc-head { color: var(--pm-warm); }

.pm-doc-cell {
  min-width: 0;
}

.pm-doc-perm {
  font-size: var(--hf-f-xs);
}

.pm-doc-wide {
  white-space: normal;
  word-break: break-word;
}

.pm-doc-code-wrap {
  font-size: var(--hf-f-xs);
  word-break: break-all;
}

.pm-doc-tier {
  font-style: normal;
  color: var(--accent-text, #d4a574);
  font-weight: var(--hf-fw-semibold);
}

/* 沙箱三级卡片 */
.pm-doc-tiers {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.pm-doc-tier-card {
  border: 1px solid rgba(237, 224, 212, 0.1);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
}

.pm-doc-tier-card.tier-bg-L2 {
  border-color: rgba(127, 209, 167, 0.34);
  background: rgba(127, 209, 167, 0.06);
}

.pm-doc-tier-card.tier-bg-L1 {
  border-color: rgba(232, 184, 122, 0.34);
  background: rgba(232, 184, 122, 0.06);
}

.pm-doc-tier-card.tier-bg-L0 {
  border-color: rgba(138, 154, 184, 0.34);
  background: rgba(138, 154, 184, 0.06);
}

.pm-doc-tier-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.92);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.pm-doc-tier-title em {
  font-style: normal;
  font-size: var(--hf-f-micro);
  color: var(--w2-pm-doc-tier-title-em-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.65));
  border: 1px solid rgba(237, 224, 212, 0.16);
  border-radius: var(--hf-r-pill);
  padding: 0 var(--hf-s-xs);
}

.pm-doc-tier-desc {
  margin: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--w2-pm-doc-tier-desc-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.62));
}

.pm-doc-tier-meta {
  font-size: var(--hf-f-xs);
  color: var(--w2-pm-doc-tier-meta-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6));
}

.pm-doc-mapping {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.pm-doc-map-chip {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.78);
  background: rgba(237, 224, 212, 0.07);
  border: 1px solid rgba(237, 224, 212, 0.12);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}

/* API 引用 */
.pm-doc-api-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pm-doc-api-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(237, 224, 212, 0.03);
  border-left: 2px solid rgba(216, 185, 138, 0.4);
}

.pm-doc-api-name {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, #d4a574);
  white-space: pre-wrap;
  word-break: break-all;
}

.pm-doc-api-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--w2-pm-doc-api-desc-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6));
}

/* 门控流程 */
.pm-doc-gates {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pm-doc-gate {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
}

.pm-doc-gate-no {
  flex: 0 0 20px;
  height: 20px;
  border-radius: var(--hf-r-pill);
  background: rgba(216, 185, 138, 0.16);
  color: var(--accent-text, #d4a574);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pm-doc-gate-text {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.72);
}

.pm-doc-gate-text strong {
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.92);
}

/* 实时可用能力 */
.pm-doc-live {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pm-doc-live-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(237, 224, 212, 0.03);
  border: 1px solid rgba(237, 224, 212, 0.08);
}

.pm-doc-live-no {
  flex: 0 0 22px;
  height: 22px;
  border-radius: var(--hf-r-xs);
  background: rgba(237, 224, 212, 0.08);
  color: var(--w2-pm-doc-live-no-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.55));
  font-size: var(--hf-f-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pm-doc-live-main {
  flex: 1 1 auto;
  min-width: 0;
}

.pm-doc-live-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.92);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.pm-doc-live-name code {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.5);
  background: rgba(237, 224, 212, 0.06);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
}

.pm-doc-live-desc {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--w2-pm-doc-live-desc-fg, rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6));
}

.pm-doc-live-meta {
  flex: 0 0 auto;
  display: flex;
  gap: var(--hf-s-xs);
}

.pm-doc-live-chip {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.72);
  border: 1px solid rgba(237, 224, 212, 0.12);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}


@media (max-width: 760px) {
  .pm-doc-tiers {
    grid-template-columns: 1fr;
  }

  .pm-doc-row {
    grid-template-columns: 96px 84px 76px minmax(0, 1fr);
    gap: var(--hf-s-xs);
  }

  .pm-doc-live-item {
    flex-wrap: wrap;
  }
}

@media (max-width: 520px) {
  .pm-doc-row {
    grid-template-columns: 84px 1fr;
  }

  .pm-doc-row .pm-doc-cell:nth-child(3),
  .pm-doc-row .pm-doc-cell:nth-child(4) {
    grid-column: 2;
  }

  .pm-doc-live-meta {
    flex-wrap: wrap;
  }
}
/* ---- 浅底适配（W2 第七批）----
   私有色板深底为浅色系设计，浅底卡（--bg-surface 翻转）上不可读：
   pm-tier-badge 实测 1.23、pm-sandbox-stat-num 1.23、pm-dep-badge 2.59、
   tier-L2 徽标 1.58（探针 v4 浅底）。
   覆写为保色相深色版（badge 底为对应色 12~20% 叠加浅卡，均按实测底计算 ≥4.5）。
   值守恒：仅新增浅底覆写，深底态取值完全不变。
   注：pm-doc-cell（表头行继承色）1.80 不属本块——其色为字面量非变量，
       由 .pm-doc-row.pm-doc-head 规则后的专项覆写修复。 */
[data-bg="light"] .pm {
  --pm-warm: rgb(64, 50, 38);
  --pm-experimental: #7d5f00;
  --pm-danger: #a03030;
  --pm-ok: #1f6b4a;
  --pm-warn: #7d5a1c;
  --pm-cool: #3f5170;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .pm-overview-label { --w2-pm-overview-label-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-section-count { --w2-pm-section-count-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-plugin-version { --w2-pm-plugin-version-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-plugin-author { --w2-pm-plugin-author-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-sandbox-stat-label { --w2-pm-sandbox-stat-label-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-sandbox-desc { --w2-pm-sandbox-desc-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-chip-count { --w2-pm-chip-count-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-market-stat { --w2-pm-market-stat-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-perm-badge { --w2-pm-perm-badge-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-dep-badge { --w2-pm-dep-badge-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-docs-toggle { --w2-pm-docs-toggle-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-doc-lead { --w2-pm-doc-lead-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-doc-tier-desc { --w2-pm-doc-tier-desc-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-doc-tier-meta { --w2-pm-doc-tier-meta-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-doc-tier-title em { --w2-pm-doc-tier-title-em-fg: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.5); } /* W2 第39批锁原值 */
[data-bg="light"] .pm-sandbox-stat-num em { --w2-pm-sandbox-stat-num-em-fg: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.5); } /* W2 第39批锁原值 */
[data-bg="light"] .pm-doc-api-desc { --w2-pm-doc-api-desc-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-doc-live-no { --w2-pm-doc-live-no-fg: rgba(64, 50, 38, 0.9); }
[data-bg="light"] .pm-doc-live-desc { --w2-pm-doc-live-desc-fg: rgba(64, 50, 38, 0.9); }
</style>