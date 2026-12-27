<template>
  <section class="fc-panel" aria-label="间隔复习">
    <div class="hf-panel-head fc-panel-head">
      <span class="hf-panel-title fc-panel-title">🃏 间隔复习</span>
      <button
        type="button"
        class="fc-algo-toggle"
        :aria-pressed="algorithm === 'fsrs'"
        :title="algorithm === 'fsrs' ? '当前 FSRS 调度，点击切回 SM-2' : '当前 SM-2 调度，点击启用 FSRS'"
        @click="toggleAlgorithm"
      >{{ algorithm === 'fsrs' ? 'FSRS' : 'SM-2' }} ⚙</button>
    </div>
    <!-- 概览 -->
    <div class="fc-block">
      <span class="fc-block-label">复习概览</span>
      <div class="fc-stats">
        <div class="fc-stat">
          <span class="fc-stat-num">{{ stats.total }}</span>
          <span class="fc-stat-label">卡片</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-num">{{ stats.due }}</span>
          <span class="fc-stat-label">待复习</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-num">{{ stats.newCards }}</span>
          <span class="fc-stat-label">新卡</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-num" data-test="fc-hard-count">{{ hardCount }}</span>
          <span class="fc-stat-label">困难卡</span>
        </div>
      </div>
      <p class="fc-easiness">平均易度因子 {{ stats.avgEasiness.toFixed(2) }}</p>
      <div v-if="forecast.some(d => d.due > 0)" class="fc-forecast" aria-label="未来 7 天复习负载">
        <span class="fc-forecast-title">未来 7 天到期</span>
        <div class="fc-forecast-bars">
          <div
            v-for="d in forecast"
            :key="d.dateKey"
            class="fc-forecast-col"
            :title="`${d.dateKey} · ${d.due} 张`"
          >
            <span class="fc-forecast-num">{{ d.due || '' }}</span>
            <span class="fc-forecast-bar" :style="{ height: forecastBarHeight(d.due) + 'px' }"></span>
            <span class="fc-forecast-label">{{ d.label }}</span>
          </div>
        </div>
      </div>
    </div>
    <!-- 添加卡片 -->
    <div class="fc-block">
      <span class="fc-block-label">添加卡片</span>
      <input v-model="form.front" class="fc-input" placeholder="正面（问题/提示）" />
      <input v-model="form.back" class="fc-input" placeholder="背面（答案/要点）" />
      <div class="fc-row">
        <input v-model="form.deck" class="fc-input" placeholder="牌组（默认）" />
        <input v-model="form.tags" class="fc-input" placeholder="标签，逗号分隔" />
      </div>
      <button class="hf-btn hf-btn--primary" :disabled="!form.front.trim() || !form.back.trim()" @click="doAdd">添加</button>
    </div>
    <!-- 多模式练习（对标 Quizlet / 多邻国「多种回顾模式交替」） -->
    <div class="fc-block fc-practice">
      <span class="fc-block-label">多模式练习</span>
      <div class="fc-mode-bar" role="tablist" aria-label="练习模式">
        <button
          v-for="m in FLASHCARD_STUDY_MODES"
          :key="m.id"
          type="button"
          role="tab"
          class="fc-mode-chip"
          :class="{ active: practiceMode === m.id }"
          :aria-selected="practiceMode === m.id"
          :title="m.hint"
          :disabled="practiceActive"
          @click="selectMode(m.id)"
        >{{ m.label }}</button>
      </div>
      <p class="fc-mode-hint">{{ currentModeHint }}</p>
      <label class="fc-hard-toggle" v-if="!practiceActive">
        <input
          type="checkbox"
          data-test="fc-hard-only"
          :checked="hardOnly"
          @change="hardOnly = ($event.target as HTMLInputElement).checked"
        />
        <span>只看困难卡（{{ hardCount }} 张 · 答错累计 ≥2 次）</span>
      </label>

      <!-- 未开始：入口 -->
      <template v-if="!practiceActive">
        <button
          type="button"
          class="hf-btn hf-btn--primary fc-start-btn"
          :disabled="!practicePool.length || !practiceReady"
          @click="startPractice"
        >开始{{ currentModeLabel }}练习</button>
        <p v-if="!practicePool.length" class="fc-empty">暂无可练习的卡片，先添加或等待到期的卡片。</p>
        <p v-else-if="!practiceReady" class="fc-empty">{{ practiceNotReadyHint }}</p>
      </template>

      <!-- 练习中 -->
      <div v-else class="fc-practice-stage">
        <template v-if="!practiceDone && practiceMode !== 'match'">
          <div v-if="practiceMode !== 'paper'" class="fc-progress">
            <span class="fc-progress-text">{{ practiceIndex + 1 }} / {{ practiceTotal }}</span>
            <span class="fc-progress-stat">✓ {{ practiceRight }} · ✗ {{ practiceWrong }}</span>
            <button type="button" class="fc-exit-btn" @click="exitPractice">退出</button>
          </div>

          <!-- 翻转卡：3D 翻转 + 四档自评 -->
          <template v-if="practiceMode === 'flip'">
            <div class="fc-flip-scene" :class="{ flipped: flipRevealed }">
              <div class="fc-flip-card">
                <div class="fc-flip-face fc-flip-front">{{ currentCard?.front }}</div>
                <div class="fc-flip-face fc-flip-back">{{ currentCard?.back }}</div>
              </div>
            </div>
            <div class="fc-flip-actions">
              <button v-if="!flipRevealed" type="button" class="hf-btn fc-btn fc-btn-good" @click="flipRevealed = true">显示答案</button>
              <template v-else>
                <button type="button" class="hf-btn fc-btn fc-btn-again" @click="answerFlip(0)">重来</button>
                <button type="button" class="hf-btn fc-btn fc-btn-hard" @click="answerFlip(3)">困难</button>
                <button type="button" class="hf-btn fc-btn fc-btn-good" @click="answerFlip(4)">良好</button>
                <button type="button" class="hf-btn fc-btn fc-btn-easy" @click="answerFlip(5)">简单</button>
              </template>
            </div>
          </template>

          <!-- 选择题 -->
          <template v-else-if="practiceMode === 'choice'">
            <p class="fc-question-prompt">{{ choiceQuestion?.prompt }}</p>
            <div class="fc-choice-list">
              <button
                v-for="(opt, idx) in choiceQuestion?.options || []"
                :key="idx"
                type="button"
                class="fc-choice-btn"
                :class="choiceClass(idx)"
                :disabled="choicePicked !== null"
                @click="answerChoice(idx)"
              >{{ opt }}</button>
            </div>
            <p v-if="choicePicked !== null" class="fc-answer-feedback" :class="choicePicked === choiceQuestion?.correctIndex ? 'ok' : 'bad'">
              {{ choicePicked === choiceQuestion?.correctIndex ? '✓ 答对了' : '✗ 正确答案：' + (choiceQuestion?.options[choiceQuestion.correctIndex] ?? '') }}
              <button type="button" class="hf-btn fc-btn fc-next-btn" @click="nextPractice">下一题</button>
            </p>
          </template>

          <!-- 默写 -->
          <template v-else-if="practiceMode === 'spell'">
            <p class="fc-question-prompt">{{ currentCard?.front }}</p>
            <input
              v-model="spellInput"
              class="fc-input fc-spell-input"
              placeholder="输入背面答案"
              :disabled="spellJudged !== null"
              @keyup.enter="answerSpell"
            />
            <button v-if="spellJudged === null" type="button" class="hf-btn fc-btn fc-btn-primary" :disabled="!spellInput.trim()" @click="answerSpell">提交</button>
            <p v-else class="fc-answer-feedback" :class="spellJudged ? 'ok' : 'bad'">
              {{ spellJudged ? '✓ 默写正确' : '✗ 正确答案：' + (currentCard?.back ?? '') }}
              <button type="button" class="hf-btn fc-btn fc-next-btn" @click="nextPractice">下一张</button>
            </p>
          </template>

          <!-- 听写（本地 TTS 朗读答案） -->
          <template v-else-if="practiceMode === 'dictation'">
            <p class="fc-question-prompt">听写：点击朗读，输入你听到的内容</p>
            <button type="button" class="hf-btn fc-btn fc-btn-primary" :disabled="!ttsSupported" @click="speakBack">🔊 朗读</button>
            <p v-if="!ttsSupported" class="fc-empty">当前环境不支持本地语音朗读，可改用「默写」模式。</p>
            <input
              v-model="spellInput"
              class="fc-input fc-spell-input"
              placeholder="输入听到的答案"
              :disabled="spellJudged !== null"
              @keyup.enter="answerDictation"
            />
            <button v-if="spellJudged === null" type="button" class="hf-btn fc-btn fc-btn-primary" :disabled="!spellInput.trim()" @click="answerDictation">提交</button>
            <p v-else class="fc-answer-feedback" :class="spellJudged ? 'ok' : 'bad'">
              {{ spellJudged ? '✓ 听写正确' : '✗ 正确答案：' + (currentCard?.back ?? '') }}
              <button type="button" class="hf-btn fc-btn fc-next-btn" @click="nextPractice">下一张</button>
            </p>
          </template>

          <!-- 测验卷（Quizlet 测试卷自动生成 · 选择 / 判断 / 默写混排，单卷 ≤20 题） -->
          <template v-else-if="practiceMode === 'paper'">
            <div class="fc-progress">
              <span class="fc-progress-text">第 {{ paperIndex + 1 }} / {{ paperTotal }} 题</span>
              <span class="fc-progress-stat">{{ paperKindLabel }}</span>
              <button type="button" class="fc-exit-btn" @click="exitPractice">退出</button>
            </div>
            <p class="fc-question-prompt">{{ currentPaperQuestion?.prompt }}</p>
            <template v-if="currentPaperQuestion?.kind === 'spell'">
              <input
                v-model="paperSpellInput"
                class="fc-input fc-spell-input"
                placeholder="输入答案"
                :disabled="paperJudged !== null"
                @keyup.enter="submitPaperSpell"
              />
              <button v-if="paperJudged === null" type="button" class="hf-btn fc-btn fc-btn-primary" :disabled="!paperSpellInput.trim()" @click="submitPaperSpell">提交</button>
            </template>
            <div v-else class="fc-choice-list">
              <button
                v-for="(opt, idx) in currentPaperQuestion?.options || []"
                :key="idx"
                type="button"
                class="fc-choice-btn"
                :class="paperOptionClass(idx)"
                :disabled="paperJudged !== null"
                @click="pickPaperOption(idx)"
              >{{ opt }}</button>
            </div>
            <p v-if="paperJudged !== null" class="fc-answer-feedback" :class="paperJudged ? 'ok' : 'bad'">
              {{ paperJudged ? '✓ 答对了' : '✗ ' + paperFeedbackText }}
              <button type="button" class="hf-btn fc-btn fc-next-btn" @click="nextPaperQuestion">
                {{ paperIndex + 1 >= paperTotal ? '查看结果' : '下一题' }}
              </button>
            </p>
          </template>
        </template>

        <!-- 配对 -->
        <template v-else-if="!practiceDone">
          <div class="fc-progress">
            <span class="fc-progress-text">已配对 {{ matchMatched.size }} / {{ matchPairs.length }}</span>
            <button type="button" class="fc-exit-btn" @click="exitPractice">退出</button>
          </div>
          <div v-if="matchDone" class="fc-answer-feedback ok">
            ✓ 配对完成
            <button type="button" class="hf-btn fc-btn fc-next-btn" @click="finishPractice">查看结果</button>
          </div>
          <div v-else class="fc-match-grid">
            <div class="fc-match-col">
              <button
                v-for="p in matchPairs"
                :key="'l-' + p.id"
                type="button"
                class="fc-match-btn"
                :class="{ selected: matchLeft === p.id, matched: matchMatched.has(p.id) }"
                :disabled="matchMatched.has(p.id)"
                @click="pickLeft(p.id)"
              >{{ p.front }}</button>
            </div>
            <div class="fc-match-col">
              <button
                v-for="p in matchRightOrder"
                :key="'r-' + p.id"
                type="button"
                class="fc-match-btn"
                :class="{ selected: matchLeft === p.id && matchWrongId === p.id, matched: matchMatched.has(p.id) }"
                :disabled="matchMatched.has(p.id)"
                @click="pickRight(p.id)"
              >{{ p.back }}</button>
            </div>
          </div>
        </template>

        <!-- 结算 -->
        <div v-if="practiceDone" class="fc-summary">
          <p class="fc-summary-title">练习完成 · 正确率 {{ practiceAccuracy }}%</p>
          <p class="fc-summary-sub">答对 {{ practiceRight }} 张，答错 {{ practiceWrong }} 张（已写入 SM-2 调度）</p>
          <button type="button" class="hf-btn fc-btn fc-btn-primary" @click="exitPractice">返回</button>
        </div>
      </div>
    </div>
    <!-- 待复习 -->
    <div v-if="due.length" class="fc-block">
      <span class="fc-block-label">待复习（{{ due.length }}）</span>
      <div v-for="card in due" :key="card.id" class="fc-card">
        <div class="fc-card-front">{{ card.front }}</div>
        <div v-if="revealed === card.id" class="fc-card-back">{{ card.back }}</div>
        <div v-else class="fc-card-hint">点击下方评分后显示答案</div>
        <div class="fc-card-actions">
          <button class="hf-btn fc-btn-again" @click="reveal(card.id); review(card.id, 0)">重来</button>
          <button class="hf-btn fc-btn-hard" @click="reveal(card.id); review(card.id, 3)">困难</button>
          <button class="hf-btn fc-btn-good" @click="reveal(card.id); review(card.id, 4)">良好</button>
          <button class="hf-btn fc-btn-easy" @click="reveal(card.id); review(card.id, 5)">简单</button>
        </div>
      </div>
    </div>
    <div v-else-if="stats.total" class="fc-block">
      <span class="fc-block-label">待复习</span>
      <p class="fc-empty">🎉 当前没有到期的卡片</p>
    </div>
    <!-- 牌组与卡片管理 -->
    <div v-if="deckList.length" class="fc-block">
      <span class="fc-block-label">牌组与卡片</span>
      <div class="fc-decks">
        <button
          v-for="d in deckList"
          :key="d"
          class="fc-deck-chip"
          :class="{ active: deckFilter === d }"
          @click="deckFilter = d"
        >{{ d }}<span class="fc-deck-count">{{ cardsInDeck(d).length }}</span></button>
      </div>
      <div v-if="visibleCards.length" class="fc-manage-list">
        <div v-for="c in visibleCards" :key="c.id" class="fc-manage-item">
          <div class="fc-manage-text">
            <span class="fc-manage-front">{{ c.front }}</span>
            <span class="fc-manage-back">{{ c.back }}</span>
          </div>
          <span class="fc-manage-meta">
            <span class="fc-manage-deck">{{ c.deck }}</span>
            <span class="fc-manage-interval">{{ c.sm2.interval }}天</span>
          </span>
          <button class="fc-del-btn" @click="removeCard(c.id)" title="删除"><UiIcon name="close" /></button>
        </div>
      </div>
      <p v-else class="fc-empty">还没有卡片，添加一张吧。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onBeforeUnmount, reactive, ref, withDefaults } from 'vue'
