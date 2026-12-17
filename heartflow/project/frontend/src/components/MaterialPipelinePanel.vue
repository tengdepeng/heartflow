<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
// ============================================================
// 思绪书房 · 学习材料流水线闭环面板（OCTA 真缺口：Materials → Active Recall 主干）
// 复用 subjects 资料库 + SM-2 闪卡引擎，本面板只负责「理解」抽取、「生成练习」编排与「听音辨义」。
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
  buildListeningQuiz,
  reviewTerm,
  getQuizzes,
  quizStats,
  reviewQuiz,
  addGlossaryTerm,
  updateGlossaryTerm,
  removeGlossaryTerm,
  type ListeningQuestion,
} from '../modules/study/material-pipeline'
import { speakOnce } from '../modules/reading/tts'

const materials = materialsRef()
const digests = pipelineRef()

/** 练习卡存于 SM-2 引擎（非响应式 ref），用 version 手动触发重算 */
const version = ref(0)
function bump() {
  version.value++
}

const expandedId = ref<string | null>(null)

interface QuizState {
  materialId: string
  /** 题型：listening=听音辨义（TTS 朗读，即时派生） / choice=书面选择题（落库题库） */
  kind: 'listening' | 'choice'
  questions: ListeningQuestion[]
  /** choice 题型：题目 id（判分回写 SM-2 用），与 questions 同序 */
  quizIds: string[]
  idx: number
  chosen: number | null
  correctCount: number
}

/** 测验会话（一次只测一份材料） */
const quiz = ref<QuizState | null>(null)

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
      choiceCount: quizStats(m.id).total,
      choiceDue: quizStats(m.id).due,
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

function startQuiz(id: string) {
  const questions = buildListeningQuiz(id)
  if (!questions) return
  quiz.value = { materialId: id, kind: 'listening', questions, quizIds: [], idx: 0, chosen: null, correctCount: 0 }
  speakTerm()
}

/** 书面选择题：消费落库题库（题目经 SM-2 调度，判分回写） */
function startChoiceQuiz(id: string) {
  const qs = getQuizzes(id)
  if (qs.length === 0) return
  quiz.value = {
    materialId: id,
    kind: 'choice',
    questions: qs.map((q) => ({ term: q.term, options: q.options, answerIndex: q.answerIndex })),
    quizIds: qs.map((q) => q.id),
    idx: 0,
    chosen: null,
    correctCount: 0,
  }
}

function speakTerm() {
  const q = quiz.value
  if (!q || q.kind !== 'listening') return
  speakOnce(q.questions[q.idx].term)
}

function choose(i: number) {
  const q = quiz.value
  if (!q || q.chosen !== null) return
  q.chosen = i
  const cur = q.questions[q.idx]
  const correct = i === cur.answerIndex
  if (correct) q.correctCount += 1
  // 判分回写 SM-2：听音辨义即时派生走 reviewTerm；选择题落库走 reviewQuiz
  if (q.kind === 'choice') reviewQuiz(q.quizIds[q.idx], correct)
  else reviewTerm(q.materialId, cur.term, correct)
}

function nextQuestion() {
  const q = quiz.value
  if (!q) return
  if (q.idx + 1 >= q.questions.length) {
    quiz.value = null
    bump()
    return
  }
  q.idx += 1
  q.chosen = null
  if (q.kind === 'listening') speakTerm()
}

function exitQuiz() {
  quiz.value = null
}

// ---- Glossary 编辑（唯一真源，改完自动同步卡，保留 SM-2 进度）----
function saveTerm(id: string, oldTerm: string, field: 'term' | 'def', value: string) {
  const d = digests.value.find((x) => x.materialId === id)
  if (!d) return
  const t = d.terms.find((x) => x.term === oldTerm)
  if (!t) return
  if (field === 'term') updateGlossaryTerm(id, oldTerm, value, t.def)
  else updateGlossaryTerm(id, oldTerm, t.term, value)
  bump()
}

function delTerm(id: string, term: string) {
  removeGlossaryTerm(id, term)
  bump()
}

