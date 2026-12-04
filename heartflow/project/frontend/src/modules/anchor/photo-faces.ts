// ============================================================
// B3 · 端侧照片分组（低维指纹 + 本地聚类 + 手工命名）
// ------------------------------------------------------------
// 纪律：默认关；零网络；只存 8×8 灰度指纹与「日期#序号」引用，
// 不复制原始像素、不改原图。聚类是确定性纯函数，用户手工命名/合并。
// 不做人脸判定与身份推断——只说「这些照片看起来相似」。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_FACES_KEY = 'hf:anchor:photo_faces'

export interface PhotoFaceMember {
  /** `${date}#${index}`，引用原照片，不复制像素 */
  key: string
  /** 8×8 归一化灰度指纹（64 维） */
  vector: number[]
}

export interface PhotoFaceGroup {
  id: string
  /** 用户手工命名；空串表示未命名 */
  name: string
  members: PhotoFaceMember[]
}

export interface PhotoFaceData {
  version: 1
  /** 默认 false：关闭时不扫描、不展示分组 */
  enabled: boolean
  /** 余弦相似度阈值 0.5~0.99 */
  threshold: number
  groups: PhotoFaceGroup[]
  /** 已扫描过的照片 key，避免重复计算 */
  scannedKeys: string[]
}

export const DEFAULT_PHOTO_FACES: PhotoFaceData = {
  version: 1,
  enabled: false,
  threshold: 0.86,
  groups: [],
  scannedKeys: [],
}

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 1000) / 1000)) : fallback
}

/** fail-soft：任何脏数据都归默认态，绝不把未知字段带进运行态 */
export function normalizePhotoFaces(raw: unknown): PhotoFaceData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_FACES, groups: [], scannedKeys: [] }
  const d = raw as Partial<PhotoFaceData>
  const groups: PhotoFaceGroup[] = Array.isArray(d.groups)
    ? d.groups.filter((g): g is PhotoFaceGroup => !!g && typeof g === 'object' && typeof g.id === 'string' && Array.isArray(g.members))
      .map(g => ({
        id: g.id,
        name: typeof g.name === 'string' ? g.name.slice(0, 40) : '',
        members: g.members
          .filter((m): m is PhotoFaceMember => !!m && typeof m.key === 'string' && Array.isArray(m.vector) && m.vector.length === 64)
          .map(m => ({ key: m.key, vector: m.vector.map(x => clamp(x, 0, 1, 0)) })),
      }))
      .filter(g => g.members.length > 0)
    : []
  const scanned = Array.isArray(d.scannedKeys) ? d.scannedKeys.filter((k): k is string => typeof k === 'string') : []
  return {
    version: 1,
    enabled: d.enabled === true,
    threshold: clamp(d.threshold, 0.5, 0.99, DEFAULT_PHOTO_FACES.threshold),
    groups,
    scannedKeys: [...new Set(scanned)],
  }
}

export function loadPhotoFaces(): PhotoFaceData {
  return normalizePhotoFaces(getKV<PhotoFaceData | null>(PHOTO_FACES_KEY, null))
}

export function savePhotoFaces(data: PhotoFaceData): PhotoFaceData {
  const next = normalizePhotoFaces(data)
  setKV(PHOTO_FACES_KEY, next)
  return next
}

/** 总开关默认关；关闭时不产生任何扫描与分组变更 */
export function setFacesEnabled(enabled: boolean): PhotoFaceData {
  return savePhotoFaces({ ...loadPhotoFaces(), enabled: enabled === true })
}

export function setFaceThreshold(threshold: number): PhotoFaceData {
  return savePhotoFaces({ ...loadPhotoFaces(), threshold })
}

/** 余弦相似度；非有限向量返回 0 */
export function faceSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) return 0
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const y = b[i]
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0
    dot += x * y
    na += x * x
    nb += y * y
  }
  if (na <= 0 || nb <= 0) return 0
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

function centroid(members: PhotoFaceMember[]): number[] {
  const out = new Array<number>(64).fill(0)
  for (const m of members) {
    for (let i = 0; i < 64; i++) out[i] += m.vector[i] ?? 0
  }
  return out.map(v => v / Math.max(1, members.length))
}

export interface FaceSample {
  key: string
  vector: number[]
}

