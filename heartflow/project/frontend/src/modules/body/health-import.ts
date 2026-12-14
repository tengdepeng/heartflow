// ============================================================
// 身体温室 · CSV 健康数据导入（#118）
// ------------------------------------------------------------
// 通用 CSV 列映射 + 体重 / 血压 / CGM 三个模板。
// 去重键 = (source, externalId, measuredAt)；每条记录保留 rawRef。
// 导入前过硬授权门禁（#117），成功后落批次审计，可按批次整批撤销。
// Apple Health XML / Health Connect JSON 留到下一刀。
// ============================================================

import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import { BODY_STORAGE_KEYS } from './types'
import type { BodyMetric, BodyMetricType } from './types'
import { requireConsent } from './privacy-consent'
import type { SensitiveField } from './privacy-consent'
import { recordImportBatch } from './import-audit'
import type { DataAuditBatch } from './import-audit'

export type HealthImportTemplate = 'weight' | 'bloodPressure' | 'cgm' | 'custom'
export type MappingKey = 'measuredAt' | 'primary' | 'secondary' | 'unit' | 'note' | 'externalId'

export interface ColumnMapping {
  measuredAt?: string
  primary?: string
  secondary?: string
  unit?: string
  note?: string
  externalId?: string
}

export interface TemplateFieldSpec {
  key: MappingKey
  label: string
  aliases: string[]
  required: boolean
}

export interface HealthImportTemplateSpec {
  id: HealthImportTemplate
  label: string
  hint: string
  metricType: BodyMetricType
  defaultUnit: string
  sensitiveField: SensitiveField
  fields: TemplateFieldSpec[]
}

const MEASURED_AT_ALIASES = [
  'date', 'time', 'timestamp', 'measuredat', 'measurementdate',
  '日期', '时间', '测量时间', '记录时间',
]
const EXTERNAL_ID_ALIASES = [
  'id', 'externalid', '编号', '记录id', '外部id',
]

export const HEALTH_IMPORT_TEMPLATES: Record<HealthImportTemplate, HealthImportTemplateSpec> = {
  weight: {
    id: 'weight',
    label: '体重',
    hint: '体重必填；体脂率可选，会写进备注，不单独造指标。',
    metricType: 'weight',
    defaultUnit: 'kg',
    sensitiveField: 'weight',
    fields: [
      { key: 'measuredAt', label: '测量时间', aliases: MEASURED_AT_ALIASES, required: true },
      { key: 'primary', label: '体重', aliases: ['weight', '体重', '体重kg', 'kg'], required: true },
      { key: 'secondary', label: '体脂率（可选）', aliases: ['bodyfat', '体脂', '体脂率', 'fat'], required: false },
      { key: 'externalId', label: '外部 ID（可选）', aliases: EXTERNAL_ID_ALIASES, required: false },
      { key: 'note', label: '备注（可选）', aliases: ['note', '备注', '说明'], required: false },
    ],
  },
  bloodPressure: {
    id: 'bloodPressure',
    label: '血压',
    hint: '收缩压 / 舒张压成对；心率写进备注，不伪装成独立指标。',
    metricType: 'custom',
    defaultUnit: 'mmHg',
    sensitiveField: 'bloodPressure',
    fields: [
      { key: 'measuredAt', label: '测量时间', aliases: MEASURED_AT_ALIASES, required: true },
      { key: 'primary', label: '收缩压', aliases: ['systolic', 'sbp', '收缩压', '高压'], required: true },
      { key: 'secondary', label: '舒张压', aliases: ['diastolic', 'dbp', '舒张压', '低压'], required: true },
      { key: 'note', label: '心率 / 备注（可选）', aliases: ['pulse', 'heartrate', '心率', '脉搏', 'note', '备注'], required: false },
      { key: 'externalId', label: '外部 ID（可选）', aliases: EXTERNAL_ID_ALIASES, required: false },
    ],
  },
  cgm: {
    id: 'cgm',
    label: '持续血糖（CGM）',
    hint: '读数必填；单位列可写 mmol/L 或 mg/dL，会原样保留。',
    metricType: 'custom',
    defaultUnit: 'mmol/L',
    sensitiveField: 'cgm',
    fields: [
      { key: 'measuredAt', label: '测量时间', aliases: MEASURED_AT_ALIASES, required: true },
      { key: 'primary', label: '血糖读数', aliases: ['glucose', 'bloodglucose', 'cgm', '血糖', '葡萄糖'], required: true },
      { key: 'unit', label: '单位（可选）', aliases: ['unit', '单位'], required: false },
      { key: 'externalId', label: '外部 ID（可选）', aliases: EXTERNAL_ID_ALIASES, required: false },
      { key: 'note', label: '备注（可选）', aliases: ['note', '备注', '说明'], required: false },
    ],
  },
  custom: {
    id: 'custom',
    label: '自定义列映射',
    hint: '不套模板，自己指定时间列与数值列；作为自定义指标落库。',
    metricType: 'custom',
    defaultUnit: '',
    sensitiveField: 'weight',
    fields: [
      { key: 'measuredAt', label: '测量时间', aliases: MEASURED_AT_ALIASES, required: true },
      { key: 'primary', label: '数值', aliases: ['value', '数值', '读数'], required: true },
      { key: 'secondary', label: '第二数值（可选）', aliases: [], required: false },
      { key: 'unit', label: '单位（可选）', aliases: ['unit', '单位'], required: false },
      { key: 'externalId', label: '外部 ID（可选）', aliases: EXTERNAL_ID_ALIASES, required: false },
      { key: 'note', label: '备注（可选）', aliases: ['note', '备注', '说明'], required: false },
    ],
  },
}

