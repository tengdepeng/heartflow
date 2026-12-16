<template>
  <section class="pdp-panel" aria-label="隐私仪表盘">
    <!-- 空态（理论兜底：无暴露面也无权限条目） -->
    <template v-if="!hasData">
      <div class="hf-panel-head pdp-head">
        <span class="hf-panel-title pdp-title">🔐 隐私仪表盘</span>
        <span class="hf-panel-status pdp-badge pdp-badge-neutral">数据未显影</span>
      </div>
      <p class="pdp-empty">
        还没有可审计的隐私数据。随着情绪、日记、健康等记录沉淀，数据暴露面、权限审计与隐私评分便会在此显影。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head pdp-head">
        <span class="hf-panel-title pdp-title">🔐 隐私仪表盘</span>
        <span class="hf-panel-status pdp-badge" :class="badge.cls">{{ badge.text }}</span>
      </div>

      <!-- 隐私评分 -->
      <div class="pdp-block">
        <h3 class="pdp-block-title">隐私评分</h3>
        <template v-if="latestScore">
          <div class="pdp-score-row">
            <div class="pdp-score-big">
              <span class="pdp-score-num">{{ latestScore.total }}</span>
              <span class="pdp-score-grade">{{ latestScore.grade }}</span>
            </div>
            <div class="pdp-score-meta">
              <span>评级 · {{ gradeLabel(latestScore.grade) }}</span>
              <span>趋势 · {{ trendLabel(latestScore.trend) }}</span>
            </div>
          </div>
          <div class="pdp-dims">
            <div v-for="d in latestScore.dimensions" :key="d.name" class="pdp-dim">
              <div class="pdp-dim-head">
                <span>{{ d.name }}</span>
                <span>{{ d.score }}</span>
              </div>
              <div class="pdp-dim-bar">
                <div class="pdp-dim-fill" :style="{ width: pct(d.score) }"></div>
              </div>
            </div>
          </div>
        </template>
        <p v-else class="pdp-hint">尚未生成隐私评分。数据暴露面与权限已就绪，评分将在评估后显影。</p>
      </div>

      <!-- 数据暴露面 -->
      <div class="pdp-block">
        <h3 class="pdp-block-title">数据暴露面</h3>
        <div class="pdp-stats">
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ exposureSummary.totalCategories }}</span>
            <span class="pdp-stat-label">数据类别</span>
          </div>
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ exposureSummary.safeCategories }}</span>
            <span class="pdp-stat-label">安全</span>
          </div>
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ exposureSummary.atRiskCategories }}</span>
            <span class="pdp-stat-label">需关注</span>
          </div>
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ exposureSummary.breachedCategories }}</span>
            <span class="pdp-stat-label">已泄露</span>
          </div>
        </div>
        <div class="pdp-exposures">
          <div v-for="e in exposures" :key="e.category" class="pdp-exposure">
            <span class="pdp-exposure-icon">{{ categoryIcon(e.category) }}</span>
            <span class="pdp-exposure-label">{{ e.label }}</span>
            <span class="pdp-exposure-sens">{{ sensitivityLabel(e.sensitivity) }}</span>
            <span class="pdp-exposure-status" :class="`pdp-status--${e.exposureStatus}`">
              {{ exposureStatusLabel(e.exposureStatus) }}
            </span>
            <div class="pdp-exposure-risk">
              <div class="pdp-risk-fill" :style="{ width: pct(e.riskScore) }"></div>
            </div>
            <span class="pdp-exposure-score">{{ e.riskScore }}</span>
          </div>
        </div>
      </div>

      <!-- 权限审计 -->
      <div class="pdp-block">
        <h3 class="pdp-block-title">权限审计</h3>
        <div class="pdp-stats">
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ auditSummary.totalPermissions }}</span>
            <span class="pdp-stat-label">权限总数</span>
          </div>
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ auditSummary.grantedPermissions }}</span>
            <span class="pdp-stat-label">已授权</span>
          </div>
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ auditSummary.highRiskPermissions }}</span>
            <span class="pdp-stat-label">高风险</span>
          </div>
          <div class="pdp-stat">
            <span class="pdp-stat-num">{{ auditSummary.unusedPermissions }}</span>
            <span class="pdp-stat-label">未使用</span>
          </div>
        </div>
        <ul v-if="auditSummary.recommendations.length" class="pdp-recs">
          <li v-for="r in auditSummary.recommendations" :key="r" class="pdp-rec">{{ r }}</li>
        </ul>
        <p v-else class="pdp-hint">暂无审计建议，权限状态良好。</p>
      </div>

      <!-- 泄露预警 -->
      <div class="pdp-block">
        <h3 class="pdp-block-title">泄露预警</h3>
        <div v-if="activeWarnings.length" class="pdp-warnings">
          <div v-for="w in activeWarnings" :key="w.id" class="pdp-warning" :class="`pdp-warning--${w.level}`">
            <div class="pdp-warning-head">
              <span class="pdp-warning-level">{{ threatLabel(w.level) }}</span>
              <span class="pdp-warning-title">{{ w.title }}</span>
            </div>
            <p class="pdp-warning-desc">{{ w.description }}</p>
          </div>
        </div>
        <p v-else class="pdp-hint">暂无活跃预警，数据保持安全。</p>
      </div>

      <!-- 一键锁定 -->
      <div class="pdp-block">
        <h3 class="pdp-block-title">一键锁定</h3>
        <div class="pdp-lock">
          <span class="pdp-lock-status" :class="{ 'pdp-lock-status--on': lockState.locked }">
            {{ lockState.locked ? '已锁定' : '未锁定' }}
          </span>
          <button v-if="!lockState.locked" class="hf-btn" @click="doLock">立即锁定</button>
          <button v-else class="hf-btn hf-btn--ghost" @click="doUnlock">解锁</button>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul class="pdp-insights">
        <li v-for="ins in insights" :key="ins.title" class="pdp-insight">
          <span class="pdp-insight-mark">✦</span>
          <span class="pdp-insight-text">
            <b>{{ ins.title }}</b>
            <span>{{ ins.description }}</span>
          </span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  usePrivacyDashboard,
  DATA_CATEGORY_META,
  SENSITIVITY_META,
  EXPOSURE_STATUS_META,
} from '../modules/safety/privacy-dashboard'

