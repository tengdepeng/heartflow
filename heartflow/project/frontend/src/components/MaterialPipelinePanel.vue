<script setup lang="ts">
// ============================================================
// 思绪书房 · 学习材料流水线闭环面板（OCTA 真缺口：Materials → Active Recall 主干）
// 复用 subjects 资料库 + SM-2 闪卡引擎，本面板只负责「理解」抽取与「生成练习」编排。
// 宪法红线：纯本地规则，绝不联网、不调用云端 AI。
// ============================================================
import { ref, computed } from 'vue'
import {
  materialsRef,
  getSubjects,
  type StudyMaterialKind,
} from '../modules/study/subjects'
import {
  digestMaterial,
  generatePractice,
  pipelineRef,
  pipelineStage,
  practiceStats,
} from '../modules/study/material-pipeline'

const materials = materialsRef()
const digests = pipelineRef()

/** 练习卡存于 SM-2 引擎（非响应式 ref），用 version 手动触发重算 */
const version = ref(0)
function bump() {
  version.value++
}

const expandedId = ref<string | null>(null)

function kindLabel(kind: StudyMaterialKind): string {
  return (
    {
      text: '文本',
      markdown: 'Markdown',
      csv: '表格',
      image: '图片',
      pdf: 'PDF',
      other: '其他',
    } as Record<StudyMaterialKind, string>
  )[kind]
}

/** 该资料归属的牌组名（学科名优先，未归类用默认） */
function deckOf(materialId: string): string {
  const m = materials.value.find((x) => x.id === materialId)
  if (!m || !m.subjectId) return '思绪书房'
  const s = getSubjects().find((x) => x.id === m.subjectId)
  return s ? s.name : '思绪书房'
}

const STAGE_LABEL: Record<string, string> = {
  imported: '未抽取',
  digested: '已理解',
  reviewing: '复习中',
}

const rows = computed(() => {
  void version.value
  return materials.value.map((m) => {
    const digest = digests.value.find((d) => d.materialId === m.id)
    return {
      m,
      digest,
      stage: pipelineStage(m.id),
      stats: practiceStats(m.id),
    }
  })
})

function onDigest(id: string) {
  digestMaterial(id)
  bump()
}

function onPractice(id: string) {
  const r = generatePractice(id, deckOf(id))
  if (r) bump()
}
</script>

<template>
  <section class="pipeline panel">
    <header class="hd">
      <h3>学习流水线</h3>
      <p class="sub">一份材料自动流经：导入 → 理解 → 生成练习 → 复习（SM-2 间隔重复）</p>
    </header>

    <p v-if="materials.length === 0" class="empty">
      还没有资料。先在上方「学科中枢」导入本地文件，这里会自动出现。
    </p>

    <ul v-else class="pl-list">
      <li v-for="row in rows" :key="row.m.id" class="pl-item">
        <div class="pl-top">
          <div class="meta">
            <span class="name" :title="row.m.name">{{ row.m.name }}</span>
            <span class="kind">{{ kindLabel(row.m.kind) }}</span>
            <span class="date">{{ row.m.importedOn }}</span>
          </div>
          <span class="stage" :data-stage="row.stage">{{ STAGE_LABEL[row.stage] }}</span>
        </div>

        <div class="pl-ops">
          <button type="button" class="op" @click="onDigest(row.m.id)">
            {{ row.digest ? '重抽' : '理解' }}
          </button>
          <button
            type="button"
            class="op primary"
            :disabled="!row.digest"
            :title="row.digest ? '' : '先点「理解」抽取要点与术语'"
            @click="onPractice(row.m.id)"
          >
            生成练习
          </button>
          <button
            v-if="row.stage === 'reviewing'"
            type="button"
            class="op"
            @click="expandedId = expandedId === row.m.id ? null : row.m.id"
          >
            {{ expandedId === row.m.id ? '收起' : '卡面' }}
          </button>
        </div>

        <div v-if="row.digest" class="pl-digest">
          <span class="badge">要点 {{ row.digest.points.length }}</span>
          <span class="badge">术语 {{ row.digest.terms.length }}</span>
          <span v-if="row.stage === 'reviewing'" class="badge">
            卡 {{ row.stats.total }} · 待复习 {{ row.stats.due }} · 已掌握 {{ row.stats.reviewed }}
          </span>
        </div>

        <div v-if="expandedId === row.m.id && row.digest" class="pl-detail">
          <div v-if="row.digest.terms.length > 0" class="block">
            <h4>术语表</h4>
            <ul>
              <li v-for="t in row.digest.terms" :key="t.term">
                <b>{{ t.term }}</b><span>{{ t.def }}</span>
              </li>
            </ul>
          </div>
          <div v-if="row.digest.points.length > 0" class="block">
            <h4>要点</h4>
            <ul class="points">
              <li v-for="(p, i) in row.digest.points" :key="i">{{ p }}</li>
            </ul>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.pipeline {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.9rem;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-card, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
}

