<template>
  <section class="iap" aria-label="影响力分析">
    <div class="iap-head">
      <div class="iap-title-wrap">
        <span class="iap-title">⚡ 影响力分析</span>
        <span class="iap-sub">谁在连接里举足轻重，一眼看清网络的脉搏</span>
      </div>
      <span v-if="health" class="iap-tag" :style="{ '--iap-tag-src': healthColor(health.healthScore) }">健康度 {{ health.healthScore }}</span>
    </div>

    <!-- 空态 -->
    <div v-if="!props.contacts.length" class="iap-empty">
      <span class="iap-empty-icon">🕸</span>
      <p class="iap-empty-text">先录入联系人，才能分析人脉网络的影响力结构</p>
    </div>

    <template v-else>
      <!-- 网络健康度 -->
      <div v-if="health" class="iap-block">
        <span class="iap-block-label">网络健康度</span>
        <div class="iap-health">
          <div class="iap-health-ring" :style="{ background: healthRing }">
            <b>{{ health.healthScore }}</b>
            <span>综合</span>
          </div>
          <div class="iap-health-grid">
            <div class="iap-health-item">
              <b>{{ health.density.toFixed(2) }}</b>
              <span>网络密度</span>
            </div>
            <div class="iap-health-item">
              <b>{{ health.avgClusteringCoefficient.toFixed(2) }}</b>
              <span>聚类系数</span>
            </div>
            <div class="iap-health-item">
              <b>{{ health.connectedComponents }}</b>
              <span>连通分量</span>
            </div>
            <div class="iap-health-item">
              <b>{{ health.largestComponentSize }}</b>
              <span>最大分量</span>
            </div>
            <div class="iap-health-item">
              <b>{{ health.diameter }}</b>
              <span>网络直径</span>
            </div>
            <div class="iap-health-item">
              <b>{{ health.avgPathLength.toFixed(1) }}</b>
              <span>平均路径</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 影响力排行 -->
      <div class="iap-block">
        <span class="iap-block-label">影响力排行</span>
        <div class="iap-rank">
          <div
            v-for="s in topScores"
            :key="s.contactId"
            class="iap-rank-row"
            :class="{ selected: selectedId === s.contactId }"
            role="button"
            tabindex="0"
            :aria-pressed="selectedId === s.contactId"
            @click="selectContact(s.contactId)"
            @keydown.enter.prevent="selectContact(s.contactId)"
            @keydown.space.prevent="selectContact(s.contactId)"
          >
            <span class="iap-rank-idx" :class="{ top: s.rank <= 3 }">{{ s.rank }}</span>
            <div class="iap-rank-body">
              <div class="iap-rank-head">
                <b>{{ s.contactName }}</b>
                <span class="iap-rank-trend" :class="`is-${s.trend}`">{{ trendLabel(s.trend) }}</span>
                <span class="iap-rank-score">{{ s.overallInfluence }}</span>
              </div>
              <div class="iap-rank-bar">
                <i :style="{ width: s.overallInfluence + '%' }"></i>
              </div>
              <div class="iap-rank-meta">
                <span>网络 {{ s.networkInfluence }}</span>
                <span>知识 {{ s.knowledgeInfluence }}</span>
                <span>社交 {{ s.socialInfluence }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 选中联系人的中心度 + 传播力 -->
      <template v-if="selected">
        <div class="iap-block">
          <span class="iap-block-label">{{ selected.name }} · 中心度</span>
          <div class="iap-centrality">
            <div class="iap-cent-item">
              <b>{{ centrality?.compositeCentrality ?? 0 }}</b>
              <span>综合中心度</span>
            </div>
            <div class="iap-cent-item">
              <b>{{ centrality?.degreeCentrality ?? 0 }}</b>
              <span>度中心度</span>
            </div>
            <div class="iap-cent-item">
              <b>{{ centrality?.betweennessCentrality ?? 0 }}</b>
              <span>介数中心度</span>
            </div>
            <div class="iap-cent-item">
              <b>{{ centrality?.closenessCentrality ?? 0 }}</b>
              <span>接近中心度</span>
            </div>
            <div class="iap-cent-item">
              <b>{{ centrality?.eigenvectorCentrality ?? 0 }}</b>
              <span>特征向量</span>
            </div>
          </div>
        </div>

        <div v-if="propagation" class="iap-block">
          <span class="iap-block-label">传播力</span>
          <div class="iap-prop">
            <div class="iap-prop-stat">
              <b>{{ propagation.reachableNodes }}</b>
              <span>可达节点</span>
            </div>
            <div class="iap-prop-stat">
              <b>{{ propagation.avgPropagationDistance }}</b>
              <span>平均传播距离</span>
            </div>
            <div class="iap-prop-stat">
              <b>{{ propagation.propagationEfficiency }}%</b>
              <span>传播效率</span>
            </div>
          </div>
          <div v-if="propagation.criticalPaths.length" class="iap-paths">
            <span class="iap-paths-label">关键传播路径</span>
            <div v-for="(p, i) in propagation.criticalPaths" :key="i" class="iap-path">
              <span class="iap-path-node" v-for="(n, ni) in p" :key="n">
                {{ contactName(n) }}<em v-if="ni < p.length - 1">→</em>
              </span>
            </div>
          </div>
        </div>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInfluenceAnalysis } from '../modules/career/skill-path'