const pd = usePrivacyDashboard()

const exposures = pd.exposures
const permissions = pd.permissions
const lockState = pd.lockState

const hasData = computed(() => exposures.value.length > 0 || permissions.value.length > 0)

const latestScore = computed(() => pd.getLatestScore())
const latestAudit = computed(() => pd.getLatestAudit())
const activeWarnings = computed(() => pd.getActiveWarnings())
const exposureSummary = computed(() => pd.getExposureSummary())

const overallStatus = computed<'safe' | 'warning' | 'danger'>(() => {
  const aw = activeWarnings.value
  const es = exposureSummary.value
  const ls = latestScore.value
  if (aw.some(w => w.level === 'critical')) return 'danger'
  if (aw.some(w => w.level === 'high') || es.breachedCategories > 0 || (ls && ls.total < 60)) {
    return 'warning'
  }
  return 'safe'
})

const badge = computed(() => {
  if (overallStatus.value === 'danger') return { text: '危险', cls: 'pdp-badge-danger' }
  if (overallStatus.value === 'warning') return { text: '需关注', cls: 'pdp-badge-warn' }
  return { text: '安全', cls: 'pdp-badge-positive' }
})

const auditSummary = computed(() => {
  const perms = permissions.value
  const total = perms.length
  const granted = perms.filter(p => p.granted).length
  const highRisk = perms.filter(p => p.granted && (p.riskLevel === 'high' || p.riskLevel === 'critical')).length
  const unused = perms.filter(p => p.granted && !p.lastUsedAt).length
  const recommendations = latestAudit.value?.recommendations ?? []
  return { totalPermissions: total, grantedPermissions: granted, highRiskPermissions: highRisk, unusedPermissions: unused, recommendations }
})

const insights = computed(() => {
  const out: { title: string; description: string }[] = []
  if (latestScore.value) {
    out.push({
      title: '隐私评分',
      description: `当前 ${latestScore.value.total} 分（${gradeLabel(latestScore.value.grade)}），趋势${trendLabel(latestScore.value.trend)}。`,
    })
  }
  const es = exposureSummary.value
  out.push({
    title: '暴露面概览',
    description: `${es.totalCategories} 类数据中 ${es.safeCategories} 类安全、${es.atRiskCategories} 类需关注。`,
  })
  if (activeWarnings.value.length) {
    out.push({
      title: '活跃预警',
      description: `${activeWarnings.value.length} 条预警待处理，建议按建议措施逐一处置。`,
    })
  } else {
    out.push({
      title: '预警状态',
      description: '暂无活跃预警，数据保持安全。',
    })
  }
  return out.slice(0, 3)
})

function doLock() {
  pd.lock('all', 0, '用户手动锁定')
}

function doUnlock() {
  pd.unlock()
}

function pct(v: number): string {
  return `${Math.max(0, Math.min(100, Math.round(v)))}%`
}

function gradeLabel(g: string): string {
  const map: Record<string, string> = { A: '优秀', B: '良好', C: '中等', D: '待改进', F: '需警惕' }
  return map[g] || g
}

function trendLabel(t: string): string {
  const map: Record<string, string> = { improving: '上升', stable: '平稳', declining: '下降' }
  return map[t] || t
}

function sensitivityLabel(s: string): string {
  return SENSITIVITY_META[s as keyof typeof SENSITIVITY_META]?.label || s
}

function exposureStatusLabel(s: string): string {
  return EXPOSURE_STATUS_META[s as keyof typeof EXPOSURE_STATUS_META]?.label || s
}

function categoryIcon(c: string): string {
  return DATA_CATEGORY_META[c as keyof typeof DATA_CATEGORY_META]?.icon || '📦'
}

function threatLabel(l: string): string {
  const map: Record<string, string> = { critical: '严重', high: '高', medium: '中', low: '低' }
  return map[l] || l
}
</script>

