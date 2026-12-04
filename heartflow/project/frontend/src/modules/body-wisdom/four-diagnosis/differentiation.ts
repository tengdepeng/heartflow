// ============================================================
// 辨证规则引擎（纯函数）
// 只输出「证据 → 倾向」，措辞固定为「倾向/可能/供参考」；
// 不输出疾病诊断名词、不给用药与剂量、不替代医师判断。
// ============================================================

import {
  COMPLEXION_LABELS,
  DIAGNOSIS_CATEGORY_LABEL,
  FOUR_DIAGNOSIS_FIELD_LABEL,
  PULSE_SIGN_LABELS,
  TONGUE_BODY_LABELS,
  TONGUE_COATING_LABELS,
} from './types'
import { CONSTITUTION_META } from '../types'
import type {
  DifferentiationContext,
  DifferentiationHint,
  DifferentiationRule,
  DiagnosisCategory,
  EvidenceItem,
  FourDiagnosisRecord,
} from './types'

/** 文本是否包含任一关键词 */
function includesAny(text: string | undefined, keywords: readonly string[]): boolean {
  if (!text) return false
  return keywords.some(k => text.includes(k))
}

/** 由证据条数推导置信度（只描述提示强弱，不代表诊断把握） */
function confidenceOf(count: number): DifferentiationHint['confidence'] {
  if (count >= 2) return 'medium'
  return 'low'
}

/** 把四类记录的最近一条抽成索引（入参通常已按时间倒序） */
export function buildDifferentiationContext(
  records: FourDiagnosisRecord[],
  constitution: DifferentiationContext['constitution'],
  meridianRecords: DifferentiationContext['meridianRecords'],
): DifferentiationContext {
  const latest: DifferentiationContext['latest'] = {}
  for (const record of records) {
    if (!latest[record.category]) latest[record.category] = record
  }
  return { latest, allRecords: records, constitution, meridianRecords }
}

/** 望诊证据项 */
function inspectionEvidence(record: FourDiagnosisRecord, field: string, value: string): EvidenceItem {
  return {
    source: 'inspection',
    field,
    label: `望诊·${FOUR_DIAGNOSIS_FIELD_LABEL[field] ?? field}`,
    value,
    recordId: record.id,
  }
}

/** 切诊证据项 */
function palpationEvidence(record: FourDiagnosisRecord, field: string, value: string): EvidenceItem {
  return {
    source: 'palpation',
    field,
    label: `切诊·${FOUR_DIAGNOSIS_FIELD_LABEL[field] ?? field}`,
    value,
    recordId: record.id,
  }
}

/** 问诊证据项 */
function inquiryEvidence(record: FourDiagnosisRecord, field: string, value: string): EvidenceItem {
  return {
    source: 'inquiry',
    field,
    label: `问诊·${FOUR_DIAGNOSIS_FIELD_LABEL[field] ?? field}`,
    value,
    recordId: record.id,
  }
}

