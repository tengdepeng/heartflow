// ============================================================
// 身体温室 · 健康数据多格式导入（#118 / #119 / #120）
// ------------------------------------------------------------
// CSV 列映射 + Apple Health XML + Health Connect JSON 三种来源。
// 统一走 #117 授权门禁、去重键 (source, externalId, measuredAt)、
// rawRef 证据链与批次审计，不另起一套数据口径。
// ============================================================

import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import { BODY_STORAGE_KEYS } from './types'
import type { BodyMetric, BodyMetricType } from './types'
import { requireConsent } from './privacy-consent'
import type { SensitiveField } from './privacy-consent'
import { recordImportBatch } from './import-audit'
import type { DataAuditBatch } from './import-audit'

export type HealthImportTemplate = 'weight' | 'bloodPressure' | 'cgm' | 'spo2' | 'custom'
export type HealthImportFormat = 'csv' | 'apple-health' | 'health-connect'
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
  spo2: {
    id: 'spo2',
    label: '血氧（SpO2）',
    hint: '血氧饱和度必填，单位 %；Apple Health 的小数比例（0.98）会自动换算为 98%。',
    metricType: 'spo2',
    defaultUnit: '%',
    sensitiveField: 'bloodPressure',
    fields: [
      { key: 'measuredAt', label: '测量时间', aliases: MEASURED_AT_ALIASES, required: true },
      { key: 'primary', label: '血氧饱和度', aliases: ['spo2', 'bloodoxygen', 'oxygensaturation', '血氧', '氧饱和度', '血氧饱和度', 'oxygen'], required: true },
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
  /** 每行的模板，非 CSV 格式可一行一个类型 */
  template: HealthImportTemplate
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
  format?: HealthImportFormat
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
  format: HealthImportFormat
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
    // Apple Health 导出常见 "2026-03-15 10:00:00 +0800"：
    // 把日期与时间之间的空格换 T，去掉时区前的空格，再把 +0800 补成 +08:00。
    const normalized = s
      .replace(/^(\d{4}-\d{1,2}-\d{1,2})\s+/, '$1T')
      .replace(/\s+([+-]\d{2})(\d{2})$/, '$1:$2')
      .replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
      .replace('/', '-')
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
      template: options.template,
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

// ── Apple Health XML（#119） ──────────────────────────────────
// Apple Health 导出的 export.xml 体积可达数百 MB；这里用流式正则逐条抽 <Record>，
// 不做整棵 DOM 构建。每类记录单独成行，按 UUID 去重，血压按 (来源, 时刻) 配对。

const APPLE_HEALTH_TYPE_MAP: Record<string, { template: HealthImportTemplate; defaultUnit: string }> = {
  HKQuantityTypeIdentifierBodyMass: { template: 'weight', defaultUnit: 'kg' },
  HKQuantityTypeIdentifierBloodPressureSystolic: { template: 'bloodPressure', defaultUnit: 'mmHg' },
  HKQuantityTypeIdentifierBloodPressureDiastolic: { template: 'bloodPressure', defaultUnit: 'mmHg' },
  HKQuantityTypeIdentifierBloodGlucose: { template: 'cgm', defaultUnit: 'mmol/L' },
  HKQuantityTypeIdentifierOxygenSaturation: { template: 'spo2', defaultUnit: '%' },
}

/** 从属性值里取字符串；兼容单双引号与 HTML 实体。 */
function attr(tag: string, name: string): string {
  // 不用动态 RegExp：模板字符串里的 \s 转义容易在编译链里变成字面反斜杠。
  // 直接找 `name="` 或 `name='`，再往前确认是标签起始或空白即可。
  let raw = ''
  for (const quote of ['"', "'"] as const) {
    const needle = `${name}=${quote}`
    let from = 0
    while (true) {
      const index = tag.indexOf(needle, from)
      if (index < 0) break
      const before = index === 0 ? ' ' : tag[index - 1]
      if (before === ' ' || before === '\t' || before === '\n' || before === '\r') {
        const end = tag.indexOf(quote, index + needle.length)
        if (end >= 0) { raw = tag.slice(index + needle.length, end); break }
      }
      from = index + needle.length
    }
    if (raw) break
  }
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

interface AppleRecord {
  type: string
  value: number
  unit: string
  startDate: string
  sourceName: string
  uuid: string
  line: number
}

/** 只解析 <Record .../> 自闭合标签，忽略 Header / Metadata / Correlation 容器。 */
function parseAppleRecords(xml: string): { records: AppleRecord[]; total: number } {
  const records: AppleRecord[] = []
  const re = /<Record\b([^>]*?)\/>/g
  let match: RegExpExecArray | null
  let total = 0
  let lastIndex = 0
  let line = 1
  while ((match = re.exec(xml)) !== null) {
    total++
    line += xml.slice(lastIndex, match.index).split('\n').length - 1
    lastIndex = match.index
    const tag = match[1]
    const type = attr(tag, 'type')
    const spec = APPLE_HEALTH_TYPE_MAP[type]
    if (!spec) continue
    const value = parseNumber(attr(tag, 'value'))
    if (value === undefined) continue
    const at = parseMeasuredAt(attr(tag, 'startDate'))
    if (!at) continue
    records.push({
      type,
      value,
      unit: attr(tag, 'unit') || spec.defaultUnit,
      startDate: attr(tag, 'startDate'),
      sourceName: attr(tag, 'sourceName') || 'Apple Health',
      uuid: attr(tag, 'UUID'),
      line,
    })
    line += tag.split('\n').length - 1
  }
  return { records, total }
}

/** Apple Health 单位归一：磅转 kg；mg/dL 血糖转 mmol/L，并把原值写进备注。 */
function normalizeAppleValue(value: number, unit: string): { value: number; unit: string; note?: string } {
  const u = unit.trim().toLowerCase()
  if (u === 'lb' || u === 'lbs' || u === 'pound' || u === 'pounds') {
    return { value: Math.round(value * 0.45359237 * 1000) / 1000, unit: 'kg', note: `原始 ${value} lb` }
  }
  if (u === 'mg/dl' && value > 0) {
    return { value: Math.round((value / 18) * 100) / 100, unit: 'mmol/L', note: `原始 ${value} mg/dL` }
  }
  // Apple Health 血氧常以 0.98 比例导出，统一换算为 98%，留原始值备注可追溯
  if (u === '%' && value > 0 && value <= 1) {
    return { value: Math.round(value * 10000) / 100, unit: '%', note: `原始 ${value} 比例` }
  }
  return { value, unit }
}

// source 只在落库时生效；预览阶段保留同名 options 是为了三种格式调用签名一致。
export function previewAppleHealthXml(xml: string, _options: { source?: string } = {}): HealthImportPreview {
  const { records, total } = parseAppleRecords(xml)
  const issues: CsvRowIssue[] = []
  const rows: HealthImportRow[] = []

  const sysByKey = new Map<string, AppleRecord>()
  const diaByKey = new Map<string, AppleRecord>()
  for (const r of records) {
    if (r.type.endsWith('Systolic')) sysByKey.set(`${r.sourceName}|${r.startDate}`, r)
    else if (r.type.endsWith('Diastolic')) diaByKey.set(`${r.sourceName}|${r.startDate}`, r)
  }

  let line = 0
  for (const r of records) {
    if (r.type.endsWith('Diastolic')) continue // 与收缩压合并成一行
    const spec = APPLE_HEALTH_TYPE_MAP[r.type]
    if (!spec) continue
    const externalId = r.uuid || `${r.sourceName}:${r.line}`
    const norm = normalizeAppleValue(r.value, r.unit)
    const at = parseMeasuredAt(r.startDate)
    if (!at) {
      issues.push({ row: r.line, message: '测量时间无法识别' })
      continue
    }

    let primary = norm.value
    let secondary: number | undefined
    const noteParts: string[] = []
    if (norm.note) noteParts.push(norm.note)

    if (spec.template === 'bloodPressure') {
      if (!r.type.endsWith('Systolic')) continue
      const dia = diaByKey.get(`${r.sourceName}|${r.startDate}`)
      if (!dia) {
        issues.push({ row: r.line, message: '收缩压缺少同刻舒张压，跳过' })
        continue
      }
      const diaNorm = normalizeAppleValue(dia.value, dia.unit)
      secondary = diaNorm.unit === 'mmHg' ? diaNorm.value : undefined
      if (diaNorm.note) noteParts.push(diaNorm.note)
    }

    const row: HealthImportRow = {
      sourceRow: ++line,
      externalId,
      measuredAt: at.measuredAt,
      localDate: at.localDate,
      template: spec.template,
      primary,
      secondary,
      unit: norm.unit,
      note: noteParts.join(' · ') || undefined,
      raw: {
        type: r.type,
        value: String(r.value),
        unit: r.unit,
        startDate: r.startDate,
        sourceName: r.sourceName,
        UUID: r.uuid,
      },
    }
    rows.push(row)
  }

  if (!rows.length && !issues.length) {
    issues.push({ row: 0, message: `未识别到可导入的 Apple Health 记录（共扫描 ${total} 条）` })
  }

  return {
    table: { headers: ['type', 'value', 'unit', 'startDate', 'sourceName', 'UUID'], rows: rows.map((r) => [r.raw.type, r.raw.value, r.raw.unit, r.raw.startDate, r.raw.sourceName, r.raw.UUID]) },
    mapping: {},
    rows,
    issues,
  }
}

/** 预览后落库；授权覆盖文件里实际出现的全部字段类型。 */
export function importAppleHealthXml(
  xml: string,
  options: { source?: string } = {},
): HealthImportResult {
  const source = options.source?.trim() || 'apple-health'
  const preview = previewAppleHealthXml(xml, { source })
  const fields = Array.from(new Set(preview.rows.map((r) => fieldsForTemplate(r.template)[0])))
  return runHealthImport(preview, {
    format: 'apple-health',
    source,
    fields,
    note: 'Apple Health 导出',
  })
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

function toMetric(source: string, row: HealthImportRow): ImportedBodyMetric {
  const template = row.template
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
  return runHealthImport(
    previewHealthCsv(text, { ...options, source: options.source?.trim() || 'csv' }),
    {
      format: 'csv',
      source: options.source?.trim() || 'csv',
      fields: fieldsForTemplate(options.template),
      note: `${HEALTH_IMPORT_TEMPLATES[options.template].label}模板`,
    },
  )
}

// ── Health Connect JSON（#120） ────────────────────────────────
// 同时兼容三种常见导出形态：
//   1) 官方对象：{ recordType: "WeightRecord", time, weight: { inKilograms }, metadata: { id } }
//   2) 扁平字段：{ type: "Weight", Time, weightKg, id }
//   3) 第三方 metrics 数组：{ metrics: [{ name: "blood_pressure", units, data: [...] }] }
// 不认识的记录跳过并计数，不臆造数值。

type JsonObject = Record<string, unknown>

function asObject(value: unknown): JsonObject | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : null
}

function pick(obj: JsonObject, ...keys: string[]): unknown {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key]
  }
  return undefined
}

/** 从数值包装对象里取数：{ inKilograms: 70.2 } / { inMillimetersOfMercury: 120 } / 70.2 */
function pickNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  const obj = asObject(value)
  if (!obj) return undefined
  const nested = Object.values(obj).find((v) => typeof v === 'number' && Number.isFinite(v))
  return typeof nested === 'number' ? nested : undefined
}