import {
  useFlashcards,
  getSrsAlgorithm,
  setSrsAlgorithm,
  type SrsAlgorithm,
} from '../modules/knowledge/spaced-repetition'
import type { Flashcard, Sm2Quality } from '../modules/knowledge/spaced-repetition'
import {
  FLASHCARD_STUDY_MODES,
  QUIZ_PAPER_MAX_QUESTIONS,
  buildChoiceQuestion,
  buildMatchBoard,
  buildQuizPaper,
  checkSpelling,
  gradeQuizAnswer,
  gradeQuizPaper,
  qualityForPracticeMode,
  shuffleWith,
  type ChoiceQuestion,
  type FlashcardStudyMode,
  type MatchPair,
  type QuizPaperQuestion,
  type QuizPaperResult,
} from '../modules/knowledge/flashcard-modes'
import { buildReviewForecast } from '../modules/knowledge/review-forecast'
import { buildHardCards, hardCardStats } from '../modules/knowledge/hard-cards'

const flashcards = useFlashcards()
/** 困难卡视图默认关（P1-5：一键只复习反复答错的卡） */
const hardOnly = ref(false)

/** 调度算法：默认 SM-2（零行为变化）；用户显式切换 FSRS 可更少复习次数 */
const algorithm = ref<SrsAlgorithm>(getSrsAlgorithm())
function toggleAlgorithm() {
  const next: SrsAlgorithm = algorithm.value === 'fsrs' ? 'sm2' : 'fsrs'
  setSrsAlgorithm(next)
  algorithm.value = next
}