/** 内置规则表：全部只给倾向，附可追溯证据 */
export const DIFFERENTIATION_RULES: readonly DifferentiationRule[] = [
  {
    id: 'rule-damp-heat',
    tendency: '湿热倾向',
    match(ctx) {
      const coating = ctx.latest.inspection?.inspection?.tongueCoating
      return coating === 'thick-greasy' || coating === 'yellow-greasy'
    },
    evidence(ctx) {
      const record = ctx.latest.inspection
      const coating = record?.inspection?.tongueCoating
      if (!record || !coating) return []
      return [inspectionEvidence(record, 'tongueCoating', TONGUE_COATING_LABELS[coating] ?? coating)]
    },
  },
  {
    id: 'rule-blood-stasis',
    tendency: '血瘀倾向',
    match(ctx) {
      return ctx.latest.inspection?.inspection?.tongueBody === 'purple-dark'
    },
    evidence(ctx) {
      const record = ctx.latest.inspection
      const body = record?.inspection?.tongueBody
      if (!record || !body) return []
      return [inspectionEvidence(record, 'tongueBody', TONGUE_BODY_LABELS[body] ?? body)]
    },
  },
  {
    id: 'rule-yang-deficiency',
    tendency: '阳虚倾向',
    match(ctx) {
      const coldHeat = ctx.latest.inquiry?.inquiry?.tenQuestions?.coldHeat
      const limbs = ctx.latest.palpation?.palpation?.limbs
      return includesAny(coldHeat, ['畏寒', '怕冷', '恶寒']) && includesAny(limbs, ['凉', '冷', '不温'])
    },
    evidence(ctx) {
      const items: EvidenceItem[] = []
      const inquiry = ctx.latest.inquiry
      const coldHeat = inquiry?.inquiry?.tenQuestions?.coldHeat
      if (inquiry && coldHeat) items.push(inquiryEvidence(inquiry, 'coldHeat', `寒热：${coldHeat}`))
      const palp = ctx.latest.palpation
      const limbs = palp?.palpation?.limbs
      if (palp && limbs) items.push(palpationEvidence(palp, 'limbs', `手足：${limbs}`))
      return items
    },
  },
  {
    id: 'rule-qi-stagnation',
    tendency: '气郁倾向',
    match(ctx) {
      return (ctx.latest.palpation?.palpation?.pulseSigns ?? []).includes('wiry')
    },
    evidence(ctx) {
      const record = ctx.latest.palpation
      const signs = record?.palpation?.pulseSigns ?? []
      if (!record || signs.length === 0) return []
      return [palpationEvidence(record, 'pulseSigns', signs.map(s => PULSE_SIGN_LABELS[s] ?? s).join('、'))]
    },
  },
  {
    id: 'rule-qi-deficiency',
    tendency: '气虚倾向',
    match(ctx) {
      const complexion = ctx.latest.inspection?.inspection?.complexion
      if (complexion !== 'sallow') return false
      const inquiry = ctx.latest.inquiry?.inquiry
      const text = [
        inquiry?.chiefComplaint,
        inquiry?.presentIllness,
        inquiry?.tenQuestions?.coldHeat,
        inquiry?.tenQuestions?.headBody,
      ].join(' ')
      return includesAny(text, ['气短', '乏力', '少气'])
    },
    evidence(ctx) {
      const items: EvidenceItem[] = []
      const inspection = ctx.latest.inspection
      const complexion = inspection?.inspection?.complexion
      if (inspection && complexion) {
        items.push(inspectionEvidence(inspection, 'complexion', COMPLEXION_LABELS[complexion] ?? complexion))
      }
      const inquiry = ctx.latest.inquiry
      const complaint = inquiry?.inquiry?.chiefComplaint || inquiry?.inquiry?.presentIllness
      if (inquiry && complaint) items.push(inquiryEvidence(inquiry, 'chiefComplaint', complaint))
      return items
    },
  },
  {
    id: 'rule-constitution-tendency',
    tendency: '', // 运行时由体质标签填充
    match(ctx) {
      return ctx.constitution !== null
    },
    evidence(ctx) {
      const c = ctx.constitution
      if (!c) return []
      return [{
        source: 'constitution',
        field: 'type',
        label: '体质画像·主体质',
        value: c.label || CONSTITUTION_META[c.type]?.label || c.type,
      }]
    },
  },
]

/** 依据规则表计算倾向提示（门禁由调用方负责，此处不判断是否启用） */
export function deriveHints(ctx: DifferentiationContext): DifferentiationHint[] {
  const hints: DifferentiationHint[] = []

  for (const rule of DIFFERENTIATION_RULES) {
    if (!rule.match(ctx)) continue
    const evidence = rule.evidence(ctx)
    if (evidence.length === 0) continue

    let tendency = rule.tendency
    if (rule.id === 'rule-constitution-tendency' && ctx.constitution) {
      // 只加「倾向」二字，不输出诊断名词、不涉及调理剂量。
      const label = CONSTITUTION_META[ctx.constitution.type]?.label ?? ctx.constitution.label
      tendency = `${label}倾向`
    }

    hints.push({
      id: rule.id,
      tendency,
      evidence,
      confidence: confidenceOf(evidence.length),
    })
  }

  return hints
}

/** 给出每条证据的「诊类」中文标签，供 UI 展示来源（不影响提示内容） */
export function evidenceSourceLabel(source: EvidenceItem['source']): string {
  if (source === 'constitution') return '体质'
  if (source === 'meridian') return '经络'
  return DIAGNOSIS_CATEGORY_LABEL[source as DiagnosisCategory] ?? source
}