import type { Contact, CareerConnection, NetworkTier, NodeType, ConnectionType } from '../modules/career/types'
import type { CareerContact, CareerConnection as ViewConn } from '../modules/career/career'

const props = defineProps<{
  contacts: CareerContact[]
  connections: ViewConn[]
}>()

const analysis = useInfluenceAnalysis()

// ---- 视图层数据 → types.ts 结构适配 ----
const TIER_MAP: Record<string, NetworkTier> = { core: 'core', active: 'active', extended: 'extended', edge: 'peripheral' }
const NODE_MAP: Record<string, NodeType> = {
  mentor: 'mentor', colleague: 'colleague', superior: 'superior', subordinate: 'subordinate',
  client: 'client', partner: 'partner', peer: 'peer', friend: 'friend',
  vendor: 'supplier', investor: 'investor', alumni: 'alumni',
}
const CONN_STRENGTH: Record<string, number> = {
  strong: 8, medium: 5, weak: 2, collaboration: 6, referral: 5, mentorship: 7,
}

function toContacts(): Contact[] {
  return props.contacts.map(c => ({
    id: c.id,
    name: c.name,
    role: c.role,
    tier: TIER_MAP[c.tier] ?? 'peripheral',
    nodeType: NODE_MAP[c.nodeType] ?? 'peer',
    affinity: c.affinity,
    tags: c.tags,
    note: c.note,
    firstContactAt: new Date().toISOString(),
    contactCount: 0,
  }))
}

function toConns(): CareerConnection[] {
  return props.connections.map(c => ({
    id: c.id,
    fromId: c.fromId,
    toId: c.toId,
    type: (c.type === 'strong' || c.type === 'medium' || c.type === 'weak' ? 'collaboration' : c.type) as ConnectionType,
    description: c.description,
    strength: CONN_STRENGTH[c.type] ?? 5,
    createdAt: new Date().toISOString(),
  }))
}

const adaptedContacts = computed(() => toContacts())
const adaptedConns = computed(() => toConns())

const scores = computed(() => analysis.computeInfluenceScores(adaptedContacts.value, adaptedConns.value))
const health = computed(() => analysis.computeNetworkHealth(adaptedContacts.value, adaptedConns.value))
const topScores = computed(() => scores.value.slice(0, 8))

const selectedId = ref<string | null>(null)
const selected = computed(() => props.contacts.find(c => c.id === selectedId.value) ?? null)
const centrality = computed(() =>
  selectedId.value ? analysis.computeCentrality(selectedId.value, adaptedContacts.value, adaptedConns.value) : null,
)
const propagation = computed(() =>
  selectedId.value ? analysis.computePropagation(selectedId.value, adaptedContacts.value, adaptedConns.value) : null,
)

function selectContact(id: string) {
  selectedId.value = selectedId.value === id ? null : id
}

function contactName(id: string) {
  return props.contacts.find(c => c.id === id)?.name ?? id
}

function trendLabel(t: string) {
  return t === 'rising' ? '上升' : t === 'declining' ? '下降' : '稳定'
}

function healthColor(v: number) {
  if (v >= 60) return '#8a9a7a'
  if (v >= 35) return '#d89a5a'
  return '#c46a5a'
}

const healthRing = computed(() => {
  const s = health.value?.healthScore ?? 0
  const hue = s >= 60 ? 150 : s >= 35 ? 38 : 22
  return `conic-gradient(hsl(${hue} 45% 50%) ${s * 3.6}deg, rgba(var(--accent-rgb), 0.08) ${s * 3.6}deg)`
})
</script>

