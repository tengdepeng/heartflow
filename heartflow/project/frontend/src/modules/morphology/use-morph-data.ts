import { computed, ref, type Ref } from 'vue'
import {
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../morphology-langs'
import {
  GREEK_MOOD_LABELS, GREEK_VOICE_LABELS, GREEK_TENSE_LABELS,
  GREEK_PERSON_LABELS, GREEK_NUMBER_LABELS, GREEK_GENDER_LABELS,
} from '../morphology-greek'
import {
  SANSKRIT_MOOD_LABELS, SANSKRIT_VOICE_LABELS, SANSKRIT_TENSE_LABELS,
  SANSKRIT_PURUSHA_LABELS, SANSKRIT_NUMBER_LABELS, SANSKRIT_GENDER_LABELS,
} from '../morphology-sanskrit'
import {
  getVocab, addVocabEntry, removeVocabEntry, type MorphVocabEntry,
} from '../morphology-vocab'
import {
  getPending, addPending, removePending, markPendingResolved, type MorphPendingEntry,
} from '../morphology-pending'
import {
  getOverrides, addOverride, removeOverride,
  type MorphOverrideEntry, type MorphOverrideLanguage,
} from '../morphology-overrides'
import { pushVocabToReview, getPushedForms } from '../morphology-srs'

export interface MorphDataDeps {
  form: Ref<string>
  hint: Ref<ClassicalLanguage | ''>
  combinedResolutions: Ref<ClassicalVerbResolution[]>
  bumpOverrideVersion: () => void
}

/** 生词本 / 覆盖层规则 / 待考语料 / 复习推送：全部纯本地存储 */
export function useMorphData(deps: MorphDataDeps) {
  // ---- 生词本（Phase B）----
  const vocab = ref<MorphVocabEntry[]>(getVocab())
  const vocabForms = computed(() => new Set(vocab.value.map((e) => e.form)))

  function refreshVocab() {
    vocab.value = getVocab()
  }

  function addFormToVocab() {
    if (!deps.form.value || deps.combinedResolutions.value.length === 0) return
    // 按 form 去重：同一形的全部解读一并存下，从任一卡片触发都记录完整多解
    addVocabEntry(deps.form.value, deps.hint.value || undefined, deps.combinedResolutions.value)
    refreshVocab()
  }

  function refillFromVocab(entry: MorphVocabEntry) {
    // 回填输入框 → 触发实时重解析（可回看 + 再解析）
    deps.form.value = entry.form
    deps.hint.value = entry.hint ?? ''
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

  // ---- 规则录入覆盖层（Phase C）----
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
    deps.bumpOverrideVersion()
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
    deps.bumpOverrideVersion()
  }

  // ---- 待考语料 ----
  const pending = ref<MorphPendingEntry[]>(getPending())

  function refreshPending() {
    pending.value = getPending()
  }

  function saveCurrentAsPending() {
    if (!deps.form.value) return
    addPending(deps.form.value, deps.hint.value || undefined)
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

  // ---- 复习联动 ----
  const pushedSet = ref<Set<string>>(new Set(getPushedForms()))

  function pushEntryToReview(entry: MorphVocabEntry) {
    const card = pushVocabToReview(entry)
    if (card) pushedSet.value = new Set(getPushedForms())
  }

  return {
    vocab, vocabForms, addFormToVocab, refillFromVocab, removeFromVocab, formatSavedAt,
    overrides, draft, moodOptions, voiceOptions, tenseOptions, personOptions, numberOptions, genderOptions,
    resetDraftEnums, submitOverride, removeOverrideById,
    pending, saveCurrentAsPending, pendingToRule, removePendingById,
    pushedSet, pushEntryToReview,
  }
}