/**
 * 初始牌组筛选（OCTA 对标候选 C：跨房间接线用）。
 * 默认 '全部' = 改造前行为完全不变（向后兼容）；传牌组名则进房即锁定该牌组，
 * 但用户仍可点击 chip 切到其它牌组。
 */
const props = withDefaults(defineProps<{ initialDeck?: string }>(), { initialDeck: '全部' })

// 模块 API 每次从 storage 读取，非响应式；用版本号触发 computed 重算
const version = ref(0)
function bump() {
  version.value++
}

const stats = computed(() => {
  void version.value
  return flashcards.stats()
})
const due = computed(() => {
  void version.value
  return flashcards.dueCards()
})
const deckList = computed(() => {
  void version.value
  return ['全部', ...flashcards.decks()]
})
// 卡片管理（并入自 FlashcardPanel）：牌组筛选 + 卡片列表删除
const deckFilter = ref(props.initialDeck)
const allCards = computed<Flashcard[]>(() => {
  void version.value
  return flashcards.load()
})
const hardCount = computed(() => hardCardStats(allCards.value).hard)
const visibleCards = computed<Flashcard[]>(() =>
  deckFilter.value === '全部'
    ? allCards.value
    : allCards.value.filter(c => c.deck === deckFilter.value),
)
// 未来 7 天到期预测（对标无痛单词「遗忘曲线可视化」）
const forecast = computed(() => {
  void version.value
  return buildReviewForecast(allCards.value, 7)
})
const forecastMax = computed(() => Math.max(1, ...forecast.value.map(d => d.due)))
function forecastBarHeight(n: number): number {
  return Math.round((n / forecastMax.value) * 26) + 2
}
function cardsInDeck(deck: string) {
  return deck === '全部' ? allCards.value : allCards.value.filter(c => c.deck === deck)
}
function removeCard(id: string) {
  flashcards.remove(id)
  bump()
}