<style scoped>
.iap {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.iap-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.iap-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.iap-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.iap-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.iap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); white-space: nowrap; color: var(--w2-iap-tag-fg, var(--iap-tag-src)); }

.iap-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-3xl) 0; text-align: center; }
.iap-empty-icon { font-size: var(--hf-icon-xl); opacity: 0.5; }
.iap-empty-text { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); margin: 0; }

.iap-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); padding-top: var(--hf-s-md); border-top: 1px solid rgba(var(--accent-rgb), 0.1); }
.iap-block-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-text-rgb), 0.85); }

.iap-health { display: flex; align-items: center; gap: var(--hf-s-xl); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.iap-health-ring { width: 84px; height: 84px; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; flex-shrink: 0; }
.iap-health-ring::before { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: rgba(18,14,11,0.9); }
.iap-health-ring b { position: relative; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-medium); color: #ecd6b5; }
.iap-health-ring span { position: relative; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); }
.iap-health-grid { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); }
.iap-health-item { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.iap-health-item b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }
.iap-health-item span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); }

.iap-rank { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.iap-rank-row { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); cursor: pointer; transition: all var(--hf-motion-lg) var(--hf-ease-base); }
.iap-rank-row:hover { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14); }
.iap-rank-row.selected { border-color: rgba(var(--accent-rgb), 0.35); background: rgba(var(--accent-rgb), 0.08); }
.iap-rank-idx { width: 22px; height: 22px; border-radius: 50%; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); display: flex; align-items: center; justify-content: center; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); flex-shrink: 0; }
.iap-rank-idx.top { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16); color: var(--warning); }
.iap-rank-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.iap-rank-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.iap-rank-head b { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-weight: var(--hf-fw-medium); }
.iap-rank-trend { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); }
.iap-rank-trend.is-rising { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: #a8b898; }
.iap-rank-trend.is-declining { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16); color: #e08a78; }
.iap-rank-trend.is-stable { background: rgba(138,154,168,0.14); color: #a8b8c6; }
.iap-rank-score { margin-left: auto; font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: #ecd6b5; font-variant-numeric: tabular-nums; }
.iap-rank-bar { height: 5px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); overflow: hidden; }
.iap-rank-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5), rgb(var(--hf-ink-moss-138-154-122-rgb))); }
.iap-rank-meta { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); }

.iap-centrality { display: grid; grid-template-columns: repeat(5, 1fr); gap: var(--hf-s-sm); }
.iap-cent-item { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.iap-cent-item b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }
.iap-cent-item span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); text-align: center; }

.iap-prop { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); }
.iap-prop-stat { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.iap-prop-stat b { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }
.iap-prop-stat span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); }
.iap-paths { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); }
.iap-paths-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); }
.iap-path { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.iap-path-node em { color: rgba(var(--accent-text-rgb), 0.85); margin: 0 var(--hf-s-xxs); font-style: normal; }

@media (max-width: 639px) {
  .iap { padding: var(--hf-s-md) var(--hf-s-md); }
  .iap-health { flex-direction: column; align-items: flex-start; }
  .iap-health-grid { width: 100%; grid-template-columns: repeat(3, 1fr); }
  .iap-centrality { grid-template-columns: repeat(3, 1fr); }
}
/* W2 第十三批：浅底对比度翻深（深底基准色不变，覆写限定 [data-bg="light"]） */
[data-bg="light"] .iap-sub { color: var(--accent-text, #1a4fb0); }
[data-bg="light"] .iap-block-label { color: var(--accent-text, #1a4fb0); }
[data-bg="light"] .iap-rank-idx { color: var(--text-secondary); }
/* 浅底：暖墨 0.4/0.45 压白卡仅 1.11/1.13 ⇒ 深墨 0.9 抬到 8.79；深底 base 不动 */
[data-bg="light"] .iap-rank-meta,
[data-bg="light"] .iap-health-item span,
[data-bg="light"] .iap-health-ring span { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
/* 浅底：内联三态色 2.29 不达标；数字本身已表达健康度，色相非唯一载体 ⇒ 统一深墨 */
[data-bg="light"] .iap-tag { --w2-iap-tag-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .iap-rank-idx.top { color: #8a6200; }
[data-bg="light"] .iap-rank-trend.is-rising { color: #3f5a35; }
[data-bg="light"] .iap-rank-trend.is-declining { color: #8a3a2a; }
[data-bg="light"] .iap-rank-trend.is-stable { color: #2f4a5a; }
[data-bg="light"] .iap-rank-score { color: #6b5415; }
</style>
