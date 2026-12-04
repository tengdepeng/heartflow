// ============================================================
// T1-9 · 用户自定义辨证规则（独立 KV，默认关闭）
// 证据条件 → 倾向；权重只影响提示强弱，不构成诊断、不给处方。
// 零网络；条件只读取本地四诊记录已填字段。
// ============================================================

import { getKV, setKV } from '../../../engine/storage/kv'
import {
  BODY_SHAPE_LABELS,
  BREATHING_LABELS,
  COATING_COLOR_LABELS,
  COMPLEXION_LABELS,
  COUGH_LABELS,
  HICCUP_LABELS,
  NAILS_LABELS,
  ODOR_LEVEL_LABELS,
  PULSE_SIGN_LABELS,
  SPIRIT_LABELS,
  STRENGTH_LABELS,
  TONGUE_BODY_LABELS,
  TONGUE_COATING_LABELS,
  VOICE_TONE_LABELS,
} from './types'
import type {
  DifferentiationContext,
  DifferentiationHint,
  EvidenceItem,
} from './types'

export const CUSTOM_RULES_KEY = 'hf:body_wisdom_four_diagnosis_custom_rules'

export type CustomOperator = 'equals' | 'contains'
export type CustomWeight = 1 | 2 | 3

export interface CustomCondition {
  field: string
  operator: CustomOperator
  value: string
}

export interface CustomRule {
  id: string
  tendency: string
  enabled: boolean
  weight: CustomWeight
  conditions: CustomCondition[]
}

export interface CustomRulesStore {
  version: 1
  /** 总开关：默认 false，关闭时规则表完全不参与推导 */
  enabled: boolean
  rules: CustomRule[]
}

export const DEFAULT_CUSTOM_RULES_STORE: CustomRulesStore = {
  version: 1,
  enabled: false,
  rules: [],
}

/** 可选字段（表单与校验共用真源，避免两处枚举漂移） */
export const CUSTOM_RULE_FIELDS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'tongueCoating', label: '望诊·舌苔' },
  { value: 'tongueBody', label: '望诊·舌质' },
  { value: 'complexion', label: '望诊·面色' },
  { value: 'coatingColor', label: '望诊·苔色' },
  { value: 'spirit', label: '望诊·神态' },
  { value: 'nails', label: '望诊·爪甲' },
  { value: 'bodyShape', label: '望诊·形体' },
  { value: 'voiceTone', label: '闻诊·语调' },
  { value: 'cough', label: '闻诊·咳嗽' },
  { value: 'breathing', label: '闻诊·呼吸' },
  { value: 'hiccup', label: '闻诊·呃逆' },
  { value: 'breathOdor', label: '闻诊·口气' },
  { value: 'chiefComplaint', label: '问诊·主诉' },
  { value: 'presentIllness', label: '问诊·现病史' },
  { value: 'coldHeat', label: '问诊·寒热' },
  { value: 'sweat', label: '问诊·汗出' },
  { value: 'sleep', label: '问诊·睡眠' },
  { value: 'diet', label: '问诊·饮食' },
  { value: 'pulseSigns', label: '切诊·脉象' },
  { value: 'pulseStrength', label: '切诊·脉力' },
  { value: 'limbs', label: '切诊·手足' },
  { value: 'abdomen', label: '切诊·腹部' },
  { value: 'skin', label: '切诊·肌肤' },
  { value: 'note', label: '备注' },
]

const FIELD_LABEL: Record<string, string> = Object.fromEntries(
  CUSTOM_RULE_FIELDS.map(f => [f.value, f.label]),
)