function pickTime(value: unknown): { measuredAt: string; localDate: string } | null {
  if (typeof value !== 'string') return null
  return parseMeasuredAt(value)
}

function jsonRow(
  sourceRow: number,
  externalId: string,
  template: HealthImportTemplate,
  at: { measuredAt: string; localDate: string },
  primary: number,
  unit: string,
  secondary?: number,
  note?: string,
  raw: JsonObject = {},
): HealthImportRow {
  const strings: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    strings[key] = typeof value === 'string' ? value : JSON.stringify(value)
  }
  const row: HealthImportRow = {
    sourceRow,
    externalId,
    template,
    measuredAt: at.measuredAt,
    localDate: at.localDate,
    primary,
    secondary,
    unit,
    note,
    raw: strings,
  }
  return row
}

interface HealthConnectRecord {
  row: HealthImportRow | null
  issue?: string
}

function parseHealthConnectEntry(entry: unknown, sourceRow: number): HealthConnectRecord {
  const obj = asObject(entry)
  if (!obj) return { row: null, issue: '记录不是对象' }

  const type = String(pick(obj, 'recordType', 'type', 'name', 'record') ?? '')
  const lower = type.toLowerCase().replace(/record$/, '')
  const metadata = asObject(pick(obj, 'metadata'))
  const id = String(pick(obj, 'id', 'externalId') ?? pick(metadata ?? {}, 'id') ?? `row-${sourceRow}`)
  const timeValue = pick(obj, 'time', 'Time', 'startTime', 'StartTime', 'date', 'start')
  const at = pickTime(timeValue)
  if (!at) return { row: null, issue: '测量时间无法识别' }

  // 官方对象：WeightRecord.weight.inKilograms
  // 扁平字段：weightKg / weight / value
  if (lower.includes('weight') || lower.includes('mass') || lower === 'weight') {
    const weight = pick(obj, 'weightKg', 'weight', 'value', 'qty')
    const primary = pickNumber(weight)
    if (primary === undefined) return { row: null, issue: '体重数值缺失' }
    const unit = String(pick(obj, 'unit') ?? 'kg')
    return { row: jsonRow(sourceRow, id, 'weight', at, primary, unit, undefined, undefined, obj) }
  }

  if (lower.includes('bloodpressure') || lower === 'blood_pressure') {
    const bp = asObject(pick(obj, 'bloodPressure')) ?? obj
    const systolic = pickNumber(pick(bp, 'systolic'))
    const diastolic = pickNumber(pick(bp, 'diastolic'))
    if (systolic === undefined || diastolic === undefined) {
      return { row: null, issue: '收缩压 / 舒张压不完整' }
    }
    const note = typeof pick(obj, 'note') === 'string' ? String(pick(obj, 'note')) : undefined
    return { row: jsonRow(sourceRow, id, 'bloodPressure', at, systolic, 'mmHg', diastolic, note, obj) }
  }

  if (lower.includes('glucose') || lower === 'blood_glucose') {
    const glucose = pick(obj, 'level', 'glucose', 'value', 'qty')
    const primary = pickNumber(glucose)
    if (primary === undefined) return { row: null, issue: '血糖数值缺失' }
    const unit = String(pick(obj, 'unit', 'units') ?? 'mmol/L')
    return { row: jsonRow(sourceRow, id, 'cgm', at, primary, unit, undefined, undefined, obj) }
  }

  if (lower.includes('oxygensaturation') || lower.includes('spo2') || lower.includes('血氧')) {
    const raw = pick(obj, 'percentage', 'spo2', 'value', 'qty')
    const num = pickNumber(raw)
    if (num === undefined) return { row: null, issue: '血氧数值缺失' }
    const primary = num > 0 && num <= 1 ? Math.round(num * 10000) / 100 : num
    return { row: jsonRow(sourceRow, id, 'spo2', at, primary, '%', undefined, undefined, obj) }
  }

  return { row: null, issue: `暂不支持的记录类型：${type || '(空)'}` }
}

