// ============================================================
// 阅览殿 · 书籍块结构正文
// ============================================================
// 背景：book-content.ts 的正文是纯 string，只能承载连续文本。
// 本模块给正文加一层「块结构」：段落 / 标题 / 引用 / 列表 / 表格 /
// 图片 / 链接 / 视频，供书内编辑器消费。
//
// 向下兼容（不丢老书）：
//   · 新键 hf:reading:blocks:<bookId> 存块数组
//   · 新键无数据时，loadBlocks 惰性回退到旧纯文本（book-content），
//     按空行切成 paragraph 块；不主动写回，等用户编辑落盘时才迁移。
//   · blocksToParagraphs 把任意块拍平为段落文本，供沉浸阅读器 / TTS 复用。
//
// 宪法：本地私有（块内容只写本地 storage；图片/视频本体走本地媒体 blob，
// 外链只存 URL 与打开动作，不自动联网）。超级自定义（块类型可增删排序）。
// ============================================================

import { storage } from '../../engine/storage'
import { getBookContent } from './book-content'

/** 块正文 key 前缀（每本书独立，与 content 前缀平行） */
export const BOOK_BLOCKS_PREFIX = 'hf:reading:blocks:'
/** 续编位置 key 前缀（编辑光标 / 焦点块 / 滚动像素，与阅读进度解耦） */
export const BOOK_EDIT_POS_PREFIX = 'hf:reading:editpos:'

function blocksKey(bookId: string): string {
  return `${BOOK_BLOCKS_PREFIX}${bookId}`
}
function editPosKey(bookId: string): string {
  return `${BOOK_EDIT_POS_PREFIX}${bookId}`
}

function makeId(): string {
  try {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `blk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  } catch {
    return `blk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  }
}

// ---- 块类型 ----

export type BlockType =
  | 'paragraph' | 'heading' | 'quote' | 'list' | 'table'
  | 'image' | 'link' | 'video'

interface BlockBase {
  id: string
  type: BlockType
}

export interface ParagraphBlock extends BlockBase { type: 'paragraph'; text: string }
export interface HeadingBlock extends BlockBase { type: 'heading'; text: string; level: 2 | 3 | 4 }
export interface QuoteBlock extends BlockBase { type: 'quote'; text: string; source?: string }
export interface ListBlock extends BlockBase { type: 'list'; items: string[]; ordered?: boolean }
export interface TableBlock extends BlockBase { type: 'table'; header: string[]; rows: string[][] }
/** imageRef 为本地媒体 blob 引用（putMediaBlob 返回值）；url 为外链图，二者取其一 */
export interface ImageBlock extends BlockBase {
  type: 'image'
  imageRef?: string
  url?: string
  caption?: string
  alt?: string
}
/** 链接块：存储 URL + 标题，打开走宿主合规门控；snapshot 预留给后续「存包」 */
export interface LinkBlock extends BlockBase {
  type: 'link'
  url: string
  title: string
  note?: string
  snapshot?: string
}
/** 视频块：本地 blob 或外链；后续画中画浮层按 block.id 联动 */
export interface VideoBlock extends BlockBase {
  type: 'video'
  videoRef?: string
  url?: string
  caption?: string
  poster?: string
}

export type BookBlock =
  | ParagraphBlock | HeadingBlock | QuoteBlock | ListBlock
  | TableBlock | ImageBlock | LinkBlock | VideoBlock

/** 续编位置（焦点块 / 块内字符偏移 / 滚动像素） */
export interface EditPosition {
  blockId: string
  caretOffset: number
  scrollTop: number
  updatedAt: string
}

export const BLOCK_TYPE_META: Record<BlockType, { label: string; icon: string; hint: string }> = {
  paragraph: { label: '段落', icon: '¶', hint: '普通文字段落' },
  heading: { label: '标题', icon: 'H', hint: '分节标题' },
  quote: { label: '引用', icon: '❝', hint: '引文与出处' },
  list: { label: '列表', icon: '≡', hint: '逐行条目' },
  table: { label: '表格', icon: '▦', hint: '数据表' },
  image: { label: '图片', icon: '▧', hint: '本地图片或外链图' },
  link: { label: '链接', icon: '↗', hint: '外部网站链接' },
  video: { label: '视频', icon: '▷', hint: '本地视频或外链视频' },
}

