// ============================================================
// 逐日心锚 · 照片日记 · 导出（zip + 打印 PDF）
// ------------------------------------------------------------
// 全部在本地完成，**不触任何网络 / 云存储**（§宪法第1条 / §8.1-5）。
// jszip 走「动态 import」懒加载（抄 book-import.ts:102 的 mod.default ?? mod 写法），
// 不进首页关键包。
//
// 依赖约束（§0.4 铁律）：本模块**不 import photo-diary.ts**。
//   - 入参用结构化局部类型 IExportEntry（与 PhotoEntry 同形），由面板负责传值；
//   - 这样导出层与数据层零运行时耦合，绝不成环。
// ============================================================

import { getLocalDateKey } from '../../utils/time'

/**
 * 单图编辑态（与 photo-edit.ts / photo-diary.ts 同形，仅局部定义以避免反向依赖）。
 * 只存参数，不存历史 ⇒ 永远可逆。
 */
export interface IExportEdit {
  /** 顺时针累计旋转次数 mod 4 */
  rotateTurns: number
  /** 是否已水平翻转 */
  flipped: boolean
  /** 滤镜 id；'none' = 无滤镜 */
  filter: string
}

/**
 * 导出层接受的结构化条目（与 PhotoEntry 同形，但只取导出需要的字段）。
 * 由面板从 diary.entries 映射而来，本模块不感知数据层。
 */
export interface IExportEntry {
  /** 归属日期 YYYY-MM-DD（本地日期口径，§8.1-2） */
  date: string
  /** 展示尺寸 dataURL 列表（按用户排列顺序） */
  images: string[]
  /** 每图独立说明（与 images 同序，缺失位为空串） */
  captions: string[]
  /** 按图标签（与 images 同序，缺失位为空数组） */
  tags: string[][]
  /** 按图编辑态（与 images 同序，缺失位为 null） */
  edits: (IExportEdit | null)[]
  /** 按图收藏（A1 按图粒度，与 images 同序；全 false 时省略） */
  favorites?: boolean[]
  /** 可选整条日记说明 */
  caption?: string
}

/** 单张照片在 manifest 中的元数据 */
export interface IManifestPhoto {
  /** 该图在 zip 中的文件名，如 photos/2026-08-20_01.jpg */
  file: string
  /** 归属日期 YYYY-MM-DD */
  date: string
  /** 该图独立说明 */
  caption: string
  /** 当日整条日记说明 */
  entryCaption: string
  /** 该图标签 */
  tags: string[]
  /** 该图是否被收藏 */
  favorite: boolean
  /** 该图编辑态（可逆参数） */
  edit: IExportEdit | null
}

/** 相册导出清单（metadata.json 的结构） */
export interface IAlbumManifest {
  /** 导出格式版本 */
  version: number
  /** 导出日期（本地口径，不用 UTC slice） */
  generatedOn: string
  /** 照片总数 */
  photoCount: number
  /** 逐张元数据 */
  photos: IManifestPhoto[]
}

/**
 * 把 dataURL 解码为字节数组。
 * - 仅支持 `data:<mime>;base64,<data>` 形式；
 * - 非法（无逗号 / 非 base64 段 / 解码失败）→ 返回 null。
 */
export function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  if (typeof dataUrl !== 'string' || !dataUrl.includes(',')) return null
  const comma = dataUrl.indexOf(',')
  const head = dataUrl.slice(0, comma)
  // 必须是 base64 编码（data:image/png;base64,xxxx）
  if (!/^data:[^;]*;base64$/i.test(head)) return null
  const b64 = dataUrl.slice(comma + 1)
  let bin: string
  try {
    bin = atob(b64)
  } catch {
    return null
  }
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

/** 把任意日期 + 序列号拼成 ASCII 文件名（避免中文/空格/斜杠导致解压器兼容问题） */
function photoFileName(date: string, seq: number): string {
  const n = String(seq).padStart(2, '0')
  return `photos/${date}_${n}.jpg`
}

/**
 * 构建相册导出清单（metadata.json 内容）。
 * 逐张记录 date / caption / entryCaption / tags / favorite / edit。
 */
export function buildAlbumManifest(entries: IExportEntry[]): IAlbumManifest {
  const photos: IManifestPhoto[] = []
  let seq = 0
  for (const e of entries) {
    const len = e.images.length
    for (let i = 0; i < len; i++) {
      seq += 1
      const tags = Array.isArray(e.tags[i]) ? e.tags[i] : []
      const edit = e.edits[i] ?? null
      photos.push({
        file: photoFileName(e.date, seq),
        date: e.date,
        caption: e.captions[i] ?? '',
        entryCaption: e.caption ?? '',
        tags,
        favorite: e.favorites?.[i] === true,
        edit,
      })
    }
  }
  return {
    version: 1,
    generatedOn: getLocalDateKey(),
    photoCount: photos.length,
    photos,
  }
}