export function previewHealthConnectJson(
  json: string,
  _options: { source?: string } = {},
): HealthImportPreview {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return { table: { headers: [], rows: [] }, mapping: {}, rows: [], issues: [{ row: 0, message: 'JSON 解析失败' }] }
  }

  // 既可以给单条记录，也可以给记录数组，还可以给 { records: [...] } / { metrics: [...] }
  const root = asObject(parsed)
  let entries: unknown[] = []
  if (Array.isArray(parsed)) entries = parsed
  else if (root) {
    const list = pick(root, 'records', 'data', 'metrics', 'items')
    entries = Array.isArray(list) ? list : [parsed]
  }

  const rows: HealthImportRow[] = []
  const issues: CsvRowIssue[] = []
  entries.forEach((entry, index) => {
    // metrics 数组形态：每项含 name / units / data[]，需要拆到每个数据点
    const obj = asObject(entry)
    if (obj && Array.isArray(obj.data) && typeof obj.name === 'string') {
      obj.data.forEach((point, pointIndex) => {
        const nested: JsonObject = {
          ...asObject(point),
          type: obj.name,
          units: obj.units,
          sourceRow: index + 1,
        }
        const result = parseHealthConnectEntry(nested, rows.length + 1)
        if (result.row) rows.push(result.row)
        else issues.push({ row: pointIndex + 1, message: result.issue ?? '无法解析' })
      })
      return
    }
    const result = parseHealthConnectEntry(entry, index + 1)
    if (result.row) rows.push(result.row)
    else issues.push({ row: index + 1, message: result.issue ?? '无法解析' })
  })

  if (!rows.length && !issues.length) {
    issues.push({ row: 0, message: '未识别到可导入的 Health Connect 记录' })
  }

  return {
    table: {
      headers: ['type', 'time', 'primary', 'unit', 'id'],
      rows: rows.map((r) => [r.template, r.measuredAt, String(r.primary), r.unit, r.externalId]),
    },
    mapping: {},
    rows,
    issues,
  }
}