const form = reactive({ front: '', back: '', deck: '默认', tags: '' })
const revealed = ref('')

function doAdd() {
  const tags = form.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean)
  flashcards.add(form.front, form.back, form.deck.trim() || '默认', tags)
  form.front = ''
  form.back = ''
  form.tags = ''
  bump()
}

function reveal(id: string) {
  revealed.value = id
}

function review(cardId: string, q: Sm2Quality) {
  flashcards.review(cardId, q)
  bump()
}

// ============================================================
// 多模式练习（对标 Quizlet / 多邻国「多种回顾模式交替」）
// 机制：本地出题 → 判分 → 映射 SM-2 质量分 → 复用既有调度。
// ============================================================
const practiceMode = ref<FlashcardStudyMode>('flip')
const practiceActive = ref(false)
const practiceDone = ref(false)
const practiceCards = ref<Flashcard[]>([])
const practiceChoiceQueue = ref<ChoiceQuestion[]>([])
const practiceIndex = ref(0)
const practiceRight = ref(0)
const practiceWrong = ref(0)

const flipRevealed = ref(false)
const choiceQuestion = ref<ChoiceQuestion | null>(null)
const choicePicked = ref<number | null>(null)
const spellInput = ref('')
const spellJudged = ref<boolean | null>(null)