const newTerm = ref('')
const newDef = ref('')
function addTerm(id: string) {
  if (!newTerm.value.trim() || !newDef.value.trim()) return
  if (addGlossaryTerm(id, newTerm.value, newDef.value)) {
    newTerm.value = ''
    newDef.value = ''
    bump()
  }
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
        <template v-if="quiz && quiz.materialId === row.m.id">
          <div class="quiz">
            <div class="quiz-hd">
              <span>{{
                quiz.kind === 'choice' ? '选择题' : '听音辨义'
              }} {{ quiz.idx + 1 }} / {{ quiz.questions.length }} · 对 {{ quiz.correctCount }}</span>
              <button type="button" class="op" @click="exitQuiz">退出</button>
            </div>
            <p class="quiz-term">
              {{ quiz.kind === 'choice' ? `「${quiz.questions[quiz.idx].term}」的释义是？` : quiz.questions[quiz.idx].term }}
            </p>
            <button v-if="quiz.kind === 'listening'" type="button" class="op primary" @click="speakTerm">朗读</button>
            <ul class="opts">
              <li v-for="(opt, i) in quiz.questions[quiz.idx].options" :key="i">
                <button
                  type="button"
                  class="opt"
                  :class="{
                    right: quiz.chosen !== null && i === quiz.questions[quiz.idx].answerIndex,
                    wrong: quiz.chosen === i && i !== quiz.questions[quiz.idx].answerIndex,
                  }"
                  :disabled="quiz.chosen !== null"
                  @click="choose(i)"
                >
                  {{ opt }}
                </button>
              </li>
            </ul>
            <p
              v-if="quiz.chosen !== null"
              class="feedback"
              :class="{ ok: quiz.chosen === quiz.questions[quiz.idx].answerIndex }"
            >
              {{
                quiz.chosen === quiz.questions[quiz.idx].answerIndex
                  ? '正确'
                  : '正确释义：' + quiz.questions[quiz.idx].options[quiz.questions[quiz.idx].answerIndex]
              }}
            </p>
            <button v-if="quiz.chosen !== null" type="button" class="op" @click="nextQuestion">
              {{ quiz.idx + 1 >= quiz.questions.length ? '完成' : '下一题' }}
            </button>
          </div>
        </template>

        <template v-else>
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
            <button
              v-if="row.stage === 'reviewing' && row.digest && row.digest.terms.length >= 2"
              type="button"
              class="op"
              @click="startQuiz(row.m.id)"
            >
              听音辨义
            </button>
            <button
              v-if="row.stage === 'reviewing' && row.choiceCount > 0"
              type="button"
              class="op"
              :title="row.choiceDue > 0 ? `${row.choiceDue} 题待复习` : '暂无待复习题目'"
              @click="startChoiceQuiz(row.m.id)"
            >
              选择题{{ row.choiceDue > 0 ? `（${row.choiceDue}）` : '' }}
            </button>
          </div>

          <div v-if="row.digest" class="pl-digest">
            <span class="badge">要点 {{ row.digest.points.length }}</span>
            <span class="badge">术语 {{ row.digest.terms.length }}</span>
            <span v-if="row.stage === 'reviewing'" class="badge">
              卡 {{ row.stats.total }} · 待复习 {{ row.stats.due }} · 已掌握 {{ row.stats.reviewed }}
            </span>
            <span v-if="row.stage === 'reviewing' && row.choiceCount > 0" class="badge">
              选择题 {{ row.choiceCount }} · 待复习 {{ row.choiceDue }}
            </span>
          </div>

          <div v-if="expandedId === row.m.id && row.digest" class="pl-detail">
            <div class="block">
              <h4>术语表 <span class="hint">（可增删改，卡自动同步）</span></h4>
              <ul v-if="row.digest.terms.length > 0" class="glossary">
                <li v-for="t in row.digest.terms" :key="t.term" class="g-item">
                  <input
                    class="g-term"
                    :value="t.term"
                    :title="t.term"
                    @change="saveTerm(row.m.id, t.term, 'term', ($event.target as HTMLInputElement).value)"
                  />
                  <input
                    class="g-def"
                    :value="t.def"
                    @change="saveTerm(row.m.id, t.term, 'def', ($event.target as HTMLInputElement).value)"
                  />
                  <button type="button" class="g-del" title="删除术语" @click="delTerm(row.m.id, t.term)"><UiIcon name="close" /></button>
                </li>
              </ul>
              <p v-else class="empty-sm">还没有术语，用下面添加。</p>
              <div class="g-add">
                <input v-model="newTerm" class="g-term" placeholder="新术语" />
                <input v-model="newDef" class="g-def" placeholder="释义" />
                <button
                  type="button"
                  class="op"
                  :disabled="!newTerm.trim() || !newDef.trim()"
                  @click="addTerm(row.m.id)"
                >
                  添加
                </button>
              </div>
            </div>
            <div v-if="row.digest.points.length > 0" class="block">
              <h4>要点</h4>
              <ul class="points">
                <li v-for="(p, i) in row.digest.points" :key="i">{{ p }}</li>
              </ul>
            </div>
          </div>
        </template>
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
  background: var(--bg-card, var(--hf-overlay-white-2));
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
}

