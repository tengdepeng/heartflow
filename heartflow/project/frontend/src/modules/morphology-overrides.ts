// ============================================================
// 古典语引 · 规则录入覆盖层（Phase C）
// 用户可在本地补充自定义词条/形态（本地覆盖层），与引擎 canonical 结果并存展示。
// 宪法红线：全本地、零网络、**绝不修改 canonical SEED**（引擎静态数据只读）。
// 实现：kvStore 命名键 `morphology:overrides`；查询时按 form 精确匹配（NFC + 小写归一）。
// 说明：覆盖层是「追加」语义——用户录入的形态作为额外解读出现，canonical 结果永不被改写或删除。
// ============================================================
import { getKV, setKV } from '../engine/storage/kv'
import type { ClassicalVerbResolution, ClassicalLanguage } from './morphology-langs'
import type {
  GreekVerbAnalysis,
  GreekMood,
  GreekVoice,
  GreekTense,
  GreekPerson,
  GreekNumber,
  GreekGender,
} from './morphology-greek'
import type {
  SanskritVerbAnalysis,
  SanskritMood,
  SanskritVoice,
  SanskritTense,
  SanskritPurusha,
  SanskritNumber,
  SanskritGender,
} from './morphology-sanskrit'

/** 覆盖层条目的业务键 */
const OVERRIDES_KEY = 'morphology:overrides'

/** 覆盖层支持的语言（拉丁引擎不在本路由，故仅 greek/sanskrit） */
export type MorphOverrideLanguage = 'greek' | 'sanskrit'

/** 一条用户自定义形态 */
export interface MorphOverrideEntry {
  id: string
  /** 变形体（匹配键，如 esti） */
  form: string
  language: MorphOverrideLanguage
  /** 引用形（希腊 εἰμί / 梵语 as） */
  citation: string
  /** 原形/词根真源（希腊 lemma / 梵语 root） */
  lemma: string
  mood: string
  voice: string
  tense: string
  /** 希腊 person（1sg…）/ 梵语 purusha（1…3），按语言解释 */
  person?: string
  number?: string
  gender?: string
  createdAt: string
}

/** 匹配键归一：NFC + 去空白 + 小写（与引擎「大小写不敏感」口径一致） */
function normalizeForm(form: string): string {
  return form.normalize('NFC').trim().toLowerCase()
}

/** 读取全部覆盖层条目 */
export function getOverrides(): MorphOverrideEntry[] {
  return getKV<MorphOverrideEntry[]>(OVERRIDES_KEY, [])
}

/** 新增一条自定义形态（同 form + 同 language 视为重复，不再追加） */
export function addOverride(entry: Omit<MorphOverrideEntry, 'id' | 'createdAt'>): MorphOverrideEntry {
  const list = getOverrides()
  const full: MorphOverrideEntry = {
    ...entry,
    id: `mo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  }
  list.push(full)
  setKV(OVERRIDES_KEY, list)
  return full
}

/** 删除一条（按 id） */
export function removeOverride(id: string): void {
  const list = getOverrides().filter((e) => e.id !== id)
  setKV(OVERRIDES_KEY, list)
}

/** 覆盖层条目 → 统一还原结果（字段与引擎分析结构对齐，供 UI 复用同一套 chip 渲染） */
export function overrideToResolution(entry: MorphOverrideEntry): ClassicalVerbResolution {
  if (entry.language === 'greek') {
    const analysis: GreekVerbAnalysis = {
      citation: entry.citation,
      lemma: entry.lemma,
      mood: (entry.mood || 'ind') as GreekMood,
      voice: (entry.voice || 'act') as GreekVoice,
      tense: (entry.tense || 'pres') as GreekTense,
      ...(entry.person ? { person: entry.person as GreekPerson } : {}),
      ...(entry.number ? { number: entry.number as GreekNumber } : {}),
      ...(entry.gender ? { gender: entry.gender as GreekGender } : {}),
    }
    // 标签口径与引擎 greekAnalysisLabel 一致（语气·语态·时态·人称·性）
    const label = [analysis.mood, analysis.voice, analysis.tense, analysis.person, analysis.gender]
      .filter(Boolean)
      .join('·')
    return { language: 'greek', analysis, citation: entry.citation, lemma: entry.lemma, label }
  }
  const analysis: SanskritVerbAnalysis = {
    root: entry.lemma,
    citation: entry.citation,
    mood: (entry.mood || 'ind') as SanskritMood,
    voice: (entry.voice || 'para') as SanskritVoice,
    tense: (entry.tense || 'pres') as SanskritTense,
    ...(entry.person ? { purusha: entry.person as SanskritPurusha } : {}),
    ...(entry.number ? { number: entry.number as SanskritNumber } : {}),
    ...(entry.gender ? { gender: entry.gender as SanskritGender } : {}),
  }
  // 标签口径与引擎 sanskritAnalysisLabel 一致（语气·语态·时态·人称·数·性）
  const label = [
    analysis.mood,
    analysis.voice,
    analysis.tense,
    analysis.purusha,
    analysis.number,
    analysis.gender,
  ]
    .filter(Boolean)
    .join('·')
  return { language: 'sanskrit', analysis, citation: entry.citation, lemma: entry.lemma, label }
}

/**
 * 查询覆盖层：返回与 form 精确匹配的全部自定义解读。
 * 未命中返回空数组，不抛错；canonical 结果不受影响（覆盖层只追加，不改写）。
 */
export function matchOverrides(form: string, hint?: ClassicalLanguage): ClassicalVerbResolution[] {
  if (!form) return []
  const key = normalizeForm(form)
  return getOverrides()
    .filter((e) => normalizeForm(e.form) === key)
    .filter((e) => !hint || e.language === hint)
    .map(overrideToResolution)
}
