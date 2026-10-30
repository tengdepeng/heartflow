<template>
  <section class="pep" data-test="plugin-ecosystem-panel" aria-label="插件生态总览">
    <header class="pep-head">
      <div class="pep-head-text">
        <h3 class="pep-title">🧩 插件生态总览</h3>
        <p class="pep-sub">概览 · 沙箱 · 调度 · 市场 · 权限 — 一眼总览生态之健</p>
      </div>
      <span class="pep-health" :class="`pep-health--${healthKey}`" data-test="pep-health">
        {{ overview.healthScore }} · {{ healthLabel }}
      </span>
    </header>

    <!-- 生态概览 -->
    <div class="pep-block" data-test="pep-overview">
      <span class="pep-block-label">生态概览</span>
      <div class="pep-grid pep-grid--6">
        <div class="pep-stat"><b class="pep-stat-num">{{ overview.totalPlugins }}</b><span class="pep-stat-label">插件总数</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ overview.enabledPlugins }}</b><span class="pep-stat-label">已启用</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ overview.loadedPlugins }}</b><span class="pep-stat-label">已加载</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ overview.corePlugins }}</b><span class="pep-stat-label">核心</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ overview.communityPlugins }}</b><span class="pep-stat-label">社区</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ overview.experimentalPlugins }}</b><span class="pep-stat-label">实验</span></div>
      </div>
      <div v-if="tierRows.length" class="pep-tiers" data-test="pep-tiers">
        <span v-for="t in tierRows" :key="t.key" class="pep-chip">{{ t.label }} {{ t.count }}</span>
      </div>
      <div v-if="overview.totalPlugins === 0" class="pep-empty" data-test="pep-overview-empty">
        插件系统已就绪，尚未初始化任何插件。
      </div>
    </div>

    <!-- 分类概览 -->
    <div v-if="categoryRows.length" class="pep-block" data-test="pep-category">
      <span class="pep-block-label">分类概览</span>
      <div class="pep-cat-list">
        <div v-for="c in categoryRows" :key="c.category" class="pep-cat">
          <span class="pep-cat-name">{{ c.label }}</span>
          <div class="pep-cat-bar"><div class="pep-cat-fill" :style="{ width: catPct(c.count) }"></div></div>
          <b class="pep-cat-count">{{ c.count }}<i>·{{ c.enabledCount }}启用</i></b>
        </div>
      </div>
    </div>

    <!-- 沙箱守卫 -->
    <div class="pep-block" data-test="pep-sandbox">
      <span class="pep-block-label">沙箱守卫</span>
      <div class="pep-grid pep-grid--4">
        <div class="pep-stat"><b class="pep-stat-num">{{ sandbox.totalSandboxes }}</b><span class="pep-stat-label">沙箱总数</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ sandbox.activeSandboxes }}</b><span class="pep-stat-label">活跃沙箱</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ sandbox.guardViolations }}</b><span class="pep-stat-label">守卫违规</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ sandbox.downgradeCount }}</b><span class="pep-stat-label">降级记录</span></div>
      </div>
      <div class="pep-sandbox-row">
        <span class="pep-guard" :class="sandbox.guardRunning ? 'is-on' : 'is-off'" data-test="pep-guard">
          {{ sandbox.guardRunning ? '🛡 守卫运行中' : '🛡 守卫已停止' }}
        </span>
        <span class="pep-guard-config">自动降级 {{ sandbox.guardConfig.autoDowngrade ? '开' : '关' }} · 阈值 {{ sandbox.guardConfig.violationThreshold }}</span>
      </div>
      <div v-if="tierDistRows.length" class="pep-tiers" data-test="pep-sandbox-tiers">
        <span v-for="t in tierDistRows" :key="t.key" class="pep-chip">{{ t.label }} {{ t.count }}</span>
      </div>
      <ul v-if="violationRows.length" class="pep-violation-list" data-test="pep-violations">
        <li v-for="(v, i) in violationRows" :key="i" class="pep-violation-item">
          <span class="pep-violation-plugin">{{ v.violation.pluginId }}</span>
          <span class="pep-violation-reason">{{ v.violation.message }}</span>
        </li>
      </ul>
      <p v-if="sandbox.totalSandboxes === 0" class="pep-empty" data-test="pep-sandbox-empty">
        尚无沙箱在运行，插件加载后隔离将自动显影。
      </p>
    </div>

    <!-- 调度器 -->
    <div v-if="scheduler.stats.totalTasks > 0" class="pep-block" data-test="pep-scheduler">
      <span class="pep-block-label">调度器</span>
      <div class="pep-grid pep-grid--5">
        <div class="pep-stat"><b class="pep-stat-num">{{ scheduler.stats.totalTasks }}</b><span class="pep-stat-label">任务总数</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ scheduler.stats.pendingTasks }}</b><span class="pep-stat-label">待处理</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ scheduler.stats.completedTasks }}</b><span class="pep-stat-label">已完成</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ scheduler.stats.failedTasks }}</b><span class="pep-stat-label">失败</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ scheduler.stats.successRate }}%</b><span class="pep-stat-label">成功率</span></div>
      </div>
      <div v-if="scheduler.readyTasks.length" class="pep-tiers" data-test="pep-scheduler-ready">
        <span class="pep-chip">就绪 {{ scheduler.readyTasks.length }}</span>
      </div>
      <div v-if="scheduler.blockedTasks.length" class="pep-tiers" data-test="pep-scheduler-blocked">
        <span class="pep-chip pep-chip--warn">阻塞 {{ scheduler.blockedTasks.length }}</span>
      </div>
    </div>

    <!-- 市场健康 -->
    <div v-if="marketVisible" class="pep-block" data-test="pep-market">
      <span class="pep-block-label">市场健康</span>
      <div class="pep-market-line">
        <b class="pep-market-status" :class="(marketplace?.status === 'healthy') ? 'is-ok' : 'is-warn'" data-test="pep-market-status">
          {{ marketplace?.message }}
        </b>
      </div>
      <div class="pep-grid pep-grid--4">
        <div class="pep-stat"><b class="pep-stat-num">{{ marketplace?.availableUpdates ?? 0 }}</b><span class="pep-stat-label">可用更新</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ marketplace?.pendingUpdateCount ?? 0 }}</b><span class="pep-stat-label">待更新</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ marketplaceStats?.installedCount ?? 0 }}</b><span class="pep-stat-label">已安装</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ marketplaceStats?.totalDownloads ?? 0 }}</b><span class="pep-stat-label">总下载</span></div>
      </div>
    </div>

    <!-- 权限摘要 -->
    <div v-if="permission.totalPermissionGrants > 0" class="pep-block" data-test="pep-permission">
      <span class="pep-block-label">权限摘要</span>
      <div class="pep-grid pep-grid--4">
        <div class="pep-stat"><b class="pep-stat-num">{{ permission.totalPermissionGrants }}</b><span class="pep-stat-label">总授权</span></div>
        <div class="pep-stat"><b class="pep-stat-num pep-num--risk">{{ permission.highRiskCount }}</b><span class="pep-stat-label">高风险</span></div>
        <div class="pep-stat"><b class="pep-stat-num pep-num--mid">{{ permission.mediumRiskCount }}</b><span class="pep-stat-label">中风险</span></div>
        <div class="pep-stat"><b class="pep-stat-num">{{ permission.lowRiskCount }}</b><span class="pep-stat-label">低风险</span></div>
      </div>
      <ul v-if="highRiskPerms.length" class="pep-perm-list" data-test="pep-perm-high">
        <li v-for="p in highRiskPerms" :key="p.permission" class="pep-perm-item">
          <span class="pep-perm-name">{{ p.label }}</span>
          <span class="pep-perm-count">{{ p.count }} 个插件</span>
        </li>
      </ul>
    </div>

    <!-- 建议 -->
    <div v-if="recommendations.length" class="pep-block" data-test="pep-recs">
      <span class="pep-block-label">生态建议</span>
      <ul class="pep-recs-list">
        <li v-for="(r, i) in recommendations" :key="i" class="pep-recs-item" :class="`pep-prio-${r.priority}`" data-test="pep-recs-item">
          <span class="pep-recs-tag" :class="`tag-${r.type}`">{{ recoLabel(r.type) }}</span>
          <span class="pep-recs-title">{{ r.title }}</span>
          <span class="pep-recs-desc">{{ r.description }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePluginEcosystemBridge } from '../modules/plugin/plugin-ecosystem-bridge'