const LABEL_MAPS: Record<string, Record<string, string>> = {
  tongueCoating: TONGUE_COATING_LABELS,
  tongueBody: TONGUE_BODY_LABELS,
  complexion: COMPLEXION_LABELS,
  coatingColor: COATING_COLOR_LABELS,
  spirit: SPIRIT_LABELS,
  nails: NAILS_LABELS,
  bodyShape: BODY_SHAPE_LABELS,
  voiceTone: VOICE_TONE_LABELS,
  cough: COUGH_LABELS,
  breathing: BREATHING_LABELS,
  hiccup: HICCUP_LABELS,
  breathOdor: ODOR_LEVEL_LABELS,
  pulseSigns: PULSE_SIGN_LABELS,
  pulseStrength: STRENGTH_LABELS,
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function asText(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function knownField(v: unknown): string | null {
  const s = asText(v)
  return FIELD_LABEL[s] ? s : null
}

/** 倾向统一加「倾向」后缀，避免用户误写成诊断结论 */
function safeTendency(v: unknown): string {
  const s = asText(v).slice(0, 12)
  if (!s) return ''
  return s.endsWith('倾向') ? s : `${s}倾向`
}

function normalizeCondition(raw: unknown): CustomCondition | null {
  if (!isPlainObject(raw)) return null
  const field = knownField(raw.field)
  const value = asText(raw.value).slice(0, 40)
  const operator: CustomOperator = raw.operator === 'contains' ? 'contains' : 'equals'
  if (!field || !value) return null
  return { field, operator, value }
}

function normalizeRule(raw: unknown): CustomRule | null {
  if (!isPlainObject(raw)) return null
  const id = asText(raw.id)
  const tendency = safeTendency(raw.tendency)
  if (!id || !tendency) return null
  const conditions = Array.isArray(raw.conditions)
    ? raw.conditions.map(normalizeCondition).filter((c): c is CustomCondition => c !== null)
    : []
  if (conditions.length === 0) return null
  const weight: CustomWeight = raw.weight === 3 ? 3 : raw.weight === 2 ? 2 : 1
  return { id, tendency, enabled: raw.enabled === true, weight, conditions }
}

/** 脏数据兜底：任何输入都返回合法 store，规则表恒为数组 */
export function normalizeCustomRulesStore(raw: unknown): CustomRulesStore {
  if (!isPlainObject(raw)) return { ...DEFAULT_CUSTOM_RULES_STORE, rules: [] }
  const rules = Array.isArray(raw.rules)
    ? raw.rules.map(normalizeRule).filter((r): r is CustomRule => r !== null)
    : []
  return { version: 1, enabled: raw.enabled === true, rules }
}

export function loadCustomRules(): CustomRulesStore {
  const raw = getKV<CustomRulesStore | null>(CUSTOM_RULES_KEY, null)
  return normalizeCustomRulesStore(raw)
}

export function saveCustomRules(store: CustomRulesStore): void {
  setKV(CUSTOM_RULES_KEY, normalizeCustomRulesStore(store))
}

export function addCustomRule(input: Omit<CustomRule, 'id'>): CustomRule | null {
  const store = loadCustomRules()
  const rule = normalizeRule({ ...input, id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` })
  if (!rule) return null
  store.rules = [...store.rules, rule]
  saveCustomRules(store)
  return rule
}

export function updateCustomRule(id: string, patch: Partial<Omit<CustomRule, 'id'>>): CustomRule | null {
  const store = loadCustomRules()
  const idx = store.rules.findIndex(r => r.id === id)
  if (idx === -1) return null
  const rule = normalizeRule({ ...store.rules[idx], ...patch, id })
  if (!rule) return null
  store.rules = store.rules.map((r, i) => i === idx ? rule : r)
  saveCustomRules(store)
  return rule
}

export function removeCustomRule(id: string): boolean {
  const store = loadCustomRules()
  const next = store.rules.filter(r => r.id !== id)
  if (next.length === store.rules.length) return false
  saveCustomRules({ ...store, rules: next })
  return true
}

export function setCustomRulesEnabled(enabled: boolean): void {
  const store = loadCustomRules()
  saveCustomRules({ ...store, enabled })
}

/** 条件字段 → 已填中文值（枚举翻标签，自由文本原样） */
function fieldValue(ctx: DifferentiationContext, field: string): string {
  const label = (key: string, v: string | undefined): string => {
    if (!v) return ''
    return LABEL_MAPS[key]?.[v] ?? v
  }
  const ins = ctx.latest.inspection?.inspection
  const aus = ctx.latest.auscultation?.auscultation
  const inq = ctx.latest.inquiry?.inquiry
  const pal = ctx.latest.palpation?.palpation
  switch (field) {
    case 'tongueCoating': return label(field, ins?.tongueCoating)
    case 'tongueBody': return label(field, ins?.tongueBody)
    case 'complexion': return label(field, ins?.complexion)
    case 'coatingColor': return label(field, ins?.coatingColor)
    case 'spirit': return label(field, ins?.spirit)
    case 'nails': return label(field, ins?.nails)
    case 'bodyShape': return label(field, ins?.bodyShape)
    case 'voiceTone': return label(field, aus?.voice?.tone)
    case 'cough': return label(field, aus?.voice?.cough)
    case 'breathing': return label(field, aus?.voice?.breathing)
    case 'hiccup': return label(field, aus?.voice?.hiccup)
    case 'breathOdor': return label(field, aus?.odor?.breath)
    case 'chiefComplaint': return inq?.chiefComplaint ?? ''
    case 'presentIllness': return inq?.presentIllness ?? ''
    case 'coldHeat': return inq?.tenQuestions?.coldHeat ?? ''
    case 'sweat': return inq?.tenQuestions?.sweat ?? ''
    case 'sleep': return inq?.tenQuestions?.sleep ?? ''
    case 'diet': return inq?.tenQuestions?.diet ?? ''
    case 'pulseSigns': return (pal?.pulseSigns ?? []).map(s => label(field, s)).join('、')
    case 'pulseStrength': return label(field, pal?.pulseStrength)
    case 'limbs': return pal?.limbs ?? ''
    case 'abdomen': return pal?.abdomen ?? ''
    case 'skin': return pal?.skin ?? ''
    case 'note': return ctx.latest.inspection?.note ?? ctx.latest.inquiry?.note ?? ctx.latest.palpation?.note ?? ''
    default: return ''
  }
}

function confidenceOfWeight(weight: CustomWeight): DifferentiationHint['confidence'] {
  if (weight >= 3) return 'high'
  if (weight === 2) return 'medium'
  return 'low'
}

/** 用户规则推导；总开关关闭 / 无启用规则时恒为空数组 */
export function deriveCustomHints(
  ctx: DifferentiationContext,
  store: CustomRulesStore,
): DifferentiationHint[] {
  if (!store.enabled) return []
  const hints: DifferentiationHint[] = []
  for (const rule of store.rules) {
    if (!rule.enabled) continue
    const evidence: EvidenceItem[] = []
    let matched = true
    for (const condition of rule.conditions) {
      const value = fieldValue(ctx, condition.field)
      const hit = condition.operator === 'contains'
        ? value.includes(condition.value)
        : value === condition.value
      if (!hit) {
        matched = false
        break
      }
      evidence.push({
        source: condition.field.startsWith('inquiry') ? 'inquiry' : 'inspection',
        field: condition.field,
        label: `自定义·${FIELD_LABEL[condition.field] ?? condition.field}`,
        value,
      })
    }
    if (!matched || evidence.length === 0) continue
    hints.push({
      id: `custom:${rule.id}`,
      tendency: rule.tendency,
      evidence,
      confidence: confidenceOfWeight(rule.weight),
    })
  }
  return hints
}
