// ============================================================
// 四诊模块统一导出（对外 API 门面）
// ============================================================

export * from './types'
export { captureDraftNote, appendCaptureDraft } from './capture-draft'
export * from './export'
export * from './custom-rules'
export {
  loadFourDiagnosis,
  listRecords,
  addRecord,
  updateRecord,
  removeRecord,
  normalizeFourDiagnosis,
} from './storage'
export {
  DIFFERENTIATION_RULES,
  deriveHints,
  buildDifferentiationContext,
  evidenceSourceLabel,
} from './differentiation'
