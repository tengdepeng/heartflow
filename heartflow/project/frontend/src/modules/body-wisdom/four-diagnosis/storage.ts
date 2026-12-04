// ============================================================
// 四诊聚合存储 · 读-改-写 CRUD
// 单一键 hf:body_wisdom_four_diagnosis；getKV 返回浅拷贝，写操作一律
// load → 改 records → setKV 整体写回，禁止直接 push 返回值。
// ============================================================

import { getKV, setKV } from '../../../engine/storage/kv'
import {
  BREATHING_LABELS,
  BODY_SHAPE_LABELS,
  COATING_COLOR_LABELS,
  COUGH_LABELS,
  DEFAULT_FOUR_DIAGNOSIS_STORE,
  DIAGNOSIS_CATEGORIES,
  FOUR_DIAGNOSIS_STORAGE_KEY,
  HICCUP_LABELS,
  NAILS_LABELS,
  ODOR_LEVEL_LABELS,
  PULSE_SIGN_LABELS,
  SPIRIT_LABELS,
  STRENGTH_LABELS,
  TEN_QUESTION_KEYS,
  TONGUE_BODY_LABELS,
  TONGUE_COATING_LABELS,
  VOICE_TONE_LABELS,
  COMPLEXION_LABELS,
} from './types'
import type {
  AuscultationFields,
  CunGuanChi,
  DiagnosisCategory,
  FourDiagnosisRecord,
  FourDiagnosisStore,
  InspectionFields,
  InquiryFields,
  PalpationFields,
  PhotoRef,
  PulseSign,
  TenQuestionKey,
} from './types'

/** 是否普通对象（非数组、非 null） */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 非空字符串 */
function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** 枚举守卫：非法值一律丢弃 */
function oneOf<T extends string>(value: unknown, allowed: readonly string[]): T | undefined {
  return typeof value === 'string' && allowed.includes(value) ? (value as T) : undefined
}

/** 枚举数组守卫：过滤非法项；全非法返回 undefined */
function enumList<T extends string>(value: unknown, allowed: readonly string[]): T[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: T[] = []
  for (const item of value) {
    const hit = oneOf<T>(item, allowed)
    if (hit !== undefined) out.push(hit)
  }
  return out.length > 0 ? out : undefined
}

/** 把枚举字段写进目标对象（仅写入合法值） */
function assignEnum(
  target: Record<string, unknown>,
  key: string,
  source: Record<string, unknown>,
  allowed: readonly string[],
): void {
  const hit = oneOf(source[key], allowed)
  if (hit !== undefined) target[key] = hit
}

/** 把字符串字段写进目标对象（仅写入非空字符串） */
function assignText(target: Record<string, unknown>, key: string, source: Record<string, unknown>): void {
  const hit = asString(source[key])
  if (hit !== undefined) target[key] = hit
}

function normalizeInspection(raw: unknown): InspectionFields | undefined {
  if (!isPlainObject(raw)) return undefined
  const out: InspectionFields = {}
  const bag = out as unknown as Record<string, unknown>
  assignEnum(bag, 'complexion', raw, Object.keys(COMPLEXION_LABELS))
  assignEnum(bag, 'tongueBody', raw, Object.keys(TONGUE_BODY_LABELS))
  assignEnum(bag, 'tongueCoating', raw, Object.keys(TONGUE_COATING_LABELS))
  assignEnum(bag, 'coatingColor', raw, Object.keys(COATING_COLOR_LABELS))
  assignEnum(bag, 'spirit', raw, Object.keys(SPIRIT_LABELS))
  assignEnum(bag, 'nails', raw, Object.keys(NAILS_LABELS))
  assignEnum(bag, 'bodyShape', raw, Object.keys(BODY_SHAPE_LABELS))
  return Object.keys(out).length > 0 ? out : undefined
}