const bridge = usePluginEcosystemBridge()

const overview = computed(() => bridge.pluginOverview.value)
const categoryRows = computed(() => bridge.categoryList.value)
const sandbox = computed(() => bridge.sandboxStatus.value)
const scheduler = computed(() => bridge.schedulerDetails.value)
const marketplace = computed(() => bridge.marketplaceHealth.value)
const marketplaceStats = computed(() => bridge.marketplaceOverview.value ?? null)
const marketVisible = computed(() =>
  !!marketplaceStats.value ||
  (marketplace.value?.availableUpdates ?? 0) > 0 ||
  (marketplace.value?.pendingUpdateCount ?? 0) > 0
)
const permission = computed(() => bridge.permissionSummary.value)
const recommendations = computed(() => bridge.recommendations.value)

const TIER_LABELS: Record<string, string> = { official: '官方', community: '社区', experimental: '实验' }
const tierRows = computed(() =>
  Object.entries(overview.value.tierCounts).map(([key, count]) => ({ key, label: TIER_LABELS[key] ?? key, count }))
)

const SANDBOX_TIER_LABELS: Record<string, string> = { L0: 'L0 低沙', L1: 'L1 中沙', L2: 'L2 高沙' }
const tierDistRows = computed(() =>
  Object.entries(sandbox.value.tierDistribution).map(([key, count]) => ({ key, label: SANDBOX_TIER_LABELS[key] ?? key, count }))
)