/** 创建一个空块（工厂保持同步，无存储副作用） */
export function newBlock(type: BlockType): BookBlock {
  const id = makeId()
  switch (type) {
    case 'heading': return { id, type, text: '', level: 2 }
    case 'quote': return { id, type, text: '', source: '' }
    case 'list': return { id, type, items: [''], ordered: false }
    case 'table': return { id, type, header: ['列1', '列2'], rows: [['', '']] }
    case 'image': return { id, type, imageRef: '', caption: '', alt: '' }
    case 'link': return { id, type, url: '', title: '', note: '' }
    case 'video': return { id, type, videoRef: '', caption: '' }
    case 'paragraph':
    default: return { id, type: 'paragraph', text: '' }
  }
}

/** 读块正文：新键优先；无新键时从旧纯文本惰性迁移（不写回） */
export function loadBlocks(bookId: string): BookBlock[] {
  if (!bookId) return []
  const raw = storage.getKV<string>(blocksKey(bookId), '')
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.filter(isBookBlock)
    } catch { /* 损坏数据当作无块，回退纯文本 */ }
  }
  const legacy = getBookContent(bookId)
  return legacy ? plainTextToBlocks(legacy) : []
}

/** 写块正文（覆盖写） */
export function saveBlocks(bookId: string, blocks: BookBlock[]): void {
  if (!bookId) return
  storage.setKV(blocksKey(bookId), JSON.stringify(blocks))
}

/** 是否已有结构化块正文 */
export function hasStructuredBlocks(bookId: string): boolean {
  if (!bookId) return false
  const raw = storage.getKV<string>(blocksKey(bookId), '')
  if (!raw) return false
  try { return Array.isArray(JSON.parse(raw)) } catch { return false }
}

/** 删除块正文（书被移除时调用） */
export function removeBlocks(bookId: string): void {
  if (!bookId) return
  storage.removeKV?.(blocksKey(bookId))
  storage.removeKV?.(editPosKey(bookId))
  try {
    storage.setKV(blocksKey(bookId), '')
    storage.setKV(editPosKey(bookId), '')
  } catch { /* noop */ }
}

/** 旧纯文本 → 块：空行分段，保留段落内换行 */
export function plainTextToBlocks(text: string): BookBlock[] {
  if (!text) return []
  return text
    .split(/\n\s*\n/)
    .map(seg => seg.trim())
    .filter(Boolean)
    .map(segment => ({ id: makeId(), type: 'paragraph' as const, text: segment }))
}

/** 块 → 段落文本数组（供沉浸阅读器 / TTS / 搜索消费；不产生虚假内容） */
export function blocksToParagraphs(blocks: BookBlock[]): string[] {
  const out: string[] = []
  for (const b of blocks) {
    switch (b.type) {
      case 'paragraph':
      case 'heading':
      case 'quote':
        if (b.text.trim()) out.push(b.text.trim())
        break
      case 'list':
        for (const item of b.items) if (item.trim()) out.push(item.trim())
        break
      case 'table':
        for (const row of b.rows) {
          const line = row.filter(Boolean).join(' · ')
          if (line) out.push(line)
        }
        break
      case 'image':
        if (b.caption?.trim()) out.push(b.caption.trim())
        break
      case 'link':
        if (b.title.trim()) out.push(b.title.trim())
        break
      case 'video':
        if (b.caption?.trim()) out.push(b.caption.trim())
        break
    }
  }
  return out
}

/** 块 → 连续纯文本（向下兼容旧消费者，如问书 / 摘录） */
export function blocksToPlainText(blocks: BookBlock[]): string {
  return blocksToParagraphs(blocks).join('\n\n')
}

/**
 * 块 → Markdown（保结构投影，供导图 / 图谱提取用）。
 * 与 blocksToPlainText 不同：标题保留 # 层级、列表保留 - / 1.、表格保留管道行，
 * 让 alchemize 能读出真实的父子关系。只输出用户写下的文字 / 图注 / 链接标题；
 * 本地 blob 不编造文件名或 URL，空图空视频不产出占位内容。
 */