export const HEALTH_IMPORT_TEMPLATE_LIST = Object.values(HEALTH_IMPORT_TEMPLATES)

/** 该模板需要的授权字段；导入前交给 #117 的硬门禁。 */
export function fieldsForTemplate(template: HealthImportTemplate): SensitiveField[] {
  return [HEALTH_IMPORT_TEMPLATES[template].sensitiveField]
}

export interface CsvTable {
  headers: string[]
  rows: string[][]
}

export interface CsvRowIssue {
  row: number
  message: string
}

export interface HealthImportRow {
  sourceRow: number
  externalId: string
  measuredAt: string
  localDate: string
  primary: number
  secondary?: number
  unit: string
  note?: string
  raw: Record<string, string>
}

export interface HealthImportPreview {
  table: CsvTable
  mapping: ColumnMapping
  rows: HealthImportRow[]
  issues: CsvRowIssue[]
}

export interface HealthImportOptions {
  template: HealthImportTemplate
  mapping?: ColumnMapping
  source?: string
  delimiter?: string
}

export interface ImportedBodyMetric extends BodyMetric {
  externalId: string
  rawRef: {
    source: string
    externalId: string
    row: number
    template: HealthImportTemplate
  }
}

export interface HealthImportResult extends HealthImportPreview {
  source: string
  imported: ImportedBodyMetric[]
  duplicates: string[]
  batch: DataAuditBatch
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-()（）\[\]【】：:]/g, '')
}

/** 根据首行估算分隔符；只在逗号 / 分号 / 制表符里选。 */
export function detectDelimiter(text: string): string {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  const candidates = [',', ';', '\t']
  let best = ','
  let bestCount = 0
  for (const d of candidates) {
    const count = firstLine.split(d).length - 1
    if (count > bestCount) {
      best = d
      bestCount = count
    }
  }
  return best
}

/** 自研 CSV 解析：支持引号包裹、转义双引号、字段内换行、CRLF 与 BOM。 */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): CsvTable {
  const src = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  const pushField = () => { row.push(field); field = '' }
  const pushRow = () => {
    pushField()
    if (row.some((cell) => cell.trim() !== '')) rows.push(row)
    row = []
  }

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"' && field === '') {
      quoted = true
    } else if (ch === delimiter) {
      pushField()
    } else if (ch === '\n') {
      pushRow()
    } else if (ch === '\r') {
      if (src[i + 1] !== '\n') pushRow()
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length) pushRow()
  if (!rows.length) return { headers: [], rows: [] }
  return { headers: rows[0].map((h) => h.trim()), rows: rows.slice(1) }
}