const matchPairs = ref<MatchPair[]>([])
const matchMatched = ref<Set<string>>(new Set())
const matchLeft = ref('')
const matchWrongId = ref('')
const matchRightOrder = ref<MatchPair[]>([])

// 测验卷（Quizlet 测试卷自动生成 + 无痛单词「少量多次」≤20 题）
const paperQuestions = ref<QuizPaperQuestion[]>([])
const paperIndex = ref(0)
const paperPicked = ref<number | null>(null)
const paperSpellInput = ref('')
const paperJudged = ref<boolean | null>(null)
const paperAnswers = ref<Record<string, number | string>>({})
const paperResult = ref<QuizPaperResult | null>(null)
const currentPaperQuestion = computed<QuizPaperQuestion | null>(
  () => paperQuestions.value[paperIndex.value] ?? null,
)
const paperTotal = computed(() => paperQuestions.value.length)
const paperKindLabel = computed(() => {
  switch (currentPaperQuestion.value?.kind) {
    case 'choice':
      return '选择题'
    case 'judge':
      return '判断题'
    case 'spell':
      return '默写题'
    default:
      return ''
  }
})
const paperFeedbackText = computed(() => {
  const q = currentPaperQuestion.value
  if (!q) return ''
  if (q.kind === 'spell') return '正确答案：' + (q.expected ?? '')
  return '正确答案：' + (q.options[q.correctIndex] ?? '')
})

const currentModeMeta = computed(
  () => FLASHCARD_STUDY_MODES.find(m => m.id === practiceMode.value) ?? FLASHCARD_STUDY_MODES[0],
)
const currentModeLabel = computed(() => currentModeMeta.value.label)
const currentModeHint = computed(() => currentModeMeta.value.hint)
const ttsSupported = computed(
  () =>
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined',
)
const practicePool = computed<Flashcard[]>(() => {
  const dueInDeck =
    deckFilter.value === '全部'
      ? due.value
      : due.value.filter(c => c.deck === deckFilter.value)
  const pool = dueInDeck.length ? dueInDeck : visibleCards.value
  return hardOnly.value ? buildHardCards(pool) : pool
})
const practiceTotal = computed(() => practiceCards.value.length)
const currentCard = computed<Flashcard | null>(() => practiceCards.value[practiceIndex.value] ?? null)
const practiceAccuracy = computed(() => {
  const total = practiceRight.value + practiceWrong.value
  return total ? Math.round((practiceRight.value / total) * 100) : 0
})
const matchDone = computed(
  () => matchPairs.value.length > 0 && matchMatched.value.size >= matchPairs.value.length,
)
const practiceReady = computed(() => {
  if (practiceMode.value === 'match') return buildMatchBoard(practicePool.value, 6).length > 0
  if (practiceMode.value === 'choice')
    return practicePool.value.some(c => buildChoiceQuestion(c, practicePool.value) !== null)
  return practicePool.value.length > 0
})
const practiceNotReadyHint = computed(() => {
  if (practiceMode.value === 'match') return '配对模式至少需要 2 张正反面不重复的卡片。'
  if (practiceMode.value === 'choice') return '选择题模式至少需要 2 张背面不同的卡片。'
  return ''
})

function selectMode(id: FlashcardStudyMode) {
  if (practiceActive.value) return
  practiceMode.value = id
  practiceDone.value = false
}

function resetQuestionState() {
  flipRevealed.value = false
  spellInput.value = ''
  spellJudged.value = null
  choicePicked.value = null
  if (practiceMode.value === 'choice') {
    choiceQuestion.value = practiceChoiceQueue.value[practiceIndex.value] ?? null
  }
}

function startPractice() {
  const pool = practicePool.value
  if (!pool.length) return
  practiceIndex.value = 0
  practiceRight.value = 0
  practiceWrong.value = 0
  practiceDone.value = false
  practiceCards.value = []
  practiceChoiceQueue.value = []
  choiceQuestion.value = null
  matchMatched.value = new Set()
  matchLeft.value = ''
  matchWrongId.value = ''

  if (practiceMode.value === 'paper') {
    const qs = buildQuizPaper(pool, { maxQuestions: QUIZ_PAPER_MAX_QUESTIONS })
    if (!qs.length) return
    paperQuestions.value = qs
    paperAnswers.value = {}
    paperResult.value = null
    paperIndex.value = 0
    paperPicked.value = null
    paperSpellInput.value = ''
    paperJudged.value = null
    practiceActive.value = true
    return
  }

  if (practiceMode.value === 'match') {
    const pairs = buildMatchBoard(pool, 6)
    if (!pairs.length) return
    matchPairs.value = pairs
    matchRightOrder.value = shuffleWith(pairs)
    practiceCards.value = pairs
      .map(p => pool.find(c => c.id === p.id))
      .filter((c): c is Flashcard => !!c)
    resetQuestionState()
    practiceActive.value = true
    return
  }

  if (practiceMode.value === 'choice') {
    const qs = pool
      .map(c => buildChoiceQuestion(c, pool))
      .filter((q): q is ChoiceQuestion => q !== null)
    if (!qs.length) return
    practiceChoiceQueue.value = qs
    practiceCards.value = qs
      .map(q => pool.find(c => c.id === q.cardId))
      .filter((c): c is Flashcard => !!c)
    resetQuestionState()
    practiceActive.value = true
    return
  }

  practiceCards.value = [...pool]
  resetQuestionState()
  practiceActive.value = true
}

