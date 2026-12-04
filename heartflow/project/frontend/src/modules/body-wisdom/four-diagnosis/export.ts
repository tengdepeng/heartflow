// ============================================================
// T1-8 · 四诊记录本地导出（JSON + 打印 PDF）
// 零网络：只生成 Blob / 自包含 HTML，沿用照片日记的下载与打印范式。
// 只导出用户已记录的事实，不写辨证结论、不写处方。
// ============================================================

import {
  downloadBlob,
  openPrintWindow,
} from '../../anchor/photo-diary-export'
import { sceneById } from '../../photo-guide/photo-guide'
import { getLocalDateKey } from '../../../utils/time'
import {
  BODY_SHAPE_LABELS,
  BREATHING_LABELS,
  COATING_COLOR_LABELS,
  COMPLEXION_LABELS,
  COUGH_LABELS,
  DIAGNOSIS_CATEGORY_LABEL,
  DIFFERENTIATION_DISCLAIMER,
  HICCUP_LABELS,
  NAILS_LABELS,
  ODOR_LEVEL_LABELS,
  PULSE_SIGN_LABELS,
  SPIRIT_LABELS,
  STRENGTH_LABELS,
  TEN_QUESTION_LABEL,
  TONGUE_BODY_LABELS,
  TONGUE_COATING_LABELS,
  VOICE_TONE_LABELS,
} from './types'
import type { FourDiagnosisRecord } from './types'

export interface FourDiagnosisExport {
  key: 'hf:body_wisdom_four_diagnosis'
  schemaVersion: 1
  exportedAt: string
  disclaimer: string
  count: number
  records: FourDiagnosisRecord[]
}

/** 构建可再导入的纯数据备份（本地记录原样，不做归一化） */
export function buildFourDiagnosisExport(records: FourDiagnosisRecord[]): FourDiagnosisExport {
  return {
    key: 'hf:body_wisdom_four_diagnosis',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    disclaimer: DIFFERENTIATION_DISCLAIMER,
    count: records.length,
    records: records.slice(),
  }
}

/** 下载 JSON：单条传一条，批量传全部 */
export function downloadFourDiagnosisJson(records: FourDiagnosisRecord[], scope = 'all'): void {
  if (records.length === 0) return
  const payload = buildFourDiagnosisExport(records)
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `heartflow-four-diagnosis-${scope}-${getLocalDateKey()}.json`)
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function label(labels: Record<string, string>, value: string | undefined): string {
  if (!value) return ''
  return labels[value] ?? value
}

/** 记录 → 键值对（只用中文标签，不输出任何结论） */
function describeForPrint(record: FourDiagnosisRecord): Array<[string, string]> {
  const rows: Array<[string, string]> = [
    ['诊类', DIAGNOSIS_CATEGORY_LABEL[record.category]],
    ['记录时间', record.recordedAt.replace('T', ' ').slice(0, 16)],
  ]
  const push = (key: string, value: string | undefined): void => {
    if (value) rows.push([key, value])
  }

  const ins = record.inspection
  if (ins) {
    push('面色', label(COMPLEXION_LABELS, ins.complexion))
    push('舌质', label(TONGUE_BODY_LABELS, ins.tongueBody))
    push('舌苔', label(TONGUE_COATING_LABELS, ins.tongueCoating))
    push('苔色', label(COATING_COLOR_LABELS, ins.coatingColor))
    push('神态', label(SPIRIT_LABELS, ins.spirit))
    push('爪甲', label(NAILS_LABELS, ins.nails))
    push('形体', label(BODY_SHAPE_LABELS, ins.bodyShape))
  }

  const aus = record.auscultation
  if (aus) {
    push('语调', label(VOICE_TONE_LABELS, aus.voice?.tone))
    push('咳嗽', label(COUGH_LABELS, aus.voice?.cough))
    push('呼吸', label(BREATHING_LABELS, aus.voice?.breathing))
    push('呃逆', label(HICCUP_LABELS, aus.voice?.hiccup))
    push('口气', label(ODOR_LEVEL_LABELS, aus.odor?.breath))
    push('汗味', label(ODOR_LEVEL_LABELS, aus.odor?.sweat))
    push('二便气味', label(ODOR_LEVEL_LABELS, aus.odor?.excreta))
    push('分泌物气味', label(ODOR_LEVEL_LABELS, aus.odor?.secretion))
  }

  const inq = record.inquiry
  if (inq) {
    push('主诉', inq.chiefComplaint)
    push('现病史', inq.presentIllness)
    push('既往史', inq.pastHistory)
    push('过敏史', inq.allergyHistory)
    for (const [key, text] of Object.entries(inq.tenQuestions ?? {})) {
      push(TEN_QUESTION_LABEL[key as keyof typeof TEN_QUESTION_LABEL] ?? key, text)
    }
  }

  const pal = record.palpation
  if (pal) {
    push('脉象', (pal.pulseSigns ?? []).map(s => label(PULSE_SIGN_LABELS, s)).join('、'))
    push('脉力', label(STRENGTH_LABELS, pal.pulseStrength))
    for (const part of ['cun', 'guan', 'chi'] as const) {
      const section = pal.cunGuanChi?.[part]
      const partName = part === 'cun' ? '寸' : part === 'guan' ? '关' : '尺'
      push(partName, [
        ...(section?.pulseSigns ?? []).map(s => label(PULSE_SIGN_LABELS, s)),
        label(STRENGTH_LABELS, section?.strength),
      ].filter(Boolean).join('、'))
    }
    push('按诊·腹部', pal.abdomen)
    push('按诊·肌肤', pal.skin)
    push('按诊·手足', pal.limbs)
  }

  push('取景引用', (record.photoRefs ?? []).map(r => sceneById(r.sceneId).label).join('、'))
  push('备注', record.note)
  return rows
}

/** 自包含打印 HTML：无外部资源，直接交给浏览器打印为 PDF */
export function buildFourDiagnosisPrintHtml(records: FourDiagnosisRecord[]): string {
  const sections = records.map((record) => {
    const rows = describeForPrint(record)
      .map(([key, value]) => `<div class="row"><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`)
      .join('')
    return `<section class="page"><h2>${escapeHtml(DIAGNOSIS_CATEGORY_LABEL[record.category])}记录</h2><dl>${rows}</dl></section>`
  })
  return (
    '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8" />' +
    '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
    '<title>Heartflow 四诊记录</title><style>' +
    '*{box-sizing:border-box;margin:0;padding:0;}' +
    'body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#fff;color:#1a1a1a;}' +
    '.page{padding:24px 20px;min-height:100vh;page-break-after:always;}' +
    'h2{font-size:20px;margin-bottom:14px;}' +
    '.row{display:grid;grid-template-columns:120px 1fr;gap:12px;padding:6px 0;border-bottom:1px solid #eee;font-size:14px;}' +
    'dt{color:#666;}dd{white-space:pre-wrap;}' +
    '.disclaimer{margin-top:18px;font-size:12px;color:#888;}' +
    '@media print{.page{page-break-after:always;}}' +
    '</style></head><body>' +
    sections.join('') +
    `<p class="disclaimer">${escapeHtml(DIFFERENTIATION_DISCLAIMER)}</p>` +
    '</body></html>'
  )
}

/** 打印 / 另存 PDF；弹窗被拦截时返回 false 由 UI 降级提示 */
export function printFourDiagnosis(records: FourDiagnosisRecord[]): boolean {
  if (records.length === 0) return false
  return openPrintWindow(buildFourDiagnosisPrintHtml(records))
}
