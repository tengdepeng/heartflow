<template>
  <RoomLayout
    title="古典语引"
    kicker="知识 · 词法形态"
    subtitle="输入动词变形体，自动判别语言并还原时态 · 语气 · 语态 · 人称"
  >
    <div class="mc-wrapper">
      <!-- 输入区 -->
      <div class="mc-input-row">
        <input
          v-model="form"
          class="mc-input"
          type="text"
          spellcheck="false"
          autocomplete="off"
          placeholder="如 esti / ἐστι / asmyasti / eimi"
          aria-label="古典语变形体"
        />
        <div class="mc-hint">
          <label class="mc-hint-label" for="mc-hint-select">语言提示</label>
          <select id="mc-hint-select" v-model="hint" class="mc-select">
            <option value="">自动判别</option>
            <option value="greek">古希腊语</option>
            <option value="sanskrit">梵语</option>
          </select>
        </div>
      </div>

      <!-- 示例快捷填入 -->
      <div class="mc-examples">
        <span class="mc-examples-label">示例</span>
        <button
          v-for="ex in examples"
          :key="ex"
          type="button"
          class="mc-example"
          @click="form = ex"
        >
          {{ ex }}
        </button>
      </div>

      <!-- 语言判别状态 -->
      <div v-if="form" class="mc-detect">
        语言判别：<span class="mc-chip mc-chip--accent">{{ detectedLabel }}</span>
      </div>

      <!-- 未命中 -->
      <div v-if="form && combinedResolutions.length === 0" class="mc-empty">
        未命中词库。若输入为罗马化转写（如 IAST 梵语、拉丁字母），请在上方「语言提示」中显式指定语言。
        <button type="button" class="mc-pending-save" @click="saveCurrentAsPending">存为待考语料</button>
      </div>

      <!-- 解析结果 -->
      <div v-else-if="combinedResolutions.length > 0" class="mc-results">
        <div v-if="combinedResolutions.length > 1" class="mc-multi">
          一形多解：此形在引擎中有 {{ combinedResolutions.length }} 种解读，请结合上下文判断。
        </div>
        <div
          v-for="(res, i) in combinedResolutions"
          :key="i"
          class="mc-card"
        >
          <div class="mc-card-head">
            <span class="mc-lang">{{ langLabel(res.language) }}</span>
            <span class="mc-cite">{{ res.citation }}</span>
            <span class="mc-lemma">根 / 原形 · {{ res.lemma }}</span>
          </div>
          <div class="mc-chips">
            <span
              v-for="c in featureChips(res)"
              :key="c.k"
              class="mc-chip"
            >
              <i class="mc-chip-k">{{ c.k }}</i>{{ c.v }}
            </span>
          </div>
          <div class="mc-card-foot">
            <button
              type="button"
              class="mc-add"
              :disabled="vocabForms.has(form)"
              @click="addFormToVocab()"
            >
              {{ vocabForms.has(form) ? '已收藏' : '加入生词本' }}
            </button>
            <button
              type="button"
              class="mc-add mc-add--ghost"
              @click="speakForm(form, combinedResolutions[0]?.language)"
            >
              听发音
            </button>
          </div>
        </div>
      </div>

      <!-- 连声还原提示 -->
      <div v-if="sandhiSplits.length > 0" class="mc-sandhi">
        <div class="mc-sandhi-title">连声还原</div>
        <div v-for="(sp, i) in sandhiSplits" :key="i" class="mc-sandhi-row">
          <b>{{ form }}</b> = {{ sp.left }} + {{ sp.right }}
        </div>
      </div>

      <!-- 说明 -->
      <div class="mc-help">
        当前覆盖：古希腊语（εἰμί / εἶμι / φημί / δίδωμι / 异相动词…）· 梵语（√as / √bhū / √kṛ / √vid，含连声）。
        拉丁语引擎已独立落地，接线路径另计。
      </div>

      <!-- 生词本（Phase B）：纯本地收藏，可回看 / 再解析 / 删除 -->
      <div class="mc-vocab">
        <div class="mc-vocab-head">
          <span class="mc-vocab-title">生词本</span>
          <span class="mc-vocab-count">{{ vocab.length }}</span>
        </div>
        <div v-if="vocab.length === 0" class="mc-vocab-empty">
          生词本为空。解析后点击卡片下方的「加入生词本」，即可在此回看与再解析。
        </div>
        <div v-else class="mc-vocab-list">
          <div v-for="entry in vocab" :key="entry.id" class="mc-vocab-item">
            <div class="mc-vocab-item-head">
              <button type="button" class="mc-vocab-form" @click="refillFromVocab(entry)">
                {{ entry.form }}
              </button>
              <button
                type="button"
                class="mc-vocab-mini"
                :disabled="pushedSet.has(entry.form)"
                @click="pushEntryToReview(entry)"
              >
                {{ pushedSet.has(entry.form) ? '已复习' : '推入复习' }}
              </button>
              <button
                type="button"
                class="mc-vocab-mini"
                @click="speakForm(entry.form, entry.resolutions[0]?.language ?? entry.hint)"
              >
                听发音
              </button>
              <button type="button" class="mc-vocab-del" @click="removeFromVocab(entry.id)">
                删除
              </button>
            </div>
            <div v-for="(res, ri) in entry.resolutions" :key="ri" class="mc-vocab-res">
              <span class="mc-lang">{{ langLabel(res.language) }}</span>
              <span class="mc-cite">{{ res.citation }}</span>
              <span class="mc-lemma">根 / 原形 · {{ res.lemma }}</span>
              <span class="mc-chips">
                <span v-for="c in featureChips(res)" :key="c.k" class="mc-chip">
                  <i class="mc-chip-k">{{ c.k }}</i>{{ c.v }}
                </span>
              </span>
            </div>
            <div class="mc-vocab-time">{{ formatSavedAt(entry.savedAt) }}</div>
          </div>
        </div>
      </div>

      <!-- 待考语料：未命中输入的本地沉淀，可回看 / 转规则 / 删除 -->
      <div v-if="pending.length" class="mc-pending">
        <div class="mc-vocab-head">
          <span class="mc-vocab-title">待考语料</span>
          <span class="mc-vocab-count">{{ pending.length }}</span>
        </div>
        <div class="mc-pending-hint">未命中的输入已存本地；补齐引用形与词根后可转为自定义规则。</div>
        <div v-for="e in pending" :key="e.id" class="mc-pending-item">
          <div class="mc-pending-form">{{ e.form }}</div>
          <div class="mc-pending-meta">
            <span class="mc-lang">{{ e.hint ? langLabel(e.hint) : '未指定语言' }}</span>
            <span v-if="e.resolved" class="mc-pending-tag">已转规则</span>
            <span class="mc-vocab-time">{{ formatSavedAt(e.savedAt) }}</span>
          </div>
          <div class="mc-pending-actions">
            <button type="button" class="mc-vocab-mini" @click="pendingToRule(e)">转规则</button>
            <button type="button" class="mc-vocab-del" @click="removePendingById(e.id)">删除</button>
          </div>
        </div>
      </div>

      <!-- 规则录入（Phase C）：本地覆盖层，追加展示，不动 canonical SEED -->
      <div class="mc-rules">
        <div class="mc-vocab-head">
          <span class="mc-vocab-title">规则录入</span>
          <span class="mc-vocab-count">{{ overrides.length }}</span>
        </div>
        <div class="mc-rule-form">
          <div class="mc-rule-row">
            <input
              v-model="draft.form"
              class="mc-input mc-input--sm"
              type="text"
              spellcheck="false"
              autocomplete="off"
              placeholder="变形体（如 esti）"
              aria-label="自定义变形体"
            />
            <select v-model="draft.language" class="mc-select" @change="resetDraftEnums()">
              <option value="greek">古希腊语</option>
              <option value="sanskrit">梵语</option>
            </select>
          </div>
          <div class="mc-rule-row">
            <input
              v-model="draft.citation"
              class="mc-input mc-input--sm"
              type="text"
              spellcheck="false"
              autocomplete="off"
              placeholder="引用形（如 εἰμί）"
              aria-label="自定义引用形"
            />
            <input
              v-model="draft.lemma"
              class="mc-input mc-input--sm"
              type="text"
              spellcheck="false"
              autocomplete="off"
              placeholder="词根 / 原形"
              aria-label="自定义词根"
            />
          </div>
          <div class="mc-rule-row">
            <select v-model="draft.mood" class="mc-select" aria-label="语气">
              <option v-for="(v, k) in moodOptions" :key="k" :value="k">{{ v }}</option>
            </select>
            <select v-model="draft.voice" class="mc-select" aria-label="语态">
              <option v-for="(v, k) in voiceOptions" :key="k" :value="k">{{ v }}</option>
            </select>
            <select v-model="draft.tense" class="mc-select" aria-label="时态">
              <option v-for="(v, k) in tenseOptions" :key="k" :value="k">{{ v }}</option>
            </select>
          </div>
          <div class="mc-rule-row">
            <select v-model="draft.person" class="mc-select" aria-label="人称">
              <option value="">人称（可选）</option>
              <option v-for="(v, k) in personOptions" :key="k" :value="k">{{ v }}</option>
            </select>
            <select v-model="draft.number" class="mc-select" aria-label="数">
              <option value="">数（可选）</option>
              <option v-for="(v, k) in numberOptions" :key="k" :value="k">{{ v }}</option>
            </select>
            <select v-model="draft.gender" class="mc-select" aria-label="性">
              <option value="">性（可选）</option>
              <option v-for="(v, k) in genderOptions" :key="k" :value="k">{{ v }}</option>
            </select>
          </div>
          <div class="mc-rule-actions">
            <button
              type="button"
              class="mc-add"
              :disabled="!draft.form || !draft.citation || !draft.lemma"
              @click="submitOverride()"
            >
              录入形态
            </button>
          </div>
        </div>
        <div v-if="overrides.length === 0" class="mc-vocab-empty">
          尚无自定义形态。录入后，该形在解析时会作为「自定义」解读一并展示，canonical 词库不受影响。
        </div>
        <div v-else class="mc-vocab-list">
          <div v-for="ov in overrides" :key="ov.id" class="mc-vocab-item">
            <div class="mc-vocab-item-head">
              <span class="mc-vocab-static">{{ ov.form }}</span>
              <span class="mc-lang">{{ langLabel(ov.language) }}</span>
              <button type="button" class="mc-vocab-del" @click="removeOverrideById(ov.id)">
                删除
              </button>
            </div>
            <div class="mc-vocab-res">
              <span class="mc-cite">{{ ov.citation }}</span>
              <span class="mc-lemma">根 / 原形 · {{ ov.lemma }}</span>
              <span class="mc-chip">自定义</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 形态测验（OCTA 对标候选 C：本地引擎反向出题，判分计入 SM-2） -->
    <MorphologyQuizPanel />

    <!-- 经略阁牌组接线（OCTA 对标候选 C：闪卡在本房间可见可复习，牌组锁定古典语引隔离其它牌组） -->
    <FlashcardsPanel :initial-deck="MORPH_REVIEW_DECK" />
  </RoomLayout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import RoomLayout from '../components/RoomLayout.vue'