const violationRows = computed(() => sandbox.value.recentViolations.slice(-5).reverse())

const highRiskPerms = computed(() => permission.value.permissions.filter(p => p.riskLevel === 'high'))

const healthKey = computed(() => overview.value.healthStatus)
const healthLabel = computed(() =>
  overview.value.healthStatus === 'healthy' ? '健康' : overview.value.healthStatus === 'warning' ? '需关注' : '危机'
)

const REC_TYPE_META: Record<string, string> = {
  security: '安全',
  performance: '性能',
  maintenance: '维护',
  discovery: '发现',
  usage: '使用',
}
function recoType(t: string): string { return REC_TYPE_META[t] ?? t }
function recoLabel(t: string): string { return REC_TYPE_META[t] ?? t }

function catPct(count: number): string {
  const max = Math.max(1, ...categoryRows.value.map(c => c.count))
  return `${Math.max(2, Math.round((count / max) * 100))}%`
}
</script>

<style scoped>
/* W2 对比度收编：本组件是硬编码浅色卡（.pep/.pep-stat/.pep-recs-item 均为半透明浅底），两主题合成背景都亮，
   但深底模式叠深色 app-shell 后卡片合成底反而更暗，实测 rgb(211,214,213)(L=0.675)，浅底为 rgb(247,249,247)。
   故深色文字只需在「深底中灰卡」上 ≥4.5:1，浅底必然更佳，无需 [data-bg="light"] 覆写。
   本批 15 类由原中浅色统一压深；其中 health--warning/--critical、chip--warn、guard.is-on、cat-count
   探针当前未采到（受数据与开关状态控制），但与同源类同底，数学上必然不达标，故一并预防性收编。
   另修 L129 绑定 bug：tag 类名原用 recoType() 生成中文（如 tag-安全），匹配不到 CSS 的英文 .tag-*，
   导致该标签无 color/background、继承暖白压浅卡仅 1.07:1；改用原始英文 r.type 恢复分类色。 */
