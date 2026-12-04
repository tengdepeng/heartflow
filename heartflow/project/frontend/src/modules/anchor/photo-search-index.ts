// ============================================================
// C2 · 本地多字段检索索引
// ------------------------------------------------------------
// 说明 + 标签 + OCR + 相册 + 地点 + 事件 + 手工属性，单一独立 KV。
// 默认关：关闭时搜索入口完全不启用，既有筛选行为零变化。
// 打分是纯函数、确定性（同分按 key 排序），命中理由逐字段列出。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_SEARCH_INDEX_KEY = 'hf:anchor:photo_search_index'

export interface PhotoSearchDoc {
  /** `${date}#${index}` */
  key: string
  date: string
  caption: string
  tags: string[]
  /** 相册名 */
  album: string
  /** C3 写入的 OCR 文本 */
  ocr: string
  /** 地点名（B4 的人工指派结果） */
  location: string
  /** 事件名（B5 的确定性事件集） */
  event: string
  /** 手工属性：颜色 / 主体 / 场景 */
  attrs: string[]
}

export interface PhotoSearchData {
  version: 1
  enabled: boolean
  docs: PhotoSearchDoc[]
}

export const DEFAULT_PHOTO_SEARCH: PhotoSearchData = { version: 1, enabled: false, docs: [] }

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []
}

export function normalizePhotoSearch(raw: unknown): PhotoSearchData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_SEARCH, docs: [] }
  const d = raw as Partial<PhotoSearchData>
  const seen = new Set<string>()
  const docs: PhotoSearchDoc[] = Array.isArray(d.docs)
    ? d.docs.flatMap((x): PhotoSearchDoc[] => {
      if (!x || typeof x !== 'object' || typeof x.key !== 'string' || seen.has(x.key)) return []
      seen.add(x.key)
      return [{
        key: x.key,
        date: str(x.date),
        caption: str(x.caption),
        tags: strList(x.tags),
        album: str(x.album),
        ocr: str(x.ocr),
        location: str(x.location),
        event: str(x.event),
        attrs: strList(x.attrs),
      }]
    })
    : []
  return { version: 1, enabled: d.enabled === true, docs }
}

export function loadPhotoSearch(): PhotoSearchData {
  return normalizePhotoSearch(getKV<PhotoSearchData | null>(PHOTO_SEARCH_INDEX_KEY, null))
}

export function savePhotoSearch(data: PhotoSearchData): PhotoSearchData {
  const next = normalizePhotoSearch(data)
  setKV(PHOTO_SEARCH_INDEX_KEY, next)
  return next
}

export function setPhotoSearchEnabled(enabled: boolean): PhotoSearchData {
  return savePhotoSearch({ ...loadPhotoSearch(), enabled: enabled === true })
}

/** 局部更新单张照片的字段（OCR / 属性 / 地点写入口） */
export function upsertSearchDoc(patch: Partial<PhotoSearchDoc> & { key: string }): PhotoSearchData {
  if (!patch.key) return loadPhotoSearch()
  const d = loadPhotoSearch()
  const idx = d.docs.findIndex(x => x.key === patch.key)
  const base: PhotoSearchDoc = idx >= 0 ? d.docs[idx] : {
    key: patch.key, date: '', caption: '', tags: [], album: '', ocr: '', location: '', event: '', attrs: [],
  }
  const next: PhotoSearchDoc = { ...base }
  for (const k of ['date', 'caption', 'album', 'ocr', 'location', 'event'] as const) {
    if (typeof patch[k] === 'string') next[k] = patch[k] as string
  }
  for (const k of ['tags', 'attrs'] as const) {
    if (Array.isArray(patch[k])) next[k] = strList(patch[k])
  }
  const docs = [...d.docs]
  if (idx >= 0) docs[idx] = next
  else docs.push(next)
  return savePhotoSearch({ ...d, docs })
}

/**
 * 从日记条目重建基础字段（说明/标签/相册/日期）。
 * OCR / 地点 / 事件 / 手工属性从旧索引按 key 继承，不被覆盖。
 */