export function importHealthConnectJson(
  json: string,
  options: { source?: string } = {},
): HealthImportResult {
  const source = options.source?.trim() || 'health-connect'
  const preview = previewHealthConnectJson(json, { source })
  const fields = Array.from(new Set(preview.rows.map((r) => fieldsForTemplate(r.template)[0])))
  return runHealthImport(preview, {
    format: 'health-connect',
    source,
    fields,
    note: 'Health Connect 导出',
  })
}

/**
 * 多格式共用的落库管线：授权 → 去重 → 写指标 → 记审计。
 * 授权在调用方已经检查过一次，这里再检查一遍，避免绕过预览直接调用 runHealthImport。
 */
function runHealthImport(
  preview: HealthImportPreview,
  params: {
    format: HealthImportFormat
    source: string
    fields: SensitiveField[]
    note?: string
  },
): HealthImportResult {
  requireConsent('import', params.fields)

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
    const key = dedupeKey(params.source, row.externalId, row.measuredAt)
    if (seen.has(key)) {
      duplicates.push(row.externalId)
      continue
    }
    const metric = toMetric(params.source, row)
    seen.add(key)
    imported.push(metric)
  }

  storage.setKV(BODY_STORAGE_KEYS.metrics, [...existing, ...imported])
  const skipped = preview.issues.length ? ` · ${preview.issues.length} 行跳过` : ''
  const batch = recordImportBatch({
    source: params.source,
    fields: params.fields,
    count: imported.length,
    records: imported.map((m) => ({ key: BODY_STORAGE_KEYS.metrics, id: m.id })),
    note: `${params.format} · ${params.note ?? '导入'}${skipped}`,
  })

  return {
    ...preview,
    format: params.format,
    source: params.source,
    imported,
    duplicates,
    batch,
  }
}