function applyPracticeResult(cardId: string, correct: boolean) {
  const q = qualityForPracticeMode(
    practiceMode.value === 'flip' ? 'choice' : practiceMode.value,
    correct,
  )
  flashcards.review(cardId, q)
  if (correct) practiceRight.value += 1
  else practiceWrong.value += 1
  bump()
}

function answerFlip(q: Sm2Quality) {
  const c = currentCard.value
  if (!c) return
  flashcards.review(c.id, q)
  if (q >= 3) practiceRight.value += 1
  else practiceWrong.value += 1
  bump()
  advancePractice()
}

function answerChoice(idx: number) {
  if (choicePicked.value !== null || !choiceQuestion.value) return
  choicePicked.value = idx
  applyPracticeResult(choiceQuestion.value.cardId, idx === choiceQuestion.value.correctIndex)
}

function choiceClass(idx: number): string {
  if (choicePicked.value === null) return ''
  if (idx === choiceQuestion.value?.correctIndex) return 'correct'
  if (idx === choicePicked.value) return 'wrong'
  return ''
}

function nextPractice() {
  advancePractice()
}

function advancePractice() {
  if (practiceIndex.value + 1 >= practiceCards.value.length) {
    finishPractice()
    return
  }
  practiceIndex.value += 1
  resetQuestionState()
}

function answerSpell() {
  const c = currentCard.value
  if (!c || spellJudged.value !== null) return
  const judged = checkSpelling(c, spellInput.value)
  spellJudged.value = judged.correct
  applyPracticeResult(c.id, judged.correct)
}

function answerDictation() {
  answerSpell()
}

function pickPaperOption(idx: number) {
  const q = currentPaperQuestion.value
  if (!q || paperJudged.value !== null || q.kind === 'spell') return
  paperPicked.value = idx
  paperAnswers.value = { ...paperAnswers.value, [q.id]: idx }
  paperJudged.value = gradeQuizAnswer(q, idx)
}

function paperOptionClass(idx: number): string {
  const q = currentPaperQuestion.value
  if (paperJudged.value === null || !q) return ''
  if (idx === q.correctIndex) return 'correct'
  if (idx === paperPicked.value) return 'wrong'
  return ''
}

function submitPaperSpell() {
  const q = currentPaperQuestion.value
  if (!q || paperJudged.value !== null || q.kind !== 'spell') return
  paperAnswers.value = { ...paperAnswers.value, [q.id]: paperSpellInput.value }
  paperJudged.value = gradeQuizAnswer(q, paperSpellInput.value)
}

function nextPaperQuestion() {
  if (paperIndex.value + 1 >= paperQuestions.value.length) {
    finishPaper()
    return
  }
  paperIndex.value += 1
  paperPicked.value = null
  paperSpellInput.value = ''
  paperJudged.value = null
}

function finishPaper() {
  const result = gradeQuizPaper(paperQuestions.value, paperAnswers.value)
  paperResult.value = result
  for (const q of paperQuestions.value) {
    const ok = result.byCard[q.cardId] ?? false
    flashcards.review(q.cardId, ok ? 4 : 0)
    if (ok) practiceRight.value += 1
    else practiceWrong.value += 1
  }
  bump()
  practiceDone.value = true
}

function speakBack() {
  if (!ttsSupported.value || !currentCard.value) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(currentCard.value.back)
    u.lang = /[\u4e00-\u9fa5]/.test(currentCard.value.back) ? 'zh-CN' : 'en-US'
    window.speechSynthesis.speak(u)
  } catch {
    /* 环境不支持时静默，UI 已给降级提示 */
  }
}

function finishPractice() {
  if (practiceMode.value === 'match' && !practiceDone.value) {
    for (const p of matchPairs.value) {
      if (matchMatched.value.has(p.id)) {
        flashcards.review(p.id, 4)
        practiceRight.value += 1
      } else {
        practiceWrong.value += 1
      }
    }
    bump()
  }
  practiceDone.value = true
}

function pickLeft(id: string) {
  if (matchMatched.value.has(id)) return
  matchLeft.value = id
  matchWrongId.value = ''
}

function pickRight(id: string) {
  if (matchMatched.value.has(id) || !matchLeft.value) return
  if (matchLeft.value === id) {
    const next = new Set(matchMatched.value)
    next.add(id)
    matchMatched.value = next
    matchLeft.value = ''
    matchWrongId.value = ''
  } else {
    matchWrongId.value = id
  }
}

