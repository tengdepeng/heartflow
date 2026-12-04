// ============================================================
// A3 · 第三方备份格式迁移（Google Takeout / Day One / Apple 导出）
// 全部本地解析：zip 用 JSZip 动态加载，JSON 用 File.text()，绝不联网。
// 字段映射失败逐条跳过并出报告，不污染既有照片条目。
// ============================================================

import { fileToDownscaledDataUrl } from '../../utils/image'
import { getLocalDateKey } from '../../utils/time'
import { loadPhotoUploadSettings } from './photo-upload-settings'

export type MigrationKind = 'takeout' | 'dayone' | 'apple'

export interface MigratedPhoto {
  file: File
  /** 目标日期键 YYYY-MM-DD；解析不到时由调用方用 fallbackDate 补齐 */
  date?: string
  caption?: string
  sourceId?: string
}

export interface ParsedMigration {
  photos: MigratedPhoto[]
  failures: string[]
}

export interface MigrationReport {
  total: number
  imported: number
  grouped: number
  failures: string[]
}

type AddImages = (
  date: string,
  images: string[],
  caption?: string,
  thumbs?: string[],
) => unknown

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null
}

function text(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/** zip 展开为虚拟 File 列表；非 zip 文件原样返回。坏 zip 记入 failures 而非抛错 */
export async function expandMigrationFiles(files: File[]): Promise<{ files: File[]; failures: string[] }> {
  const out: File[] = []
  const failures: string[] = []
  for (const file of files) {
    if (!/\.zip$/i.test(file.name || '')) {
      out.push(file)
      continue
    }
    try {
      const mod: any = await import('jszip')
      const JSZip = mod.default ?? mod
      const zip = await JSZip.loadAsync(await file.arrayBuffer())
      const entries = Object.values(zip.files) as Array<{ dir: boolean; name: string; async(type: string): Promise<any> }>
      for (const entry of entries) {
        if (entry.dir) continue
        const blob = await entry.async('blob')
        out.push(new File([blob], entry.name.split('/').pop() || entry.name, { type: blob.type }))
      }
    } catch {
      failures.push(`压缩包 ${file.name} 无法读取，已跳过`)
    }
  }
  return { files: out, failures }
}

function dateKeyFromTimestamp(value: unknown): string | undefined {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return undefined
  // Takeout timestamp 为秒；Day One / Apple 的毫秒值也兼容
  const ms = n < 1e11 ? n * 1000 : n
  return getLocalDateKey(new Date(ms)) || undefined
}

function dateKeyFromIso(value: unknown): string | undefined {
  const s = text(value)
  if (!s) return undefined
  return getLocalDateKey(new Date(s)) || undefined
}

function findByFilename(files: File[], name: string): File | undefined {
  const needle = name.split('/').pop()?.toLowerCase() ?? ''
  if (!needle) return undefined
  return files.find(f => (f.name || '').toLowerCase() === needle)
    ?? files.find(f => (f.webkitRelativePath || f.name || '').toLowerCase().endsWith(needle))
}

/** Google Takeout：photos.json 数组 + 同目录原图，按 title 关联 */
export async function parseTakeout(files: File[]): Promise<ParsedMigration> {
  const manifest = files.find(f => /^photos\.json$/i.test(f.name || ''))
  if (!manifest) return { photos: [], failures: ['未找到 Takeout 的 photos.json，已跳过'] }
  let rows: unknown[] = []
  try {
    const parsed = JSON.parse(await manifest.text())
    rows = Array.isArray(parsed) ? parsed : Array.isArray(asRecord(parsed)?.photos) ? (asRecord(parsed)!.photos as unknown[]) : []
  } catch {
    return { photos: [], failures: ['photos.json 解析失败，已跳过'] }
  }
  const photos: MigratedPhoto[] = []
  const failures: string[] = []
  for (const row of rows) {
    const item = asRecord(row)
    if (!item) continue
    const title = text(item.title) || text(item.fileName)
    const file = findByFilename(files, title)
    if (!file) {
      failures.push(`Takeout 条目 ${title || '(无名)'} 找不到对应图片`)
      continue
    }
    const time = asRecord(item.photoTakenTime) ?? asRecord(item.creationTime)
    photos.push({
      file,
      date: dateKeyFromTimestamp(time?.timestamp) ?? dateKeyFromIso(time?.formatted),
      caption: text(item.description) || undefined,
      sourceId: text(item.id) || undefined,
    })
  }
  return { photos, failures }
}

/** Day One：entries[] 或顶层数组；每条 photos[].filename 关联原图 */
export async function parseDayOne(files: File[]): Promise<ParsedMigration> {
  const manifest = files.find(f => /\.json$/i.test(f.name || '') && !/^photos\.json$/i.test(f.name || ''))
  if (!manifest) return { photos: [], failures: ['未找到 Day One 导出的 JSON，已跳过'] }
  let rows: unknown[] = []
  try {
    const parsed = JSON.parse(await manifest.text())
    rows = Array.isArray(parsed) ? parsed : Array.isArray(asRecord(parsed)?.entries) ? (asRecord(parsed)!.entries as unknown[]) : []
  } catch {
    return { photos: [], failures: ['Day One JSON 解析失败，已跳过'] }
  }
  const photos: MigratedPhoto[] = []
  const failures: string[] = []
  for (const row of rows) {
    const entry = asRecord(row)
    if (!entry) continue
    const uuid = text(entry.uuid)
    const date = dateKeyFromIso(entry.createDate ?? entry.creationDate)
    const caption = text(entry.text)
    const rawPhotos = Array.isArray(entry.photos) ? entry.photos : []
    if (!rawPhotos.length) {
      failures.push(`Day One 条目 ${uuid || '(无 uuid)'} 没有照片附件`)
      continue
    }
    for (const raw of rawPhotos) {
      const p = asRecord(raw)
      const name = text(p?.filename) || text(p?.identifier) || text(p?.fileName)
      const file = findByFilename(files, name)
      if (!file) {
        failures.push(`Day One 条目 ${uuid || '(无 uuid)'} 找不到 ${name || '(无名)'}`)
        continue
      }
      photos.push({ file, date, caption: caption || undefined, sourceId: uuid || undefined })
    }
  }
  return { photos, failures }
}

/** Apple 照片导出：无清单，按 IMG_YYYYMMDD_HHMMSS 文件名推日期，退化到文件修改时间 */
export async function parseApple(files: File[]): Promise<ParsedMigration> {
  const photos: MigratedPhoto[] = []
  const failures: string[] = []
  for (const file of files) {
    if (!/\.(jpe?g|png|heic|gif|webp)$/i.test(file.name || '')) continue
    const match = (file.name || '').match(/(20\d{2})(\d{2})(\d{2})/i)
    const date = match ? `${match[1]}-${match[2]}-${match[3]}` : getLocalDateKey(new Date(file.lastModified || Date.now()))
    if (!date) {
      failures.push(`${file.name} 无法确定日期`)
      continue
    }
    photos.push({ file, date, caption: file.name.replace(/\.[^.]+$/, '') })
  }
  if (!photos.length) failures.push('导出目录中没有可识别的照片文件')
  return { photos, failures }
}

/** 纯解析入口：UI / 测试共用 */
export async function parseThirdParty(kind: MigrationKind, files: File[]): Promise<ParsedMigration> {
  const expanded = await expandMigrationFiles(files)
  const parsed = kind === 'takeout'
    ? await parseTakeout(expanded.files)
    : kind === 'dayone'
      ? await parseDayOne(expanded.files)
      : await parseApple(expanded.files)
  return { photos: parsed.photos, failures: [...expanded.failures, ...parsed.failures] }
}

/**
 * 解析 → 本地压缩 → 按日期分组写入既有照片日记。
 * 失败逐条跳过并汇总，不回滚已成功项（本地导入的可恢复语义）。
 */
export async function migrateThirdParty(
  kind: MigrationKind,
  files: File[],
  fallbackDate: string,
  addImages: AddImages,
): Promise<MigrationReport> {
  const parsed = await parseThirdParty(kind, files)
  const settings = loadPhotoUploadSettings()
  const groups = new Map<string, { fulls: string[]; thumbs: string[]; captions: string[] }>()
  const failures = [...parsed.failures]
  for (const item of parsed.photos) {
    const date = item.date || fallbackDate
    try {
      const full = await fileToDownscaledDataUrl(item.file, settings.fullDim, settings.fullQuality)
      const thumb = await fileToDownscaledDataUrl(item.file, settings.thumbDim, settings.thumbQuality)
      const group = groups.get(date) ?? { fulls: [], thumbs: [], captions: [] }
      group.fulls.push(full)
      group.thumbs.push(thumb)
      if (item.caption) group.captions.push(item.caption)
      groups.set(date, group)
    } catch {
      failures.push(`${item.file.name} 无法读取，已跳过`)
    }
  }
  let imported = 0
  for (const [date, group] of groups) {
    const caption = group.captions.slice(0, 3).join(' · ') || undefined
    const added = addImages(date, group.fulls, caption, group.thumbs)
    // addImages 可能因单日上限截断；按组计数由调用方后续从 diary 读取更准确的总数
    void added
    imported += group.fulls.length
  }
  return { total: parsed.photos.length, imported, grouped: groups.size, failures }
}