.hd h3 {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-primary, #e8e0d8);
}

.hd .sub {
  margin: 0.2rem 0 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(232, 224, 216, 0.6));
}

.empty {
  margin: 0;
  padding: 0.8rem 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(232, 224, 216, 0.5));
  text-align: center;
}

.pl-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pl-item {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.5rem 0.55rem;
  border-radius: 8px;
  background: var(--bg-card, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.06));
}

.pl-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.meta {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  min-width: 0;
  font-size: 0.75rem;
}

.meta .name {
  overflow: hidden;
  color: var(--text-primary, #e8e0d8);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta .kind,
.meta .date {
  flex-shrink: 0;
  font-size: 0.68rem;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
}

.stage {
  flex-shrink: 0;
  padding: 0.05rem 0.4rem;
  font-size: 0.68rem;
  border-radius: 999px;
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.12));
  color: var(--text-secondary, rgba(232, 224, 216, 0.7));
}

.stage[data-stage='digested'] {
  color: #854f0b;
  border-color: rgba(190, 117, 23, 0.5);
  background: rgba(250, 238, 218, 0.12);
}

.stage[data-stage='reviewing'] {
  color: #3b6d11;
  border-color: rgba(99, 153, 34, 0.5);
  background: rgba(234, 243, 222, 0.12);
}

.pl-ops {
  display: flex;
  gap: 0.35rem;
}

.op {
  padding: 0.18rem 0.55rem;
  font-size: 0.72rem;
  color: var(--text-primary, #e8e0d8);
  cursor: pointer;
  background: var(--bg-card, rgba(255, 255, 255, 0.05));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.12));
  border-radius: 6px;
}

.op:hover:not(:disabled) {
  border-color: var(--accent, #d4a574);
}

.op.primary {
  color: #e8e0d8;
  border-color: var(--accent, #d4a574);
  background: var(--accent-soft, rgba(212, 165, 116, 0.16));
}

.op:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.pl-digest {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.badge {
  padding: 0.02rem 0.35rem;
  font-size: 0.66rem;
  color: var(--text-secondary, rgba(232, 224, 216, 0.6));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
  border-radius: 4px;
}

.pl-detail {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding-top: 0.3rem;
  border-top: 1px dashed var(--border-color, rgba(255, 255, 255, 0.08));
}

.pl-detail h4 {
  margin: 0 0 0.2rem;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(232, 224, 216, 0.7));
}

.pl-detail ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.pl-detail .block li {
  font-size: 0.74rem;
  color: var(--text-primary, #e8e0d8);
}

.pl-detail li b {
  color: var(--accent, #d4a574);
  margin-right: 0.4rem;
}

.pl-detail li span {
  color: var(--text-secondary, rgba(232, 224, 216, 0.75));
}

.pl-detail .points li {
  line-height: 1.5;
}
</style>
