<script setup lang="ts">
import { computed } from 'vue'
import {
  knowledgeOverview,
  knowledgeGraphShape,
  importOverview,
  knowledgeInsights,
} from '../modules/knowledge'
import type { KNode, ImportSource } from '../modules/knowledge'

const props = defineProps<{ nodes: KNode[]; sources: ImportSource[] }>()

const ov = computed(() => knowledgeOverview(props.nodes))
const shape = computed(() => knowledgeGraphShape(props.nodes))
const imp = computed(() => importOverview(props.sources, Date.now()))
const insights = computed(() => knowledgeInsights(ov.value, shape.value, imp.value))

const empty = computed(() => props.nodes.length === 0)
</script>

<template>
  <section class="kap-panel" data-enter aria-label="知识档案">
    <header class="hf-panel-head kap-head">
      <span class="hf-panel-title kap-title">📚 知识档案</span>
      <span class="hf-panel-sub kap-sub">档案概览 · 图谱形状 · 导入来源 · 温和洞察</span>
    </header>

    <div v-if="empty" class="kap-empty">
      <span class="kap-empty-icon">🌱</span>
      <p v-if="insights.length">{{ insights[0].text }}</p>
      <p v-else>知识塔还是空的。从导入一本摘录或记下一条初识开始。</p>
    </div>

    <template v-else>
      <!-- 档案概览 -->
      <div class="kap-card">
        <span class="kap-card-t">档案概览</span>
        <div class="kap-ov-grid">
          <div class="kap-ov-cell"><span>知识节点</span><b>{{ ov.nodeCount }}</b></div>
          <div class="kap-ov-cell"><span>已相连</span><b>{{ ov.linkedNodeCount }}</b></div>
          <div class="kap-ov-cell"><span>链接边</span><b>{{ ov.edgeCount }}</b></div>
          <div class="kap-ov-cell"><span>分类数</span><b>{{ ov.categoryCount }}</b></div>
          <div class="kap-ov-cell"><span>平均度数</span><b>{{ ov.avgDegree }}</b></div>
        </div>
        <div v-if="ov.categories.length" class="kap-cats">
          <span v-for="c in ov.categories" :key="c.cat" class="kap-cat">{{ c.label }} · {{ c.count }}</span>
        </div>
      </div>

      <!-- 图谱形状 -->
      <div class="kap-card">
        <span class="kap-card-t">图谱形状</span>
        <div class="kap-shape-grid">
          <div class="kap-shape-cell"><span>连通率</span><b>{{ shape.connectivity }}%</b></div>
          <div class="kap-shape-cell"><span>孤立节点</span><b>{{ shape.isolated }}</b></div>
          <div class="kap-shape-cell"><span>密度</span><b>{{ shape.density }}</b></div>
        </div>
        <div v-if="shape.hubs.length && shape.hubs[0].degree > 0" class="kap-hubs">
          <span class="kap-hub-label">枢纽节点</span>
          <span v-for="h in shape.hubs" :key="h.id" class="kap-hub">{{ h.title }} · {{ h.degree }}</span>
        </div>
      </div>

      <!-- 导入来源 -->
      <div v-if="imp.total > 0" class="kap-card">
        <span class="kap-card-t">导入来源</span>
        <div class="kap-imp-grid">
          <div class="kap-imp-cell"><span>总导入</span><b>{{ imp.total }}</b></div>
          <div class="kap-imp-cell"><span>近7天</span><b>{{ imp.recent7 }}</b></div>
        </div>
        <div class="kap-row-list">
          <div v-for="t in imp.byType" :key="t.type" class="kap-row">
            <span class="kap-row-label">{{ t.icon }} {{ t.label }}</span>
            <div class="kap-row-track"><div class="kap-row-fill" :style="{ width: Math.round((t.count / imp.total) * 100) + '%' }"></div></div>
            <span class="kap-row-meta">{{ t.count }}</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <div v-if="insights.length" class="kap-card">
        <span class="kap-card-t">温和洞察</span>
        <ul class="kap-insights">
          <li v-for="(ins, i) in insights" :key="i">✦ {{ ins.text }}</li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.kap-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin: 0 auto var(--hf-s-2xl);
  max-width: 880px;
  width: 100%;
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(122, 138, 184, 0.05);
  border: 1px solid rgba(122, 138, 184, 0.12);
}
.kap-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.kap-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 2px;
  color: #d8dcff;
}
.kap-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-122-138-184-rgb), 1);
  letter-spacing: 1px;
}
.kap-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg) 0;
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.6);
}
.kap-empty-icon {
  font-size: var(--hf-icon-lg);
  opacity: 0.5;
}
.kap-empty p {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  text-align: center;
  margin: 0;
  max-width: 440px;
}
.kap-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(122, 138, 184, 0.1);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  flex: 1;
}
.kap-card-t {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-azure-122-138-184-rgb), 0.6);
  letter-spacing: 1px;
}
.kap-ov-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-sm);
}
@media (max-width: 600px) {
  .kap-ov-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
.kap-ov-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(122, 138, 184, 0.06);
}
.kap-ov-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.45);
}
.kap-ov-cell b {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: #d8dcff;
  line-height: 1.1;
}
.kap-cats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.kap-cat {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(122, 138, 184, 0.12);
  color: rgba(216, 220, 255, 0.75);
}
.kap-shape-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
@media (max-width: 600px) {
  .kap-shape-grid {
    grid-template-columns: 1fr;
  }
}
.kap-shape-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(122, 138, 184, 0.06);
}
.kap-shape-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.45);
}
.kap-shape-cell b {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: #d8dcff;
  line-height: 1.1;
}
.kap-hubs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
}
.kap-hub-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-122-138-184-rgb), 0.55);
}
.kap-hub {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(122, 138, 184, 0.12);
  color: rgba(216, 220, 255, 0.75);
}
.kap-imp-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
}
.kap-imp-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(122, 138, 184, 0.06);
}
.kap-imp-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.45);
}
.kap-imp-cell b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: #d8dcff;
  line-height: 1.1;
}
.kap-row-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.kap-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.kap-row-label {
  width: 90px;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.65);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kap-row-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: var(--bg-card);
  overflow: hidden;
}
.kap-row-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  min-width: 4px;
  background: rgba(122, 138, 184, 0.55);
}
.kap-row-meta {
  width: 40px;
  text-align: right;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.4);
}
.kap-insights {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.kap-insights li {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-azure-236-238-252-rgb), 0.55);
}

/* W2 knowledge：冷蓝墨 α0.55/0.3 压浅底 rgb(239,238,235) 仅 2.62/1.83:1；浅底提到不透明。深底 base 不动。 */
[data-bg="light"] .kap-sub { color: rgba(var(--hf-ink-azure-122-138-184-rgb), 1); }
[data-bg="light"] .kap-empty,
[data-bg="light"] .kap-empty p { color: rgba(var(--hf-ink-azure-236-238-252-rgb), 1); }
</style>