function normalizeAuscultation(raw: unknown): AuscultationFields | undefined {
  if (!isPlainObject(raw)) return undefined
  const out: AuscultationFields = {}

  if (isPlainObject(raw.voice)) {
    const voice: NonNullable<AuscultationFields['voice']> = {}
    const bag = voice as unknown as Record<string, unknown>
    assignEnum(bag, 'tone', raw.voice, Object.keys(VOICE_TONE_LABELS))
    assignEnum(bag, 'cough', raw.voice, Object.keys(COUGH_LABELS))
    assignEnum(bag, 'breathing', raw.voice, Object.keys(BREATHING_LABELS))
    assignEnum(bag, 'hiccup', raw.voice, Object.keys(HICCUP_LABELS))
    if (Object.keys(voice).length > 0) out.voice = voice
  }

  if (isPlainObject(raw.odor)) {
    const odor: NonNullable<AuscultationFields['odor']> = {}
    const bag = odor as unknown as Record<string, unknown>
    assignEnum(bag, 'breath', raw.odor, Object.keys(ODOR_LEVEL_LABELS))
    assignEnum(bag, 'sweat', raw.odor, Object.keys(ODOR_LEVEL_LABELS))
    assignEnum(bag, 'excreta', raw.odor, Object.keys(ODOR_LEVEL_LABELS))
    assignEnum(bag, 'secretion', raw.odor, Object.keys(ODOR_LEVEL_LABELS))
    if (Object.keys(odor).length > 0) out.odor = odor
  }

  return Object.keys(out).length > 0 ? out : undefined
}

function normalizeInquiry(raw: unknown): InquiryFields | undefined {
  if (!isPlainObject(raw)) return undefined
  const out: InquiryFields = {}
  const bag = out as unknown as Record<string, unknown>
  assignText(bag, 'chiefComplaint', raw)
  assignText(bag, 'presentIllness', raw)
  assignText(bag, 'pastHistory', raw)
  assignText(bag, 'allergyHistory', raw)
  assignText(bag, 'constitutionRef', raw)

  if (isPlainObject(raw.tenQuestions)) {
    const questions: Partial<Record<TenQuestionKey, string>> = {}
    const qBag = questions as unknown as Record<string, string | undefined>
    for (const key of TEN_QUESTION_KEYS) {
      const text = asString(raw.tenQuestions[key])
      if (text !== undefined) qBag[key] = text
    }
    if (Object.keys(questions).length > 0) out.tenQuestions = questions
  }

  if (Array.isArray(raw.symptomRefs)) {
    const refs = raw.symptomRefs.filter((r): r is string => typeof r === 'string' && r.length > 0)
    if (refs.length > 0) out.symptomRefs = refs
  }

  return Object.keys(out).length > 0 ? out : undefined
}

function normalizeCunGuanChiPart(raw: unknown): CunGuanChi['cun'] | undefined {
  if (!isPlainObject(raw)) return undefined
  const out: NonNullable<CunGuanChi['cun']> = {}
  const signs = enumList<PulseSign>(raw.pulseSigns, Object.keys(PULSE_SIGN_LABELS))
  if (signs) out.pulseSigns = signs
  const strength = oneOf<'strong' | 'weak'>(raw.strength, Object.keys(STRENGTH_LABELS))
  if (strength !== undefined) out.strength = strength
  return Object.keys(out).length > 0 ? out : undefined
}

function normalizePalpation(raw: unknown): PalpationFields | undefined {
  if (!isPlainObject(raw)) return undefined
  const out: PalpationFields = {}

  const signs = enumList<PulseSign>(raw.pulseSigns, Object.keys(PULSE_SIGN_LABELS))
  if (signs) out.pulseSigns = signs
  const strength = oneOf<'strong' | 'weak'>(raw.pulseStrength, Object.keys(STRENGTH_LABELS))
  if (strength !== undefined) out.pulseStrength = strength

  if (isPlainObject(raw.cunGuanChi)) {
    const cgc: CunGuanChi = {}
    const cun = normalizeCunGuanChiPart(raw.cunGuanChi.cun)
    const guan = normalizeCunGuanChiPart(raw.cunGuanChi.guan)
    const chi = normalizeCunGuanChiPart(raw.cunGuanChi.chi)
    if (cun) cgc.cun = cun
    if (guan) cgc.guan = guan
    if (chi) cgc.chi = chi
    if (Object.keys(cgc).length > 0) out.cunGuanChi = cgc
  }

  const bag = out as unknown as Record<string, unknown>
  assignText(bag, 'abdomen', raw)
  assignText(bag, 'skin', raw)
  assignText(bag, 'limbs', raw)

  return Object.keys(out).length > 0 ? out : undefined
}