.pep {
  background: radial-gradient(120% 100% at 0% 0%, rgba(120, 180, 200, 0.10), transparent 55%), rgba(247, 250, 248, 0.85);
  border: 1px solid rgba(96, 150, 160, 0.22);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  box-shadow: 0 8px 28px rgba(60, 110, 120, 0.08);
}
.pep-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-md); }
.pep-head-text { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.pep-title { margin: 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: #2f4550; letter-spacing: .5px; }
.pep-sub { margin: 0; font-size: var(--hf-f-xs); color: #344850; }
.pep-health { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-bold); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-device); background: #dfeef0; color: #286a78; }
.pep-health--warning { background: #f7e8c8; color: #7a5010; }
.pep-health--critical { background: #f3d3cb; color: #8a2e18; }
.pep-block { margin-top: var(--hf-s-md); padding-top: var(--hf-s-md); border-top: 1px dashed rgba(96, 150, 160, 0.25); }
.pep-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); letter-spacing: 2px; color: #1f5260; text-transform: uppercase; }
.pep-grid { display: grid; gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); }
.pep-grid--6 { grid-template-columns: repeat(6, 1fr); }
.pep-grid--5 { grid-template-columns: repeat(5, 1fr); }
.pep-grid--4 { grid-template-columns: repeat(4, 1fr); }
.pep-stat { background: rgba(226, 240, 242, 0.6); border: 1px solid rgba(96, 150, 160, 0.18); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xxs); align-items: center; }
.pep-stat-num { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: #2f4550; }
.pep-num--risk { color: #b04a2f; }
.pep-num--mid { color: #b07a1f; }
.pep-stat-label { font-size: var(--hf-f-xs); color: #344850; }
.pep-tiers { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.pep-chip { background: rgba(120, 180, 200, 0.14); border: 1px solid rgba(96, 150, 160, 0.2); border-radius: var(--hf-r-device); padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: #1f5260; }
.pep-chip--warn { background: rgba(200, 140, 60, 0.16); border-color: rgba(190, 130, 50, 0.3); color: #6b4210; }
.pep-empty { margin: var(--hf-s-md) 0 0; font-size: var(--hf-f-sm); color: #344850; }
.pep-cat-list { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.pep-cat { display: grid; grid-template-columns: 64px 1fr 80px; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.pep-cat-name { color: #344850; }
.pep-cat-bar { height: 8px; background: rgba(96, 150, 160, 0.14); border-radius: var(--hf-r-device); overflow: hidden; }
.pep-cat-fill { height: 100%; border-radius: var(--hf-r-device); background: linear-gradient(90deg, #5bb7c7, #3f8fa0); }
.pep-cat-count { text-align: right; color: #344850; font-weight: var(--hf-fw-semibold); }
.pep-cat-count i { font-style: normal; font-weight: var(--hf-fw-regular); color: #344850; }
.pep-sandbox-row { display: flex; align-items: center; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.pep-guard { font-weight: var(--hf-fw-semibold); }
.pep-guard.is-on { color: #1a5c38; }
.pep-guard.is-off { color: #8a2e18; }
.pep-guard-config { color: #344850; }
.pep-violation-list { margin: var(--hf-s-sm) 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.pep-violation-item { display: flex; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.pep-violation-plugin { color: #b04a2f; font-weight: var(--hf-fw-semibold); min-width: 90px; }
.pep-violation-reason { color: #7a868c; }
.pep-market-line { margin-top: var(--hf-s-sm); }
.pep-market-status { font-size: var(--hf-f-sm); }
.pep-market-status.is-ok { color: #2f8a5a; }
.pep-market-status.is-warn { color: #b07a1f; }
.pep-perm-list { margin: var(--hf-s-sm) 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.pep-perm-item { display: flex; gap: var(--hf-s-sm); align-items: center; background: rgba(224, 222, 220, 0.5); border: 1px solid rgba(140, 120, 110, 0.2); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); }
.pep-perm-name { color: #5c4438; font-weight: var(--hf-fw-semibold); }
.pep-perm-count { color: #5a4a3e; }
.pep-recs-list { margin: var(--hf-s-sm) 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.pep-recs-item { display: flex; align-items: center; gap: var(--hf-s-sm); background: rgba(226, 240, 242, 0.5); border-left: 3px solid #4a9fab; border-radius: var(--hf-r-sm); padding: var(--hf-s-sm) var(--hf-s-md); font-size: var(--hf-f-xs); }
.pep-recs-item.pep-prio-high { border-left-color: #b04a2f; }
.pep-recs-item.pep-prio-medium { border-left-color: #b07a1f; }
.pep-recs-tag { flex-shrink: 0; border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); font-weight: var(--hf-fw-semibold); }
.tag-security { background: #f3d3cb; color: #8a2e18; }
.tag-performance { background: #f7e8c8; color: #7a5010; }
.tag-maintenance { background: #dfeef0; color: #2f6a78; }
.tag-discovery { background: #e4efe0; color: #1e5c32; }
.tag-usage { background: #ece7f3; color: #5f4a8a; }
.pep-recs-title { font-weight: var(--hf-fw-semibold); color: #2f4550; }
.pep-recs-desc { color: #344850; }
</style>