/** 按模板别名自动匹配表头；用户可在 UI 里覆盖任意一列。 */
export function autoMap(headers: readonly string[], template: HealthImportTemplate): ColumnMapping {
  const mapping: ColumnMapping = {}
  const spec = HEALTH_IMPORT_TEMPLATES[template]
  for (const field of spec.fields) {
    const index = headers.findIndex((header) => {
      const h = normalizeHeader(header)
      return field.aliases.some((alias) => {
        const a = normalizeHeader(alias)
        return h === a || h.includes(a)
      })
    })
    if (index >= 0) mapping[field.key] = headers[index]
  }
  return mapping
}

function parseMeasuredAt(raw: string): { measuredAt: string; localDate: string } | null {
  const s = raw.trim()
  if (!s) return null
  let d: Date
  if (/^\d{10}$/.test(s)) {
    d = new Date(Number(s) * 1000)
  } else if (/^\d{13}$/.test(s)) {
    d = new Date(Number(s))
  } else if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(s)) {
    const [y, m, day] = s.split(/[-/]/).map(Number)
    d = new Date(y, m - 1, day)
  } else {
    const normalized = s.replace('/', '-').replace(' ', 'T')
    d = new Date(normalized)
  }
  if (Number.isNaN(d.getTime())) return null
  return { measuredAt: d.toISOString(), localDate: getLocalDateKey(d) }
}

function parseNumber(raw: string | undefined): number | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  const match = raw.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
  if (!match) return undefined
  const n = Number(match[0])
  return Number.isFinite(n) ? n : undefined
}

function cell(row: string[], headers: readonly string[], column?: string): string {
  if (!column) return ''
  const index = headers.indexOf(column)
  return index >= 0 ? (row[index] ?? '').trim() : ''
}

/** 只做解析与列映射，不读授权、不写存储；供 UI 预览。 */
export function previewHealthCsv(text: string, options: HealthImportOptions): HealthImportPreview {
  const table = parseCsv(text, options.delimiter || undefined)
  const mapping: ColumnMapping = { ...autoMap(table.headers, options.template), ...(options.mapping ?? {}) }
  const spec = HEALTH_IMPORT_TEMPLATES[options.template]
  const issues: CsvRowIssue[] = []

  const missing = spec.fields.filter((f) => f.required && !mapping[f.key])
  if (missing.length) {
    return {
      table,
      mapping,
      rows: [],
      issues: [{ row: 0, message: `缺少必填列映射：${missing.map((f) => f.label).join('、')}` }],
    }
  }
  if (!table.rows.length) {
    return { table, mapping, rows: [], issues: [{ row: 0, message: 'CSV 没有数据行' }] }
  }

  const source = options.source?.trim() || 'csv'
  const rows: HealthImportRow[] = []
  table.rows.forEach((cells, i) => {
    const rowNumber = i + 2
    const raw: Record<string, string> = {}
    table.headers.forEach((h, idx) => { raw[h] = cells[idx] ?? '' })
    const at = parseMeasuredAt(cell(cells, table.headers, mapping.measuredAt))
    if (!at) {
      issues.push({ row: rowNumber, message: '测量时间无法识别' })
      return
    }
    const primary = parseNumber(cell(cells, table.headers, mapping.primary))
    if (primary === undefined) {
      issues.push({ row: rowNumber, message: `${spec.fields.find((f) => f.key === 'primary')?.label ?? '数值'} 不是有效数字` })
      return
    }
    const secondary = parseNumber(cell(cells, table.headers, mapping.secondary))
    const mappedExternalId = cell(cells, table.headers, mapping.externalId)
    const row: HealthImportRow = {
      sourceRow: rowNumber,
      externalId: mappedExternalId || `${source}:${rowNumber}`,
      measuredAt: at.measuredAt,
      localDate: at.localDate,
      primary,
      unit: cell(cells, table.headers, mapping.unit) || spec.defaultUnit,
      raw,
    }
    if (secondary !== undefined) row.secondary = secondary
    const note = cell(cells, table.headers, mapping.note)
    if (note) row.note = note
    rows.push(row)
  })

  return { table, mapping, rows, issues }
}