function normalizePhotoRefs(raw: unknown): PhotoRef[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: PhotoRef[] = []
  for (const item of raw) {
    if (!isPlainObject(item)) continue
    const photoId = asString(item.photoId)
    const sceneId = oneOf<PhotoRef['sceneId']>(item.sceneId, ['tongue', 'face', 'pulse'])
    if (photoId !== undefined && sceneId !== undefined) out.push({ photoId, sceneId })
  }
  return out.length > 0 ? out : undefined
}

/** 单条记录归一化：过滤非法 category / 枚举 / 非字符串 id */
function normalizeRecord(raw: unknown): FourDiagnosisRecord | null {
  if (!isPlainObject(raw)) return null
  const id = asString(raw.id)
  const category = oneOf<DiagnosisCategory>(raw.category, DIAGNOSIS_CATEGORIES)
  const recordedAt = asString(raw.recordedAt)
  if (id === undefined || category === undefined || recordedAt === undefined) return null

  const record: FourDiagnosisRecord = { id, category, recordedAt }
  const note = asString(raw.note)
  if (note !== undefined) record.note = note
  const photoRefs = normalizePhotoRefs(raw.photoRefs)
  if (photoRefs) record.photoRefs = photoRefs

  const inspection = normalizeInspection(raw.inspection)
  if (inspection) record.inspection = inspection
  const auscultation = normalizeAuscultation(raw.auscultation)
  if (auscultation) record.auscultation = auscultation
  const inquiry = normalizeInquiry(raw.inquiry)
  if (inquiry) record.inquiry = inquiry
  const palpation = normalizePalpation(raw.palpation)
  if (palpation) record.palpation = palpation

  return record
}

/** 脏数据兜底：无论传入什么，永远返回合法 store（records 恒为数组） */
export function normalizeFourDiagnosis(raw: unknown): FourDiagnosisStore {
  if (!isPlainObject(raw)) return { ...DEFAULT_FOUR_DIAGNOSIS_STORE, records: [] }
  const version = typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 1
  const updatedAt = asString(raw.updatedAt) ?? ''
  const records = Array.isArray(raw.records)
    ? raw.records.map(normalizeRecord).filter((r): r is FourDiagnosisRecord => r !== null)
    : []
  return { version, records, updatedAt }
}

/** 读取聚合存储（null 为合法中性占位，泛型必须写 | null） */
export function loadFourDiagnosis(): FourDiagnosisStore {
  const raw = getKV<FourDiagnosisStore | null>(FOUR_DIAGNOSIS_STORAGE_KEY, null)
  return normalizeFourDiagnosis(raw)
}

/** 记录列表（时间倒序，可选按诊类筛选） */
export function listRecords(category?: DiagnosisCategory): FourDiagnosisRecord[] {
  const records = loadFourDiagnosis().records
  const filtered = category === undefined ? records.slice() : records.filter(r => r.category === category)
  return filtered.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
}

/** 新增记录：读-改-写整体回填 */
export function addRecord(input: Omit<FourDiagnosisRecord, 'id' | 'recordedAt'>): FourDiagnosisRecord {
  const store = loadFourDiagnosis()
  const recordedAt = new Date().toISOString()
  const record: FourDiagnosisRecord = {
    ...input,
    id: `fd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    recordedAt,
  }
  store.records = [record, ...store.records]
  store.updatedAt = recordedAt
  setKV(FOUR_DIAGNOSIS_STORAGE_KEY, store)
  return record
}

/** 更新记录：id 不可变；找不到返回 null 且不写盘 */
export function updateRecord(id: string, patch: Partial<FourDiagnosisRecord>): FourDiagnosisRecord | null {
  const store = loadFourDiagnosis()
  const idx = store.records.findIndex(r => r.id === id)
  if (idx === -1) return null
  const next: FourDiagnosisRecord = { ...store.records[idx], ...patch, id }
  store.records[idx] = next
  store.updatedAt = new Date().toISOString()
  setKV(FOUR_DIAGNOSIS_STORAGE_KEY, store)
  return next
}

/** 删除记录：返回是否真的删掉 */
export function removeRecord(id: string): boolean {
  const store = loadFourDiagnosis()
  const before = store.records.length
  store.records = store.records.filter(r => r.id !== id)
  if (store.records.length === before) return false
  store.updatedAt = new Date().toISOString()
  setKV(FOUR_DIAGNOSIS_STORAGE_KEY, store)
  return true
}
