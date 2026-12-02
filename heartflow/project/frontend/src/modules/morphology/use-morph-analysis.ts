import { computed, type Ref } from 'vue'
import {
  resolveClassicalVerbs,
  detectClassicalLanguage,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../morphology-langs'
import { splitSanskritSandhi } from '../morphology-sanskrit'
import { matchOverrides } from '../morphology-overrides'

export interface MorphAnalysisDeps {
  form: Ref<string>
  hint: Ref<ClassicalLanguage | ''>
  overrideVersion: Ref<number>
}

/** 词形实时解析：canonical 引擎 + 罗马化回退 + 用户覆盖层 + 梵语连声切分 */
export function useMorphAnalysis(deps: MorphAnalysisDeps) {
  const detectedRaw = computed(() => detectClassicalLanguage(deps.form.value))

  const detectedLabel = computed(() => {
    if (!deps.form.value) return '—'
    if (detectedRaw.value) return CLASSICAL_LANGUAGE_LABELS[detectedRaw.value]
    if (deps.hint.value) return `未判定（按提示：${CLASSICAL_LANGUAGE_LABELS[deps.hint.value]}）`
    if (resolutions.value.length > 0) return '罗马化 · 多语言匹配'
    return '未能判定（罗马化转写请指定语言提示）'
  })

  const resolutions = computed<ClassicalVerbResolution[]>(() => {
    const form_ = deps.form.value
    if (!form_) return []
    const primary = resolveClassicalVerbs(form_, deps.hint.value || undefined)
    if (primary.length > 0) return primary
    // 自动判别失败且无显式提示：罗马化转写（IAST / 希腊罗马化）无法凭字符区分语言，
    // 回退为依次尝试两种已接入语言引擎，合并命中结果，使罗马化输入开箱即用。
    if (!deps.hint.value && !detectedRaw.value) {
      return [
        ...resolveClassicalVerbs(form_, 'greek'),
        ...resolveClassicalVerbs(form_, 'sanskrit'),
      ]
    }
    return primary
  })

  const overrideRes = computed<ClassicalVerbResolution[]>(() => {
    void deps.overrideVersion.value
    return matchOverrides(deps.form.value, deps.hint.value || undefined)
  })

  const combinedResolutions = computed<ClassicalVerbResolution[]>(() => [
    ...resolutions.value,
    ...overrideRes.value,
  ])

  const sandhiSplits = computed(() => {
    if (!deps.form.value) return []
    return splitSanskritSandhi(deps.form.value)
  })

  return {
    detectedRaw, detectedLabel, resolutions,
    overrideRes, combinedResolutions, sandhiSplits,
  }
}
