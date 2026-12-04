// ============================================================
// 藏象阁 · 中医四诊（望闻问切）类型定义
// 本地私有：只存结构化字段与取景元数据 id，不联网、不落原图。
// 辨证提示只给「证据→倾向」，不含疾病诊断名词与用药剂量。
// ============================================================

import type { ConstitutionAnalysis, MeridianRecord } from '../types'
import type { CaptureSceneId } from '../../photo-guide/photo-guide'
import { BODY_WISDOM_STORAGE_KEYS } from '../types'

/** 四诊类别 */
export type DiagnosisCategory = 'inspection' | 'auscultation' | 'inquiry' | 'palpation' // 望 / 闻 / 问 / 切

export const DIAGNOSIS_CATEGORIES: readonly DiagnosisCategory[] = ['inspection', 'auscultation', 'inquiry', 'palpation']

export const DIAGNOSIS_CATEGORY_LABEL: Record<DiagnosisCategory, string> = {
  inspection: '望诊',
  auscultation: '闻诊',
  inquiry: '问诊',
  palpation: '切诊',
}

/** 取景元数据引用（仅存 id，不复制快照） */
export interface PhotoRef {
  photoId: string          // = CaptureRecord.id（hf:photo_captures）
  sceneId: CaptureSceneId  // 'tongue' | 'face' | 'pulse'
}

/** 望诊 */
export interface InspectionFields {
  complexion?: 'ruddy' | 'sallow' | 'dull' | 'pale' | 'cyanotic'        // 面色 红润/萎黄/晦暗/㿠白/青紫
  tongueBody?: 'pink' | 'pale' | 'red' | 'crimson' | 'purple-dark'     // 舌质 淡红/淡白/红/绛/紫暗
  tongueCoating?: 'thin-white' | 'thick-greasy' | 'yellow-greasy' | 'scanty' | 'peeled' // 舌苔 薄白/厚腻/黄腻/少苔/剥苔
  coatingColor?: 'white' | 'yellow' | 'gray-black'                    // 苔色 白/黄/灰黑
  spirit?: 'vigorous' | 'low' | 'absent'                               // 神态 有神/少神/无神
  nails?: 'ruddy' | 'pale' | 'cyanotic' | 'brittle'                    // 爪甲 红润/苍白/青紫/脆裂
  bodyShape?: 'normal' | 'overweight' | 'underweight'                  // 形体 适中/偏胖/偏瘦
}

/** 闻诊（声音 + 气味） */
export type OdorLevel = 'none' | 'mild' | 'heavy' // 无/轻/重

export interface AuscultationFields {
  voice?: {
    tone?: 'high' | 'low'
    cough?: 'none' | 'dry' | 'productive'
    breathing?: 'calm' | 'rapid'
    hiccup?: 'none' | 'present'
  }
  odor?: {
    breath?: OdorLevel
    sweat?: OdorLevel
    excreta?: OdorLevel
    secretion?: OdorLevel
  }
}

/** 问诊（自由文本 + 十问歌 + 既有数据引用） */
export type TenQuestionKey =
  | 'coldHeat' | 'sweat' | 'headBody' | 'excreta' | 'diet'
  | 'chestAbdomen' | 'eyesEars' | 'sleep' | 'thirst' | 'menstrual'

export const TEN_QUESTION_KEYS: readonly TenQuestionKey[] = [
  'coldHeat', 'sweat', 'headBody', 'excreta', 'diet',
  'chestAbdomen', 'eyesEars', 'sleep', 'thirst', 'menstrual',
]

export interface InquiryFields {
  chiefComplaint?: string
  presentIllness?: string
  pastHistory?: string
  allergyHistory?: string
  tenQuestions?: Partial<Record<TenQuestionKey, string>>
  constitutionRef?: string  // 引用 BODY_WISDOM_STORAGE_KEYS.CONSTITUTION 记录的 analyzedAt（ISO 字符串）
  symptomRefs?: string[]    // 引用 hf:body_logs 中症状 log 的 id
}

/** 切诊 */
export type PulseSign = 'floating' | 'deep' | 'slow' | 'rapid' | 'slippery' | 'choppy' | 'wiry' | 'thready' // 浮沉迟数滑涩弦细

export interface CunGuanChi {
  cun?: { pulseSigns?: PulseSign[]; strength?: 'strong' | 'weak' }
  guan?: { pulseSigns?: PulseSign[]; strength?: 'strong' | 'weak' }
  chi?: { pulseSigns?: PulseSign[]; strength?: 'strong' | 'weak' }
}

export interface PalpationFields {
  pulseSigns?: PulseSign[]           // 多选
  pulseStrength?: 'strong' | 'weak'  // 有力/无力
  cunGuanChi?: CunGuanChi
  abdomen?: string
  skin?: string
  limbs?: string                     // 腹部软硬/压痛、肌肤冷热、手足温凉（选填）
}

/** 单条四诊记录 */
export interface FourDiagnosisRecord {
  id: string
  category: DiagnosisCategory
  recordedAt: string   // ISO 8601 UTC
  note?: string
  photoRefs?: PhotoRef[]
  inspection?: InspectionFields
  auscultation?: AuscultationFields
  inquiry?: InquiryFields
  palpation?: PalpationFields
}

/** 聚合存储 schema（单一键） */
export interface FourDiagnosisStore {
  version: number      // 现为 1
  records: FourDiagnosisRecord[]
  updatedAt: string
}