export function blocksToMarkdown(blocks: BookBlock[]): string {
  const parts: string[] = []
  for (const b of blocks) {
    switch (b.type) {
      case 'paragraph':
        if (b.text.trim()) parts.push(b.text.trim())
        break
      case 'heading':
        if (b.text.trim()) parts.push(`${'#'.repeat(Math.min(6, Math.max(1, b.level)))} ${b.text.trim()}`)
        break
      case 'quote': {
        const lines = b.text.trim().split('\n').map(l => `> ${l}`)
        if (b.source?.trim()) lines.push(`> — ${b.source.trim()}`)
        if (b.text.trim()) parts.push(lines.join('\n'))
        break
      }
      case 'list': {
        let n = 0
        const lines = b.items
          .map((it) => {
            const text = it.trim()
            if (!text) return ''
            n += 1
            return `${b.ordered ? `${n}.` : '-'} ${text}`
          })
          .filter(Boolean)
        if (lines.length) parts.push(lines.join('\n'))
        break
      }
      case 'table': {
        const cells = (xs: string[]) => `| ${xs.map(x => x.trim() || ' ').join(' | ')} |`
        const rows = b.rows.filter(r => r.some(c => c.trim()))
        if (b.header.some(h => h.trim()) || rows.length) {
          parts.push([cells(b.header), cells(b.header.map(() => '---')), ...rows.map(cells)].join('\n'))
        }
        break
      }
      case 'image': {
        const label = b.caption?.trim() || b.alt?.trim()
        // 外链图保留 Markdown 语法（alchemize 会取 alt）；本地 blob 只留用户写的说明。
        // 无任何说明时不产出「图片」占位，避免通用词被误抽成实体。
        if (!label) break
        parts.push(b.url?.trim() ? `![${label}](${b.url.trim()})` : `【图片】${label}`)
        break
      }
      case 'link': {
        const title = b.title.trim() || b.url.trim()
        if (!title) break
        parts.push(b.url.trim() ? `[${title}](${b.url.trim()})` : title)
        if (b.note?.trim()) parts.push(b.note.trim())
        break
      }
      case 'video': {
        const label = b.caption?.trim()
        if (!label) break
        parts.push(`【视频】${label}`)
        break
      }
    }
  }
  return parts.join('\n\n')
}

// ---- 纯函数 CRUD（不改入参） ----

export function updateBlock(blocks: BookBlock[], id: string, patch: Partial<BookBlock>): BookBlock[] {
  return blocks.map(b => (b.id === id ? ({ ...b, ...patch } as BookBlock) : b))
}

export function deleteBlock(blocks: BookBlock[], id: string): BookBlock[] {
  return blocks.filter(b => b.id !== id)
}

/** 把 id 块移动到 targetId 位置之前；targetId 为空则移到末尾 */
export function moveBlock(blocks: BookBlock[], id: string, targetId: string): BookBlock[] {
  const from = blocks.findIndex(b => b.id === id)
  if (from < 0) return blocks
  const next = blocks.slice()
  const [moved] = next.splice(from, 1)
  if (!targetId) { next.push(moved); return next }
  const to = next.findIndex(b => b.id === targetId)
  if (to < 0) { next.push(moved); return next }
  next.splice(to, 0, moved)
  return next
}

export function duplicateBlock(blocks: BookBlock[], id: string): BookBlock[] {
  const idx = blocks.findIndex(b => b.id === id)
  if (idx < 0) return blocks
  const clone = JSON.parse(JSON.stringify(blocks[idx])) as BookBlock
  clone.id = makeId()
  const next = blocks.slice()
  next.splice(idx + 1, 0, clone)
  return next
}

function isBookBlock(v: unknown): v is BookBlock {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.id === 'string' && o.id.length > 0 && typeof o.type === 'string'
    && Object.prototype.hasOwnProperty.call(BLOCK_TYPE_META, o.type)
}

// ---- 续编位置（与阅读进度解耦，独立键） ----

export function loadEditPos(bookId: string): EditPosition | null {
  if (!bookId) return null
  const raw = storage.getKV<string>(editPosKey(bookId), '')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as EditPosition
    if (typeof parsed.blockId !== 'string') return null
    return {
      blockId: parsed.blockId,
      caretOffset: Math.max(0, Number(parsed.caretOffset) || 0),
      scrollTop: Math.max(0, Number(parsed.scrollTop) || 0),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch { return null }
}

export function saveEditPos(bookId: string, blockId: string, caretOffset = 0, scrollTop = 0): void {
  if (!bookId || !blockId) return
  const pos: EditPosition = {
    blockId,
    caretOffset: Math.max(0, Math.floor(caretOffset)),
    scrollTop: Math.max(0, Math.floor(scrollTop)),
    updatedAt: new Date().toISOString(),
  }
  storage.setKV(editPosKey(bookId), JSON.stringify(pos))
}