<style scoped>
.pdp-panel {
  background: var(--bg-card, rgba(22, 19, 16, 0.72));
  border: 1px solid var(--border-light, rgba(212, 165, 116, 0.08));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}

.pdp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.pdp-title {
  font-family: var(--font-serif, Georgia, 'Songti SC', serif);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.pdp-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  white-space: nowrap;
}

.pdp-badge-positive {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
}

.pdp-badge-warn {
  color: var(--warning);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.35);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
}

.pdp-badge-danger {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}

.pdp-badge-neutral {
  color: #9a8f80;
  border-color: rgba(154, 143, 128, 0.3);
  background: rgba(154, 143, 128, 0.1);
}

.pdp-empty {
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-sm);
  line-height: 1.7;
}

.pdp-block {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, rgba(212, 165, 116, 0.08));
}

.pdp-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
}

.pdp-hint {
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-xs);
  line-height: 1.6;
}

/* ---- 隐私评分 ---- */
.pdp-score-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-md);
}

.pdp-score-big {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
}

.pdp-score-num {
  font-size: var(--hf-f-6xl);
  font-weight: var(--hf-fw-bold);
  color: var(--warning);
  line-height: 1;
}

.pdp-score-grade {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}

.pdp-score-meta {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}

.pdp-dims {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pdp-dim-head {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  margin-bottom: var(--hf-s-xxs);
}

.pdp-dim-bar {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(154, 143, 128, 0.15);
  overflow: hidden;
}

.pdp-dim-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), var(--warning));
}

/* ---- 统计格 ---- */
.pdp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.pdp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(154, 143, 128, 0.08);
}

.pdp-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}

.pdp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}

/* ---- 数据暴露面 ---- */
.pdp-exposures {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pdp-exposure {
  display: grid;
  grid-template-columns: 22px 1fr auto auto 72px 26px;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(154, 143, 128, 0.06);
  font-size: var(--hf-f-xs);
}

.pdp-exposure-icon {
  font-size: var(--hf-icon-micro);
}

.pdp-exposure-label {
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pdp-exposure-sens {
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-xs);
}

.pdp-exposure-status {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
}

.pdp-status--safe {
  color: var(--w2-pdp-status-safe-fg, rgb(147, 163, 131));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
}

.pdp-status--monitored {
  color: #7fa8c9;
  background: rgba(127, 168, 201, 0.14);
}

.pdp-status--exposed,
.pdp-status--at_risk {
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
}

.pdp-status--breached {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
}

.pdp-exposure-risk {
  height: 5px;
  border-radius: var(--hf-r-hair);
  background: rgba(154, 143, 128, 0.15);
  overflow: hidden;
}

.pdp-risk-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), var(--warning), rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.pdp-exposure-score {
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-xs);
  text-align: right;
}

/* ---- 权限审计 ---- */
.pdp-recs {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: 0;
  margin: 0;
}

.pdp-rec {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  line-height: 1.6;
  padding-left: var(--hf-s-md);
  position: relative;
}

.pdp-rec::before {
  content: '·';
  position: absolute;
  left: 2px;
  color: var(--warning);
}

/* ---- 泄露预警 ---- */
.pdp-warnings {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pdp-warning {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid;
}

.pdp-warning--critical {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
}

.pdp-warning--high {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.28);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
}

.pdp-warning--medium {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.28);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}

.pdp-warning--low {
  border-color: rgba(154, 143, 128, 0.25);
  background: rgba(154, 143, 128, 0.08);
}

.pdp-warning-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}

.pdp-warning-level {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.pdp-warning-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.pdp-warning-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  line-height: 1.6;
  margin: 0;
}

/* ---- 一键锁定 ---- */
.pdp-lock {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.pdp-lock-status {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}

.pdp-lock-status--on {
  color: var(--warning);
}

.pdp-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
  color: var(--warning);
  cursor: pointer;
  transition: opacity var(--hf-motion-md);
}

.pdp-btn:hover {
  opacity: 0.85;
}

.pdp-btn--ghost {
  border-color: rgba(154, 143, 128, 0.3);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}

/* ---- 温和洞察 ---- */
.pdp-insights {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: 0;
  margin: var(--hf-s-lg) 0 0;
  border-top: 1px solid var(--border-light, rgba(212, 165, 116, 0.08));
  padding-top: var(--hf-s-md);
}

.pdp-insight {
  display: flex;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
}

.pdp-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}

.pdp-insight-text {
  display: flex;
  flex-direction: column;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}

.pdp-insight-text b {
  color: var(--text-primary);
  font-weight: var(--hf-fw-semibold);
}
/* W2 第44批：.pdp-status--safe 状态色浅底加深（moss 通道浅底值），深底令牌化提亮。 */
[data-bg="light"] .pdp-status--safe {
  --w2-pdp-status-safe-fg: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
/* W2 guard 路由浅底对比度收编：在既有浅底块内追加，深底 base 逐字节不动。 */
[data-bg="light"] .pdp-badge-positive { color: #144a2d; }
[data-bg="light"] .pdp-btn { color: #5a4209; }
[data-bg="light"] .pdp-insight-mark { color: #5a4209; }
</style>