.hd h3 {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-primary);
}

.hd .sub {
  margin: 0.2rem 0 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

.empty {
  margin: 0;
  padding: 0.8rem 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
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
  border-radius: var(--hf-r-sm);
  background: var(--bg-card, var(--bg-surface));
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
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
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta .kind,
.meta .date {
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.stage {
  flex-shrink: 0;
  padding: 0.05rem 0.4rem;
  font-size: var(--hf-f-micro);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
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
  flex-wrap: wrap;
}

.op {
  padding: 0.18rem 0.55rem;
  font-size: 0.72rem;
  color: var(--text-primary);
  cursor: pointer;
  background: var(--bg-card, var(--hf-overlay-white-3));
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-xs);
}

.op:hover:not(:disabled) {
  border-color: var(--accent);
}

.op.primary {
  color: var(--text-primary);
  border-color: var(--accent);
  background: var(--accent-soft, rgba(var(--accent-rgb), 0.16));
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
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-xs);
}

.pl-detail {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding-top: 0.3rem;
  border-top: 1px dashed var(--border-color, var(--hf-overlay-white-6));
}

.pl-detail h4 {
  margin: 0 0 0.2rem;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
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
  color: var(--text-primary);
}

.pl-detail li b {
  color: var(--accent-text, var(--accent));
  margin-right: 0.4rem;
}

.pl-detail li span {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.75));
}

.pl-detail .points li {
  line-height: 1.5;
}

.pl-detail .hint {
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-regular);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
}

.empty-sm {
  margin: 0 0 0.3rem;
  font-size: 0.7rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
}

.glossary {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.g-item {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.g-term,
.g-def {
  padding: 0.16rem 0.4rem;
  font-size: 0.74rem;
  color: var(--text-primary);
  background: var(--bg-card, var(--hf-overlay-white-3));
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-xs);
}

.g-term {
  flex: 0 0 34%;
  color: var(--accent-text, var(--accent));
  font-weight: var(--hf-fw-semibold);
}

.g-def {
  flex: 1 1 auto;
  min-width: 0;
}

.g-term:focus,
.g-def:focus {
  border-color: var(--accent);
  outline: none;
}

.g-del {
  flex-shrink: 0;
  width: 1.3rem;
  height: 1.3rem;
  line-height: 1;
  font-size: 0.9rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-xs);
}

.g-del:hover {
  color: #a32d2d;
  border-color: rgba(163, 45, 45, 0.6);
}

.g-add {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.35rem;
  padding-top: 0.35rem;
  border-top: 1px dashed var(--border-color, var(--hf-overlay-white-6));
}

.quiz {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.quiz-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
}

.quiz-term {
  margin: 0;
  font-size: 1.05rem;
  color: var(--text-primary);
}

.opts {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.opt {
  width: 100%;
  text-align: left;
  padding: 0.4rem 0.55rem;
  font-size: 0.78rem;
  color: var(--text-primary);
  cursor: pointer;
  background: var(--bg-card, var(--hf-overlay-white-3));
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-xs);
}

.opt:hover:not(:disabled) {
  border-color: var(--accent);
}

.opt:disabled {
  cursor: default;
}

.opt.right {
  color: #3b6d11;
  border-color: rgba(99, 153, 34, 0.6);
  background: rgba(234, 243, 222, 0.14);
}

.opt.wrong {
  color: #a32d2d;
  border-color: rgba(163, 45, 45, 0.6);
  background: rgba(252, 235, 235, 0.14);
}

.feedback {
  margin: 0;
  font-size: 0.74rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.75));
}

.feedback.ok {
  color: #3b6d11;
}
</style>