/** 辨证证据来源 */
export type EvidenceSource = DiagnosisCategory | 'constitution' | 'meridian'

export interface EvidenceItem {
  source: EvidenceSource
  field: string        // 字段名（机器可读）
  label: string        // 中文可读字段名，如 '望诊·舌苔'
  value: string        // 观察到的值（中文标签）
  recordId?: string
}

/** 辨证倾向提示（非诊断结论） */
export interface DifferentiationHint {
  id: string
  tendency: string     // 如 '湿热倾向'（只给倾向措辞）
  evidence: EvidenceItem[]
  confidence: 'low' | 'medium' | 'high'
}

/** 规则引擎输入 */
export interface DifferentiationContext {
  latest: Partial<Record<DiagnosisCategory, FourDiagnosisRecord>> // 各类最近一条
  allRecords: FourDiagnosisRecord[]
  constitution: ConstitutionAnalysis | null
  meridianRecords: MeridianRecord[]
}

/** 规则定义 */
export interface DifferentiationRule {
  id: string
  tendency: string
  match(ctx: DifferentiationContext): boolean
  evidence(ctx: DifferentiationContext): EvidenceItem[]
}

/** 常量 */
export const FOUR_DIAGNOSIS_STORAGE_KEY = BODY_WISDOM_STORAGE_KEYS.FOUR_DIAGNOSIS
export const DEFAULT_FOUR_DIAGNOSIS_STORE: FourDiagnosisStore = { version: 1, records: [], updatedAt: '' }
export const DIFFERENTIATION_DISCLAIMER =
  '本提示由本地规则生成，仅供养生参考，不构成医疗诊断或治疗建议，如有不适请咨询专业医师'

// ------------------------------------------------------------
// 枚举中文标签（录入表单 / 历史详情 / 辨证证据共用，避免三处硬编码漂移）
// ------------------------------------------------------------

export const COMPLEXION_LABELS: Record<string, string> = {
  ruddy: '红润', sallow: '萎黄', dull: '晦暗', pale: '㿠白', cyanotic: '青紫',
}
export const TONGUE_BODY_LABELS: Record<string, string> = {
  pink: '淡红', pale: '淡白', red: '红', crimson: '绛', 'purple-dark': '紫暗',
}
export const TONGUE_COATING_LABELS: Record<string, string> = {
  'thin-white': '薄白', 'thick-greasy': '厚腻', 'yellow-greasy': '黄腻', scanty: '少苔', peeled: '剥苔',
}
export const COATING_COLOR_LABELS: Record<string, string> = {
  white: '白', yellow: '黄', 'gray-black': '灰黑',
}
export const SPIRIT_LABELS: Record<string, string> = {
  vigorous: '有神', low: '少神', absent: '无神',
}
export const NAILS_LABELS: Record<string, string> = {
  ruddy: '红润', pale: '苍白', cyanotic: '青紫', brittle: '脆裂',
}
export const BODY_SHAPE_LABELS: Record<string, string> = {
  normal: '适中', overweight: '偏胖', underweight: '偏瘦',
}
export const VOICE_TONE_LABELS: Record<string, string> = { high: '高', low: '低' }
export const COUGH_LABELS: Record<string, string> = { none: '无', dry: '干咳', productive: '有痰' }
export const BREATHING_LABELS: Record<string, string> = { calm: '平稳', rapid: '急促' }
export const HICCUP_LABELS: Record<string, string> = { none: '无', present: '有' }
export const ODOR_LEVEL_LABELS: Record<string, string> = { none: '无', mild: '轻', heavy: '重' }
export const PULSE_SIGN_LABELS: Record<string, string> = {
  floating: '浮', deep: '沉', slow: '迟', rapid: '数',
  slippery: '滑', choppy: '涩', wiry: '弦', thready: '细',
}
export const STRENGTH_LABELS: Record<string, string> = { strong: '有力', weak: '无力' }

/** 字段机器名 → 中文名（历史详情与辨证证据共用） */
export const FOUR_DIAGNOSIS_FIELD_LABEL: Record<string, string> = {
  complexion: '面色',
  tongueBody: '舌质',
  tongueCoating: '舌苔',
  coatingColor: '苔色',
  spirit: '神态',
  nails: '爪甲',
  bodyShape: '形体',
  voiceTone: '语调',
  cough: '咳嗽',
  breathing: '呼吸',
  hiccup: '呃逆',
  breathOdor: '口气',
  sweatOdor: '汗味',
  excretaOdor: '二便气味',
  secretionOdor: '分泌物气味',
  chiefComplaint: '主诉',
  presentIllness: '现病史',
  pastHistory: '既往史',
  allergyHistory: '过敏史',
  constitutionRef: '体质引用',
  symptomRefs: '症状引用',
  pulseSigns: '脉象',
  pulseStrength: '脉力',
  cun: '寸部',
  guan: '关部',
  chi: '尺部',
  abdomen: '按诊·腹部',
  skin: '按诊·肌肤',
  limbs: '按诊·手足',
  note: '备注',
}

export const TEN_QUESTION_LABEL: Record<TenQuestionKey, string> = {
  coldHeat: '寒热',
  sweat: '汗出',
  headBody: '头身',
  excreta: '二便',
  diet: '饮食',
  chestAbdomen: '胸腹',
  eyesEars: '耳目',
  sleep: '睡眠',
  thirst: '口渴',
  menstrual: '经带',
}