export function rebuildFromEntries(
  entries: Array<{ date: string; captions: string[]; tags?: string[][]; caption?: string; albumId?: string; images: string[] }>,
  albums: Array<{ id: string; name: string }>,
): PhotoSearchData {
  const d = loadPhotoSearch()
  const old = new Map(d.docs.map(x => [x.key, x]))
  const albumName = new Map(albums.map(a => [a.id, a.name]))
  const docs: PhotoSearchDoc[] = []
  for (const e of entries) {
    for (let i = 0; i < e.images.length; i++) {
      const key = `${e.date}#${i}`
      const prev = old.get(key)
      docs.push({
        key,
        date: e.date,
        caption: [e.caption ?? '', e.captions?.[i] ?? ''].filter(Boolean).join(' '),
        tags: e.tags?.[i] ?? [],
        album: e.albumId ? (albumName.get(e.albumId) ?? '') : '',
        ocr: prev?.ocr ?? '',
        location: prev?.location ?? '',
        event: prev?.event ?? '',
        attrs: prev?.attrs ?? [],
      })
    }
  }
  return savePhotoSearch({ ...d, docs })
}

/** 删除索引条目（照片删除时调用；不影响原照片） */
export function removeSearchDoc(key: string): PhotoSearchData {
  const d = loadPhotoSearch()
  return savePhotoSearch({ ...d, docs: d.docs.filter(x => x.key !== key) })
}

const FIELD_WEIGHTS: Array<{ name: keyof PhotoSearchDoc; label: string; weight: number }> = [
  { name: 'caption', label: '说明', weight: 3 },
  { name: 'tags', label: '标签', weight: 2 },
  { name: 'album', label: '相册', weight: 2 },
  { name: 'ocr', label: '图内文字', weight: 2 },
  { name: 'location', label: '地点', weight: 2 },
  { name: 'event', label: '事件', weight: 2 },
  { name: 'attrs', label: '属性', weight: 1 },
  { name: 'date', label: '日期', weight: 1 },
]

/** 简单确定性分词：空白切词，中文每字也作为独立词（无需分词器、零依赖） */
export function tokenize(query: string): string[] {
  const raw = query.trim().toLowerCase()
  if (!raw) return []
  const parts = raw.split(/\s+/).filter(Boolean)
  const out = new Set<string>(parts)
  for (const p of parts) {
    for (const ch of p) {
      if (/[\u3400-\u9fff]/.test(ch)) out.add(ch)
    }
  }
  return [...out]
}

export interface PhotoSearchHit {
  key: string
  score: number
  reasons: string[]
}

/**
 * 多字段打分检索。关闭时返回空数组（入口层据此显示「未开启」，不改动旧筛选）。
 * 每个词在每个字段命中加一次权重；理由带词与字段，结果可解释。
 */
export function searchPhotoIndex(
  query: string,
  data: PhotoSearchData,
  attrs: string[] = [],
): PhotoSearchHit[] {
  if (data.enabled !== true) return []
  const tokens = tokenize(query)
  const selectedAttrs = Array.isArray(attrs)
    ? attrs.filter((a): a is string => typeof a === 'string' && !!a.trim())
    : []
  if (!tokens.length && !selectedAttrs.length) return []
  // 复用既有权重表的「属性」权重，不在入口层另写打分口径。
  const attrWeight = FIELD_WEIGHTS.find(f => f.name === 'attrs')?.weight ?? 1
  const hits: PhotoSearchHit[] = []
  for (const doc of data.docs) {
    let score = 0
    const reasons: string[] = []
    // 勾选属性时作为硬条件：命中任一值才入结果，并按属性字段权重加一次分。
    if (selectedAttrs.length) {
      const matched = selectedAttrs.filter(a => doc.attrs.includes(a))
      if (!matched.length) continue
      score += attrWeight
      reasons.push(`属性:${matched.join('、')}`)
    }
    for (const token of tokens) {
      for (const f of FIELD_WEIGHTS) {
        const raw = doc[f.name]
        const value = Array.isArray(raw) ? raw.join(' ') : String(raw ?? '')
        if (value.toLowerCase().includes(token)) {
          score += f.weight
          reasons.push(`${f.label}:${token}`)
        }
      }
    }
    if (score > 0) hits.push({ key: doc.key, score, reasons })
  }
  // 确定性：高分在前，同分按 key 字典序
  hits.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
  return hits
}
