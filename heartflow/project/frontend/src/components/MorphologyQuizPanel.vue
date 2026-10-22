<script setup lang="ts">
// ============================================================
// 古典语引 · 形态测验面板（OCTA 对标候选 C 剩余）
// 题目由本地形态引擎反向生成（morphology-quiz.ts），零联网、零云端。
// 判分折算 SM-2 评分档写回经略阁牌组（仅对已推入复习的形生效）。
// ============================================================
import { ref, computed } from 'vue'
import {
  buildMorphQuizQuestion,
  gradeQuiz,
  applyQuizResultToSm2,
  quizFormPool,
  canQuiz,
  type MorphQuizQuestion,
  type MorphQuizResult,
  type MorphQuizKind,
} from '../modules/morphology-quiz'

const kind = ref<MorphQuizKind>('reverse')
const question = ref<MorphQuizQuestion | null>(null)
const result = ref<MorphQuizResult | null>(null)
const answered = ref(false)

/** 牌组内已推入的形（展示「题源」） */
const poolSize = computed(() => quizFormPool().filter((f) => canQuiz(f)).length)

/** 出题（牌组为空也能出——引擎有内置样例兜底） */
function onNext() {
  question.value = buildMorphQuizQuestion(kind.value)
  result.value = null
  answered.value = false
}

onNext()

/** 选项点击 → 判分 + 写回 SM-2 */
function onChoose(index: number) {
  if (answered.value || !question.value) return
  const r = gradeQuiz(question.value, index)
  result.value = r
  answered.value = true
  applyQuizResultToSm2(r)
}

function switchKind(k: MorphQuizKind) {
  kind.value = k
  onNext()
}
</script>

<template>
  <section class="morph-quiz">
    <header class="mq-head">
      <h3>形态测验</h3>
      <p class="mq-sub">题目由本地词库反向生成 · 判分计入 SM-2 复习</p>
    </header>

    <div class="mq-kinds">
      <button type="button" :class="{ active: kind === 'reverse' }" @click="switchKind('reverse')">
        形 → 根
      </button>
      <button type="button" :class="{ active: kind === 'forward' }" @click="switchKind('forward')">
        属性 → 形
      </button>
      <span class="mq-pool">题源 {{ poolSize }} 形</span>
    </div>

    <div v-if="question" class="mq-card">
      <p class="mq-prompt">{{ question.prompt }}</p>
      <p v-if="question.hint" class="mq-hint">{{ question.hint }}</p>

      <ul class="mq-options">
        <li v-for="(opt, i) in question.options" :key="opt + i">
          <button
            type="button"
            class="mq-opt"
            :class="{
              chosen: result?.chosenIndex === i,
              right: answered && i === question.correctIndex,
              wrong: answered && result?.chosenIndex === i && i !== question.correctIndex,
            }"
            :disabled="answered"
            @click="onChoose(i)"
          >
            {{ opt }}
          </button>
        </li>
      </ul>

      <p v-if="answered && result" class="mq-verdict" :class="result.correct ? 'ok' : 'no'">
        {{ result.correct ? '✓ 对了' : '✗ 再想想' }}
        <span v-if="!result.isNewForm" class="mq-note">（已计入该形的 SM-2 复习）</span>
        <span v-else class="mq-note">（该形未在牌组，不计入 SM-2）</span>
      </p>

      <button type="button" class="mq-next" @click="onNext">下一题</button>
    </div>

    <p v-else class="mq-empty">词库里还没有可测验的形态</p>
  </section>
</template>

<style scoped>
.morph-quiz {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.85rem;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-card, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
}

.mq-head h3 {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-primary, #e8e0d8);
}

.mq-sub {
  margin: 0.2rem 0 0;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

.mq-kinds {
  display: flex;
  gap: 0.35rem;
  align-items: center;
}

.mq-kinds button {
  padding: 0.22rem 0.55rem;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.75));
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
  border-radius: var(--hf-r-xs);
}

.mq-kinds button.active {
  color: var(--text-primary, #e8e0d8);
  border-color: var(--accent, #d4a574);
  background: var(--accent-soft, rgba(var(--accent-rgb), 0.12));
}

.mq-pool {
  margin-left: auto;
  font-size: 0.7rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
}

.mq-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.mq-prompt {
  margin: 0;
  font-size: 0.88rem;
  color: var(--text-primary, #e8e0d8);
}

.mq-hint {
  margin: 0;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mq-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mq-opt {
  width: 100%;
  padding: 0.35rem 0.5rem;
  font-size: 0.8rem;
  color: var(--text-primary, #e8e0d8);
  text-align: left;
  cursor: pointer;
  background: var(--bg-card, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.09));
  border-radius: var(--hf-r-xs);
}

.mq-opt:disabled {
  cursor: default;
}

.mq-opt.right {
  border-color: #7fae8e;
  background: rgba(127, 174, 142, 0.14);
}

.mq-opt.wrong {
  border-color: #b5715a;
  background: rgba(181, 113, 90, 0.14);
}

.mq-opt.chosen {
  outline: 1px solid var(--accent, #d4a574);
}

.mq-verdict {
  margin: 0;
  font-size: 0.8rem;
}

.mq-verdict.ok {
  color: #7fae8e;
}

.mq-verdict.no {
  color: #b5715a;
}

.mq-note {
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mq-next {
  align-self: flex-start;
  padding: 0.28rem 0.7rem;
  font-size: 0.78rem;
  color: var(--text-primary, #e8e0d8);
  cursor: pointer;
  background: var(--accent-soft, rgba(var(--accent-rgb), 0.12));
  border: 1px solid var(--accent, #d4a574);
  border-radius: var(--hf-r-xs);
}

.mq-empty {
  margin: 0;
  padding: 0.8rem 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
  text-align: center;
}

@media (max-width: 639px) {
  .mq-options {
    grid-template-columns: 1fr;
  }
}
</style>