function exitPractice() {
  practiceActive.value = false
  practiceDone.value = false
  practiceIndex.value = 0
  practiceRight.value = 0
  practiceWrong.value = 0
  practiceCards.value = []
  practiceChoiceQueue.value = []
  choiceQuestion.value = null
  choicePicked.value = null
  spellInput.value = ''
  spellJudged.value = null
  flipRevealed.value = false
  matchPairs.value = []
  matchMatched.value = new Set()
  matchLeft.value = ''
  matchWrongId.value = ''
  matchRightOrder.value = []
  paperQuestions.value = []
  paperIndex.value = 0
  paperPicked.value = null
  paperSpellInput.value = ''
  paperJudged.value = null
  paperAnswers.value = {}
  paperResult.value = null
  if (ttsSupported.value) window.speechSynthesis.cancel()
}

onBeforeUnmount(() => {
  if (ttsSupported.value) window.speechSynthesis.cancel()
})
</script>

<style scoped>
.fc-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.fc-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.fc-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fc-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
/* 调度算法切换：默认 SM-2，用户可显式启用 FSRS（宪法第2条超级自定义） */
.fc-algo-toggle {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, rgba(var(--hf-ink-warm-232-228-216-rgb), 0.72));
  background: rgba(var(--accent-rgb, 180, 160, 120), 0.12);
  border: 1px solid rgba(var(--accent-rgb, 180, 160, 120), 0.28);
  border-radius: var(--hf-radius-sm, 6px);
  padding: 2px 10px;
  cursor: pointer;
  transition: background 160ms var(--hf-ease-base, ease);
}
.fc-algo-toggle:hover { background: rgba(var(--accent-rgb, 180, 160, 120), 0.2); }
.fc-algo-toggle[aria-pressed="true"] {
  background: rgba(var(--accent-rgb, 180, 160, 120), 0.24);
  border-color: rgba(var(--accent-rgb, 180, 160, 120), 0.5);
}
.fc-algo-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
[data-bg="light"] .fc-algo-toggle { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
.fc-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.fc-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.fc-stats {
  display: flex;
  gap: var(--hf-s-xl);
}
.fc-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.fc-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.fc-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.fc-easiness {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-top: var(--hf-s-sm);
}
.fc-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
  margin-bottom: var(--hf-s-sm);
}
.fc-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.fc-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.fc-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.fc-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.fc-btn-again {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.28);
}
.fc-btn-hard {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.28);
}
.fc-btn-good {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.fc-btn-easy {
  background: rgba(var(--accent-rgb), .3);
}
.fc-card {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.15);
}
.fc-card:last-child {
  border-bottom: none;
}
.fc-card-front {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fc-card-back {
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
  margin-top: var(--hf-s-xs);
}
.fc-card-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.35);
  margin-top: var(--hf-s-xs);
}
.fc-card-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.fc-empty {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.fc-decks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.fc-deck-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(139, 155, 122, 0.15);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  border: 1px solid transparent;
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-sm);
}
.fc-deck-chip:hover {
  background: rgba(139, 155, 122, 0.22);
}
.fc-deck-chip.active {
  background: rgba(139, 155, 122, 0.3);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  border-color: rgba(139, 155, 122, 0.5);
}
.fc-deck-count {
  font-size: var(--hf-f-micro);
  opacity: 1;
}
.fc-manage-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.fc-manage-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.14);
  background: rgba(10, 12, 10, 0.35);
}
.fc-manage-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.fc-manage-front {
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fc-manage-back {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fc-manage-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}
.fc-manage-deck {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(139, 155, 122, 0.15);
}
.fc-manage-interval {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.fc-del-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.fc-del-btn:hover {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18);
  color: var(--danger);
}

/* W2 A4 第76批：.fc-panel-sub 暖墨 α0.55 压浅底中灰卡 rgb(166,166,162) 仅 2.26:1。
   浅底把暖墨提到不透明（rgb(59,55,43)）⇒ 4.87:1；深底 base 不动（值守恒）。
   本组件在 knowledge / morphology 两路由共用，修一次两路由同达标。 */
[data-bg="light"] .fc-panel-sub { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }

/* W2 knowledge：暖墨 α0.5~0.6 压浅底中灰卡 rgb(211,211,208) 仅 2.46~3.05:1；浅底提到不透明深墨。
   浅绿 #c9d6b8 大数字压同底仅 1.01:1（need=3）⇒ 浅底改深绿 #1f6b42。
   .fc-deck-count 在 active 徽标内继承浅色 #e8e4d8 且自身 opacity:0.6（opTotal<1 换色无效）⇒ 浅底深墨并取消稀释。 */
[data-bg="light"] .fc-block-label,
[data-bg="light"] .fc-stat-label,
[data-bg="light"] .fc-easiness,
[data-bg="light"] .fc-empty { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-stat-num { color: #1f6b42; }
[data-bg="light"] .fc-deck-count { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.85); opacity: 1; }

/* ============================================================
   多模式练习（Quizlet / 多邻国对齐）
   ============================================================ */
.fc-mode-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.fc-mode-chip {
  min-height: 44px;
  padding: 0 var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(139, 155, 122, 0.28);
  background: rgba(139, 155, 122, 0.12);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.82);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.fc-mode-chip:hover:not(:disabled) {
  background: rgba(139, 155, 122, 0.22);
}
.fc-mode-chip.active {
  background: rgba(var(--accent-rgb, 180, 160, 120), 0.24);
  border-color: rgba(var(--accent-rgb, 180, 160, 120), 0.55);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fc-mode-chip:disabled { opacity: 0.55; cursor: default; }
.fc-mode-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.fc-mode-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin: 0 0 var(--hf-s-sm);
}
.fc-hard-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  cursor: pointer;
}
.fc-hard-toggle input { accent-color: rgb(var(--accent-rgb)); }
.fc-start-btn { min-height: 44px; }
.fc-progress {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.8);
}
.fc-progress-stat { margin-left: auto; }
.fc-exit-btn {
  min-height: 44px;
  padding: 0 var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.28);
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.fc-flip-scene {
  perspective: 1200px;
  min-height: 120px;
  margin-bottom: var(--hf-s-sm);
}
.fc-flip-card {
  position: relative;
  width: 100%;
  min-height: 120px;
  transform-style: preserve-3d;
  transition: transform 420ms var(--hf-ease-base, ease);
}
.fc-flip-scene.flipped .fc-flip-card { transform: rotateY(180deg); }
.fc-flip-face {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(139, 155, 122, 0.28);
  background: rgba(10, 14, 10, 0.55);
  font-size: var(--hf-f-base);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  backface-visibility: hidden;
  text-align: center;
}
.fc-flip-back {
  transform: rotateY(180deg);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.fc-flip-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.fc-flip-actions .fc-btn { min-height: 44px; }
.fc-question-prompt {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  margin: 0 0 var(--hf-s-sm);
}
.fc-choice-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.fc-choice-btn {
  min-height: 44px;
  text-align: left;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.28);
  background: rgba(10, 12, 10, 0.4);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}