/**
 * 把整组条目打包为 zip Blob（本地私有，jszip 动态加载）。
 * 结构：
 *   README.txt          —— 说明（本地私有、不上云）
 *   metadata.json       —— 逐张元数据（buildAlbumManifest）
 *   photos/YYYY-MM-DD_01.jpg —— 逐张展示图原样写入
 * 失败（如 jszip 加载失败）→ reject（由调用方决定降级）。
 */
export async function buildAlbumZip(entries: IExportEntry[]): Promise<Blob> {
  const mod: any = await import('jszip')
  const JSZip = mod.default ?? mod
  const zip = new JSZip()

  zip.file(
    'README.txt',
    [
      'Heartflow 照片日记导出',
      '',
      '本压缩包由本机本地生成，不含任何云端上传。',
      'photos/ 目录下为逐张照片（JPEG），文件名格式 YYYY-MM-DD_NN.jpg。',
      'metadata.json 记录每张照片的日期、说明、标签、收藏与编辑参数。',
      '所有处理均在你的设备上完成，照片不离开本机。',
    ].join('\n'),
  )

  const manifest = buildAlbumManifest(entries)
  zip.file('metadata.json', JSON.stringify(manifest, null, 2))

  // 按与 manifest 完全一致的遍历顺序写入照片字节（同一 seq 计数保证文件名对齐）
  let seq = 0
  for (const e of entries) {
    for (let i = 0; i < e.images.length; i++) {
      seq += 1
      const bytes = dataUrlToBytes(e.images[i])
      if (bytes) zip.file(photoFileName(e.date, seq), bytes)
    }
  }

  return zip.generateAsync({ type: 'blob' })
}

/**
 * 构建自包含的打印 HTML：内联 CSS + dataURL，**每页一图 + 日期 + 说明**。
 * 不引用任何外部资源（本地私有）。
 */
export function buildPrintHtml(entries: IExportEntry[]): string {
  const pages: string[] = []
  for (const e of entries) {
    const entryCaption = e.caption ?? ''
    for (let i = 0; i < e.images.length; i++) {
      const caption = e.captions[i] ?? ''
      const tags = Array.isArray(e.tags[i]) ? e.tags[i] : []
      const tagLine = tags.length ? `<div class="tags">${tags.map(t => `<span>#${escapeHtml(t)}</span>`).join(' ')}</div>` : ''
      pages.push(
        `<section class="page">` +
          `<div class="photo"><img src="${e.images[i]}" alt="${escapeHtml(caption || e.date)}" /></div>` +
          `<div class="meta"><div class="date">${escapeHtml(e.date)}</div>` +
          (caption ? `<div class="caption">${escapeHtml(caption)}</div>` : '') +
          (entryCaption ? `<div class="entry-caption">${escapeHtml(entryCaption)}</div>` : '') +
          tagLine +
          `</div></section>`,
      )
    }
  }

  return (
    '<!DOCTYPE html>' +
    '<html lang="zh-CN"><head><meta charset="utf-8" />' +
    '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
    '<title>Heartflow 照片日记</title>' +
    '<style>' +
    '*{box-sizing:border-box;margin:0;padding:0;}' +
    'body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#fff;color:#1a1a1a;}' +
    '.page{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;' +
    'min-height:100vh;padding:24px 20px;page-break-after:always;}' +
    '.photo{width:100%;max-width:900px;}' +
    '.photo img{width:100%;height:auto;display:block;border-radius:6px;}' +
    '.meta{width:100%;max-width:900px;margin-top:16px;text-align:center;}' +
    '.date{font-size:18px;font-weight:600;color:#333;}' +
    '.caption{font-size:15px;color:#444;margin-top:6px;}' +
    '.entry-caption{font-size:13px;color:#777;margin-top:4px;}' +
    '.tags{margin-top:8px;font-size:12px;color:#888;}' +
    '.tags span{margin:0 4px;}' +
    '@media print{.page{page-break-after:always;}}' +
    '</style></head><body>' +
    pages.join('') +
    '</body></html>'
  )
}

/** HTML 文本转义（防止说明里的 < > & 破坏结构） */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * 打开打印窗口并触发打印。
 * - 弹窗被拦截（window.open 返回 null）→ 返回 false，由 UI 降级提示。
 * - 成功打开 → 写入 HTML、聚焦、打印，返回 true。
 */
export function openPrintWindow(html: string): boolean {
  const w = typeof window !== 'undefined' ? window.open('', '_blank') : null
  if (!w) return false
  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  // dataURL 内联，加载极快；留极小延时确保渲染完成再打印
  setTimeout(() => {
    try {
      w.print()
    } catch {
      /* 打印失败不阻断（如用户取消） */
    }
  }, 250)
  return true
}

/**
 * 下载一个 Blob 为本地文件（不触云）。
 * 创建临时 <a> + objectURL + click，用后 revoke。
 */
export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