import {
  resolveClassicalVerbs,
  detectClassicalLanguage,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../modules/morphology-langs'
import { splitSanskritSandhi } from '../modules/morphology-sanskrit'
import {
  GREEK_MOOD_LABELS,
  GREEK_VOICE_LABELS,
  GREEK_TENSE_LABELS,
  GREEK_PERSON_LABELS,
  GREEK_NUMBER_LABELS,
  GREEK_GENDER_LABELS,
  type GreekVerbAnalysis,
} from '../modules/morphology-greek'
import {
  SANSKRIT_MOOD_LABELS,
  SANSKRIT_VOICE_LABELS,
  SANSKRIT_TENSE_LABELS,
  SANSKRIT_PURUSHA_LABELS,
  SANSKRIT_NUMBER_LABELS,
  SANSKRIT_GENDER_LABELS,
  type SanskritVerbAnalysis,
} from '../modules/morphology-sanskrit'
import {
  getVocab,
  addVocabEntry,
  removeVocabEntry,
  type MorphVocabEntry,
} from '../modules/morphology-vocab'
import {
  getPending,
  addPending,
  removePending,
  markPendingResolved,
  type MorphPendingEntry,
} from '../modules/morphology-pending'
import {
  getOverrides,
  addOverride,
  removeOverride,
  matchOverrides,
  type MorphOverrideEntry,
  type MorphOverrideLanguage,
} from '../modules/morphology-overrides'
import {
  pushVocabToReview,
  getPushedForms,
  MORPH_REVIEW_DECK,
} from '../modules/morphology-srs'
import FlashcardsPanel from '../components/FlashcardsPanel.vue'
import MorphologyQuizPanel from '../components/MorphologyQuizPanel.vue'
import { speakClassical } from '../modules/morphology-speech'

const form = ref('')
const hint = ref<ClassicalLanguage | ''>('')

const examples = ['esti', 'ἐστι', 'asmyasti', 'eimi', 'āsa']

const detectedRaw = computed(() => detectClassicalLanguage(form.value))

const detectedLabel = computed(() => {
  if (!form.value) return '—'
  if (detectedRaw.value) return CLASSICAL_LANGUAGE_LABELS[detectedRaw.value]
  if (hint.value) return `未判定（按提示：${CLASSICAL_LANGUAGE_LABELS[hint.value]}）`
  if (resolutions.value.length > 0) return '罗马化 · 多语言匹配'
  return '未能判定（罗马化转写请指定语言提示）'
})

const resolutions = computed<ClassicalVerbResolution[]>(() => {
  const form_ = form.value
  if (!form_) return []
  const primary = resolveClassicalVerbs(form_, hint.value || undefined)
  if (primary.length > 0) return primary
  // 自动判别失败且无显式提示：罗马化转写（IAST / 希腊罗马化）无法凭字符区分语言，
  // 回退为依次尝试两种已接入语言引擎，合并命中结果，使罗马化输入开箱即用。
  if (!hint.value && !detectedRaw.value) {
    return [
      ...resolveClassicalVerbs(form_, 'greek'),
      ...resolveClassicalVerbs(form_, 'sanskrit'),
    ]
  }
  return primary
})

// ---- 规则录入覆盖层（Phase C）：用户自定义形态，与 canonical 结果并存展示 ----
const overrideVersion = ref(0)
const overrideRes = computed<ClassicalVerbResolution[]>(() => {
  void overrideVersion.value
  return matchOverrides(form.value, hint.value || undefined)
})
const combinedResolutions = computed<ClassicalVerbResolution[]>(() => [
  ...resolutions.value,
  ...overrideRes.value,
])

const sandhiSplits = computed(() => {
  if (!form.value) return []
  return splitSanskritSandhi(form.value)
})

// ---- 生词本（Phase B）：纯本地收藏，存储于 kvStore，不触碰引擎静态数据 ----
const vocab = ref<MorphVocabEntry[]>(getVocab())
const vocabForms = computed(() => new Set(vocab.value.map((e) => e.form)))

function refreshVocab() {
  vocab.value = getVocab()
}

function addFormToVocab() {
  if (!form.value || combinedResolutions.value.length === 0) return
  // 按 form 去重：同一形的全部解读一并存下，从任一卡片触发都记录完整多解
  addVocabEntry(form.value, hint.value || undefined, combinedResolutions.value)
  refreshVocab()
}

function refillFromVocab(entry: MorphVocabEntry) {
  // 回填输入框 → 触发实时重解析（可回看 + 再解析）
  form.value = entry.form
  hint.value = entry.hint ?? ''
}

function removeFromVocab(id: string) {
  removeVocabEntry(id)
  refreshVocab()
}

function formatSavedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ---- 规则录入（Phase C）：本地覆盖层，绝不改动 canonical SEED ----
const overrides = ref<MorphOverrideEntry[]>(getOverrides())

const draft = ref({
  form: '',
  language: 'greek' as MorphOverrideLanguage,
  citation: '',
  lemma: '',
  mood: 'ind',
  voice: 'act',
  tense: 'pres',
  person: '',
  number: '',
  gender: '',
})

const moodOptions = computed(() =>
  draft.value.language === 'greek' ? GREEK_MOOD_LABELS : SANSKRIT_MOOD_LABELS,
)
const voiceOptions = computed(() =>
  draft.value.language === 'greek' ? GREEK_VOICE_LABELS : SANSKRIT_VOICE_LABELS,
)
const tenseOptions = computed(() =>
  draft.value.language === 'greek' ? GREEK_TENSE_LABELS : SANSKRIT_TENSE_LABELS,
)
const personOptions = computed(() =>
  draft.value.language === 'greek' ? GREEK_PERSON_LABELS : SANSKRIT_PURUSHA_LABELS,
)
const numberOptions = computed(() =>
  draft.value.language === 'greek' ? GREEK_NUMBER_LABELS : SANSKRIT_NUMBER_LABELS,
)
const genderOptions = computed(() =>
  draft.value.language === 'greek' ? GREEK_GENDER_LABELS : SANSKRIT_GENDER_LABELS,
)

function resetDraftEnums() {
  // 两语言枚举值域不同（voice: act vs para、person: 1sg vs 1），切语言须重置为合法默认值
  draft.value.mood = 'ind'
  draft.value.voice = draft.value.language === 'greek' ? 'act' : 'para'
  draft.value.tense = 'pres'
  draft.value.person = ''
  draft.value.number = ''
  draft.value.gender = ''
}

function submitOverride() {
  if (!draft.value.form || !draft.value.citation || !draft.value.lemma) return
  addOverride({
    form: draft.value.form,
    language: draft.value.language,
    citation: draft.value.citation,
    lemma: draft.value.lemma,
    mood: draft.value.mood,
    voice: draft.value.voice,
    tense: draft.value.tense,
    person: draft.value.person || undefined,
    number: draft.value.number || undefined,
    gender: draft.value.gender || undefined,
  })
  overrides.value = getOverrides()
  overrideVersion.value++
  draft.value.form = ''
  draft.value.citation = ''
  draft.value.lemma = ''
  draft.value.person = ''
  draft.value.number = ''
  draft.value.gender = ''
}

function removeOverrideById(id: string) {
  removeOverride(id)
  overrides.value = getOverrides()
  overrideVersion.value++
}

// ---- 待考语料（未命中输入沉淀）：回看 / 转规则预填 / 删除 ----
const pending = ref<MorphPendingEntry[]>(getPending())

function refreshPending() {
  pending.value = getPending()
}

function saveCurrentAsPending() {
  if (!form.value) return
  addPending(form.value, hint.value || undefined)
  refreshPending()
}

/** 转规则：把待考输入预填进规则草稿，用户补齐 citation/lemma 后走现有 submitOverride */
function pendingToRule(entry: MorphPendingEntry) {
  draft.value.form = entry.form
  draft.value.language = (entry.hint === 'sanskrit' ? 'sanskrit' : 'greek') as MorphOverrideLanguage
  resetDraftEnums()
  markPendingResolved(entry.id)
  refreshPending()
  // 滚动到规则录入区，提示用户补齐引用形/词根
  document.querySelector('.mc-rules')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function removePendingById(id: string) {
  removePending(id)
  refreshPending()
}

// ---- 复习联动（DEFER：与三维 FSRS·磨耳朵联动）：生词本 → 经略阁 SM-2 ----
const pushedSet = ref<Set<string>>(new Set(getPushedForms()))

function pushEntryToReview(entry: MorphVocabEntry) {
  const card = pushVocabToReview(entry)
  if (card) pushedSet.value = new Set(getPushedForms())
}

// ---- 磨耳朵：本地 speechSynthesis 播报 ----
function speakForm(f: string, lang?: ClassicalLanguage) {
  speakClassical(f, lang)
}

function langLabel(lang: ClassicalLanguage): string {
  return CLASSICAL_LANGUAGE_LABELS[lang]
}

interface Chip {
  k: string
  v: string
}

function featureChips(res: ClassicalVerbResolution): Chip[] {
  const chips: Chip[] = []
  const push = (k: string, raw: string | undefined, map: Record<string, string>) => {
    if (raw === undefined) return
    chips.push({ k, v: map[raw] ?? raw })
  }
  if (res.language === 'greek') {
    const g = res.analysis as GreekVerbAnalysis
    push('语气', g.mood, GREEK_MOOD_LABELS)
    push('语态', g.voice, GREEK_VOICE_LABELS)
    push('时态', g.tense, GREEK_TENSE_LABELS)
    push('人称', g.person, GREEK_PERSON_LABELS)
    push('数', g.number, GREEK_NUMBER_LABELS)
    push('性', g.gender, GREEK_GENDER_LABELS)
  } else if (res.language === 'sanskrit') {
    const s = res.analysis as SanskritVerbAnalysis
    push('语气', s.mood, SANSKRIT_MOOD_LABELS)
    push('语态', s.voice, SANSKRIT_VOICE_LABELS)
    push('时态', s.tense, SANSKRIT_TENSE_LABELS)
    push('人称', s.purusha, SANSKRIT_PURUSHA_LABELS)
    push('数', s.number, SANSKRIT_NUMBER_LABELS)
    push('性', s.gender, SANSKRIT_GENDER_LABELS)
  }
  return chips
}
</script>

<style scoped>
.mc-wrapper {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  max-width: 760px;
  margin: 0 auto;
  padding: var(--hf-s-sm) 0 var(--hf-s-2xl);
}

.mc-input-row {
  display: flex;
  gap: var(--hf-s-md);
  align-items: stretch;
  flex-wrap: wrap;
}

.mc-input {
  flex: 1 1 320px;
  min-width: 0;
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-md, 10px);
  color: var(--text-primary, #e8e0d8);
  font-size: var(--hf-f-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  outline: none;
  transition: border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), box-shadow calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.mc-input:focus {
  border-color: var(--accent, #d4a574);
  box-shadow: 0 0 0 3px rgba(212, 165, 116, 0.12);
}

.mc-hint {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  justify-content: center;
}

.mc-hint-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mc-select {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-md, 10px);
  color: var(--text-primary, #e8e0d8);
  padding: var(--hf-s-sm) var(--hf-s-md);
  font-size: var(--hf-f-base);
  cursor: pointer;
}

.mc-examples {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}

.mc-examples-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mc-example {
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
  border: 1px solid var(--border-light, rgba(var(--accent-rgb), 0.06));
  border-radius: var(--radius-sm, 6px);
  color: var(--text-bright, rgba(var(--text-primary-rgb), 0.7));
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-base);
  cursor: pointer;
  transition: background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.mc-example:hover {
  background: var(--bg-card-hover, rgba(var(--bg-card-hover-rgb), 0.7));
  color: var(--text-primary, #e8e0d8);
}

.mc-detect {
  font-size: var(--hf-f-base);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mc-chip {
  display: inline-flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
  border: 1px solid var(--border-light, rgba(var(--accent-rgb), 0.06));
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--text-primary, #e8e0d8);
  margin: 0 var(--hf-s-xxs);
}

.mc-chip--accent {
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent-text, #d4a574);
}

.mc-chip-k {
  font-style: normal;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
}

.mc-empty {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px dashed var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-md, 10px);
  padding: var(--hf-s-lg);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-base);
  line-height: 1.6;
}

.mc-results {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.mc-multi {
  font-size: var(--hf-f-sm);
  color: var(--warning, #f0c040);
  background: rgba(240, 192, 64, 0.08);
  border: 1px solid rgba(240, 192, 64, 0.2);
  border-radius: var(--radius-md, 10px);
  padding: var(--hf-s-sm) var(--hf-s-md);
  line-height: 1.6;
}

.mc-card {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-lg);
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}

.mc-card-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}

.mc-lang {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, #d4a574);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}

.mc-cite {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary, #e8e0d8);
}

.mc-lemma {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.mc-sandhi {
  background: rgba(90, 184, 160, 0.06);
  border: 1px solid rgba(90, 184, 160, 0.2);
  border-radius: var(--radius-md, 10px);
  padding: var(--hf-s-md) var(--hf-s-lg);
}

.mc-sandhi-title {
  font-size: var(--hf-f-xs);
  color: var(--accent-cyan, #5ab8a0);
  margin-bottom: var(--hf-s-xs);
}

.mc-sandhi-row {
  font-size: var(--hf-f-base);
  color: var(--text-primary, #e8e0d8);
  line-height: 1.8;
}

.mc-help {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  line-height: 1.7;
}

.mc-card-foot {
  margin-top: var(--hf-s-md);
  display: flex;
  justify-content: flex-end;
}

.mc-add {
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--radius-md, 10px);
  color: var(--accent-text, #d4a574);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.mc-add:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
}

.mc-add:disabled {
  opacity: 0.5;
  cursor: default;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-color, rgba(var(--accent-rgb), 0.12));
}

.mc-add--ghost {
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
}

.mc-add--ghost:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text, #d4a574);
}

.mc-vocab-mini {
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--radius-sm, 6px);
  color: var(--accent-text, #d4a574);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.mc-vocab-mini:disabled {
  opacity: 0.5;
  cursor: default;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-color, rgba(var(--accent-rgb), 0.12));
}

.mc-vocab {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-lg);
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}

.mc-vocab-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.mc-vocab-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary, #e8e0d8);
}

.mc-vocab-count {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, #d4a574);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}

.mc-vocab-empty {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  line-height: 1.6;
}

.mc-vocab-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.mc-vocab-item {
  border: 1px solid var(--border-light, rgba(var(--accent-rgb), 0.06));
  border-radius: var(--radius-md, 10px);
  padding: var(--hf-s-md);
}

.mc-vocab-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.mc-vocab-form {
  flex: 1 1 auto;
  text-align: left;
  background: transparent;
  border: none;
  color: var(--text-bright, var(--text-primary));
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  cursor: pointer;
  padding: 0;
}

.mc-vocab-form:hover {
  color: var(--accent-text, #d4a574);
}

.mc-vocab-del {
  background: transparent;
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-sm, 6px);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.mc-vocab-del:hover {
  color: var(--warning, #f0c040);
  border-color: rgba(240, 192, 64, 0.4);
}

.mc-vocab-res {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  padding: var(--hf-s-xs) 0;
}

.mc-vocab-time {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.mc-rules {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-lg);
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}

.mc-rule-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.mc-rule-row {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.mc-input--sm {
  flex: 1 1 180px;
  font-size: var(--hf-f-base);
  padding: var(--hf-s-sm) var(--hf-s-md);
}

.mc-rule-actions {
  display: flex;
  justify-content: flex-end;
}

.mc-vocab-static {
  flex: 1 1 auto;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary, #e8e0d8);
}

/* 待考语料（未命中输入沉淀） */
.mc-pending-save {
  display: inline-block;
  margin-top: var(--hf-s-sm);
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--radius-sm, 6px);
  color: var(--accent-text, #d4a574);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.mc-pending-save:hover { background: rgba(var(--accent-rgb), 0.15); }

.mc-pending {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-lg);
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}
.mc-pending-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  line-height: 1.6;
  margin-bottom: var(--hf-s-md);
}
.mc-pending-item {
  border: 1px solid var(--border-light, rgba(var(--accent-rgb), 0.06));
  border-radius: var(--radius-md, 10px);
  padding: var(--hf-s-md);
  margin-bottom: var(--hf-s-xs);
}
.mc-pending-form {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-bright, var(--text-primary));
  word-break: break-all;
}
.mc-pending-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-top: var(--hf-s-xs);
}
.mc-pending-tag {
  font-size: var(--hf-f-micro);
  color: var(--accent-text, #d4a574);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-pill);
  padding: 0 var(--hf-s-sm);
}
.mc-pending-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
</style>