.fc-choice-btn.correct {
  border-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.28);
}
.fc-choice-btn.wrong {
  border-color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.24);
}
.fc-spell-input { min-height: 44px; }
.fc-answer-feedback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  margin: var(--hf-s-sm) 0 0;
}
.fc-answer-feedback.ok { color: rgb(var(--hf-ink-moss-201-214-184-rgb)); }
.fc-answer-feedback.bad { color: rgb(var(--hf-ink-warm-224-169-109-rgb)); }
.fc-next-btn, .fc-practice-stage .fc-btn { min-height: 44px; }
.fc-match-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
}
.fc-match-col {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.fc-match-btn {
  min-height: 44px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  text-align: left;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.28);
  background: rgba(10, 12, 10, 0.4);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}
.fc-match-btn.selected {
  border-color: rgba(var(--accent-rgb, 180, 160, 120), 0.7);
  background: rgba(var(--accent-rgb, 180, 160, 120), 0.2);
}
.fc-match-btn.matched {
  border-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.26);
  opacity: 0.65;
  cursor: default;
}
.fc-summary {
  text-align: center;
  padding: var(--hf-s-md);
}
.fc-summary-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
  margin: 0 0 var(--hf-s-xs);
}
.fc-summary-sub {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  margin: 0 0 var(--hf-s-md);
}
@media (max-width: 639px) {
  .fc-mode-chip,
  .fc-mode-hint,
  .fc-progress,
  .fc-choice-btn,
  .fc-match-btn,
  .fc-answer-feedback,
  .fc-summary-sub { font-size: max(12px, var(--hf-f-sm)); }
}
[data-bg="light"] .fc-mode-chip,
[data-bg="light"] .fc-mode-hint,
[data-bg="light"] .fc-progress,
[data-bg="light"] .fc-answer-feedback,
[data-bg="light"] .fc-summary-sub { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-mode-chip.active { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-flip-face { background: rgba(255, 255, 255, 0.7); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-flip-back { color: #1f6b42; }
[data-bg="light"] .fc-choice-btn,
[data-bg="light"] .fc-match-btn { background: rgba(255, 255, 255, 0.7); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-summary-title { color: #1f6b42; }

/* 未来 7 天到期预测（无痛单词「遗忘曲线可视化」本地等价） */
.fc-forecast {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px dashed rgba(139, 155, 122, 0.16);
}
.fc-forecast-title {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-xs);
  letter-spacing: 0.05em;
}
.fc-forecast-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
}
.fc-forecast-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.fc-forecast-num {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.65);
  min-height: 12px;
}
.fc-forecast-bar {
  width: 100%;
  max-width: 22px;
  border-radius: 3px 3px 0 0;
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.65);
}
.fc-forecast-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
  white-space: nowrap;
}
@media (max-width: 639px) {
  .fc-forecast-title,
  .fc-forecast-num,
  .fc-forecast-label { font-size: max(12px, var(--hf-f-micro)); }
}
[data-bg="light"] .fc-forecast-title,
[data-bg="light"] .fc-forecast-num,
[data-bg="light"] .fc-forecast-label { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-forecast-bar { background: #1f6b42; }
</style>