/** 确定性聚类：按与组内均值的余弦相似度归组，不达标则新建组；不改输入 */
export function clusterFaces(samples: FaceSample[], threshold: number): PhotoFaceGroup[] {
  const t = clamp(threshold, 0.5, 0.99, DEFAULT_PHOTO_FACES.threshold)
  const groups: PhotoFaceGroup[] = []
  const seen = new Set<string>()
  for (const s of samples) {
    if (!s || typeof s.key !== 'string' || !Array.isArray(s.vector) || s.vector.length !== 64 || seen.has(s.key)) continue
    seen.add(s.key)
    let best: PhotoFaceGroup | null = null
    let bestSim = 0
    for (const g of groups) {
      const sim = faceSimilarity(s.vector, centroid(g.members))
      if (sim > bestSim) { bestSim = sim; best = g }
    }
    const member: PhotoFaceMember = { key: s.key, vector: s.vector.map(x => clamp(x, 0, 1, 0)) }
    if (best && bestSim >= t) best.members.push(member)
    else groups.push({ id: `face-${s.key}-${groups.length}`, name: '', members: [member] })
  }
  return groups
}

/**
 * 增量扫描：只处理未扫描的新照片；已命名组保留名字，新照片可并入旧组。
 * 全程纯数据，调用方负责把 canvas 指纹算好再传入。
 */
export function scanIntoFaces(data: PhotoFaceData, samples: FaceSample[]): PhotoFaceData {
  if (data.enabled !== true) return data
  const scanned = new Set(data.scannedKeys)
  const fresh = samples.filter(s => !!s && !scanned.has(s.key))
  if (!fresh.length) return data
  // 新照片与已有组一起再聚一次：老组先作为冻结样本参与，名字按 id 回填
  const oldSamples: FaceSample[] = data.groups.flatMap(g => g.members.map(m => ({ key: m.key, vector: m.vector })))
  const merged = clusterFaces([...oldSamples, ...fresh], data.threshold)
  const groups = merged.map(g => {
    // 聚类 id 可能因扫描顺序变化而改变；用成员 key 反查旧组名更稳
    let name = ''
    for (const m of g.members) {
      for (const old of data.groups) {
        if (old.name && old.members.some(om => om.key === m.key)) { name = old.name; break }
      }
      if (name) break
    }
    return { ...g, name }
  })
  return savePhotoFaces({
    ...data,
    groups,
    scannedKeys: [...new Set([...data.scannedKeys, ...fresh.map(s => s.key)])],
  })
}

export function renameFaceGroup(id: string, name: string): PhotoFaceData {
  const d = loadPhotoFaces()
  return savePhotoFaces({ ...d, groups: d.groups.map(g => g.id === id ? { ...g, name: name.slice(0, 40) } : g) })
}

/** 合并若干组到第一组；名字保留首个非空命名 */
export function mergeFaceGroups(ids: string[]): PhotoFaceData {
  const d = loadPhotoFaces()
  const picked = d.groups.filter(g => ids.includes(g.id))
  if (picked.length < 2) return d
  const [head, ...rest] = picked
  const restIds = new Set(rest.map(g => g.id))
  const name = head.name || rest.find(g => g.name)?.name || ''
  const merged: PhotoFaceGroup = {
    ...head,
    name,
    members: picked.flatMap(g => g.members),
  }
  return savePhotoFaces({
    ...d,
    groups: [merged, ...d.groups.filter(g => !restIds.has(g.id) && g.id !== head.id)],
  })
}

/** 从所有组移除某张照片的引用（原照片不动） */
export function removeFaceMember(key: string): PhotoFaceData {
  const d = loadPhotoFaces()
  return savePhotoFaces({
    ...d,
    groups: d.groups
      .map(g => ({ ...g, members: g.members.filter(m => m.key !== key) }))
      .filter(g => g.members.length > 0),
  })
}

/**
 * 端侧指纹采样：8×8 灰度向量（异步）。
 * 只有此函数触碰 DOM，其余逻辑全部可单测；失败静默返回 null，不抛、不联网。
 */
export function sampleFaceVectorAsync(dataUrl: string): Promise<number[] | null> {
  return new Promise(resolve => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') { resolve(null); return }
    try {
      const img = new Image()
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = 8
          canvas.height = 8
          const ctx = canvas.getContext('2d')
          if (!ctx) { resolve(null); return }
          ctx.drawImage(img, 0, 0, 8, 8)
          const px = ctx.getImageData(0, 0, 8, 8).data
          const out: number[] = []
          for (let i = 0; i < px.length; i += 4) {
            out.push((0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255)
          }
          resolve(out.length === 64 ? out : null)
        } catch { resolve(null) }
      }
      img.onerror = () => resolve(null)
      img.src = dataUrl
    } catch { resolve(null) }
  })
}