function fnv1a(input: string, seed: number): number {
  let h = seed >>> 0
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function stableId(source: string, externalId: string, measuredAt: string): string {
  const a = fnv1a(`${source}|${externalId}|${measuredAt}`, 0x811c9dc5)
  const b = fnv1a(`${measuredAt}|${externalId}|${source}`, 0x01000193)
  return `imp_${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`
}

function dedupeKey(source: string, externalId: string, measuredAt: string): string {
  return `${source}|${externalId}|${measuredAt}`
}

function readMetrics(): BodyMetric[] {
  const raw = storage.getKV<unknown>(BODY_STORAGE_KEYS.metrics, null)
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? JSON.parse(raw) : []
  if (!Array.isArray(list)) return []
  return list.filter((m): m is BodyMetric => !!m && typeof m === 'object' && typeof m.id === 'string')
}

function composeNote(template: HealthImportTemplate, row: HealthImportRow): string | undefined {
  const parts: string[] = []
  if (row.secondary !== undefined) {
    if (template === 'weight') parts.push(`体脂 ${row.secondary}%`)
    else if (template === 'bloodPressure') parts.push(`舒张压 ${row.secondary} mmHg`)
    else parts.push(`次值 ${row.secondary}`)
  }
  if (row.note) parts.push(row.note)
  return parts.length ? parts.join(' · ') : undefined
}

function toMetric(
  template: HealthImportTemplate,
  source: string,
  row: HealthImportRow,
): ImportedBodyMetric {
  const spec = HEALTH_IMPORT_TEMPLATES[template]
  const metric: ImportedBodyMetric = {
    id: stableId(source, row.externalId, row.measuredAt),
    type: spec.metricType,
    value: row.primary,
    unit: row.unit,
    timestamp: row.measuredAt,
    date: row.localDate,
    externalId: row.externalId,
    rawRef: {
      source,
      externalId: row.externalId,
      row: row.sourceRow,
      template,
    },
  }
  const note = composeNote(template, row)
  if (note) metric.note = note
  return metric
}

/**
 * 解析 → 去重 → 写指标 → 记审计。任一步的授权缺失都会抛错，不静默降级。
 * 去重键 (source, externalId, measuredAt) 与稳定 id 一一对应，重复导入不产生新行。
 */
export function importHealthCsv(text: string, options: HealthImportOptions): HealthImportResult {
  const source = options.source?.trim() || 'csv'
  const fields = fieldsForTemplate(options.template)
  requireConsent('import', fields)

  const preview = previewHealthCsv(text, { ...options, source })
  const existing = readMetrics()
  const seen = new Set<string>()
  for (const m of existing) {
    const rawSource = m.rawRef?.source
    if (!m.externalId || !rawSource || !m.timestamp) continue
    seen.add(dedupeKey(rawSource, m.externalId, m.timestamp))
  }

  const imported: ImportedBodyMetric[] = []
  const duplicates: string[] = []
  for (const row of preview.rows) {
    const key = dedupeKey(source, row.externalId, row.measuredAt)
    if (seen.has(key)) {
      duplicates.push(row.externalId)
      continue
    }
    const metric = toMetric(options.template, source, row)
    seen.add(key)
    imported.push(metric)
  }

  storage.setKV(BODY_STORAGE_KEYS.metrics, [...existing, ...imported])
  const batch = recordImportBatch({
    source,
    fields,
    count: imported.length,
    records: imported.map((m) => ({ key: BODY_STORAGE_KEYS.metrics, id: m.id })),
    note: `${HEALTH_IMPORT_TEMPLATES[options.template].label}模板${preview.issues.length ? ` · ${preview.issues.length} 行跳过` : ''}`,
  })

  return { ...preview, source, imported, duplicates, batch }
}
