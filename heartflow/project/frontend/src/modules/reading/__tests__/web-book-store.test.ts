import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// ---- 内存版 OPFS 最小实现（测试不依赖真实浏览器文件系统） ----
class MemFileHandle {
  data = ''
  constructor(_name: string) {}
  async createWritable() {
    let buf = ''
    let closed = false
    return {
      write: async (chunk: string | Blob) => {
        buf += typeof chunk === 'string' ? chunk : await chunk.text()
      },
      close: async () => {
        if (closed) return
        closed = true
        this.data = buf
      },
    }
  }
  async getFile() {
    const data = this.data
    return { text: async () => data }
  }
}

class MemDirHandle {
  dirs = new Map<string, MemDirHandle>()
  files = new Map<string, MemFileHandle>()
  constructor(public name: string) {}
  async getDirectoryHandle(name: string, opts: { create?: boolean } = {}) {
    const found = this.dirs.get(name)
    if (found) return found
    if (!opts.create) throw new Error(`NotFoundError: ${name}`)
    const dir = new MemDirHandle(name)
    this.dirs.set(name, dir)
    return dir
  }
  async getFileHandle(name: string, opts: { create?: boolean } = {}) {
    const found = this.files.get(name)
    if (found) return found
    if (!opts.create) throw new Error(`NotFoundError: ${name}`)
    const f = new MemFileHandle(name)
    this.files.set(name, f)
    return f
  }
  async removeEntry(name: string, _opts: { recursive?: boolean } = {}) {
    if (this.files.delete(name)) return
    if (this.dirs.delete(name)) return
    throw new Error(`NotFoundError: ${name}`)
  }
}

function stubOpfs() {
  const root = new MemDirHandle('root')
  const storage = { getDirectory: async () => root }
  vi.stubGlobal('navigator', {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    maxTouchPoints: 0,
    storage,
  } as any)
  return root
}

beforeEach(async () => {
  vi.resetModules()
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('web-book-store · OPFS 优先分块', () => {
  it('检测到 OPFS 时写入分块、按序读回、按 generation 清理且不伤新版本', async () => {
    const root = stubOpfs()
    const mod = await import('../web-book-store')
    mod.resetWebBookStoreForTests()
    const text = '甲'.repeat(40) + '乙'.repeat(40) + '丙'.repeat(40)
    const r1 = await mod.writeWebBookChunks('book_a', text, 50)
    expect(r1.backend).toBe('opfs')
    expect(r1.chunks).toBe(3)
    expect(await mod.readWebBookChunks('book_a', 'opfs', r1.generation, r1.chunks)).toBe(text)

    const text2 = '新版本正文'.repeat(30)
    const r2 = await mod.writeWebBookChunks('book_a', text2, 50)
    expect(r2.generation).not.toBe(r1.generation)
    await mod.clearWebBookChunks('book_a', 'opfs', r1.generation)
    expect(await mod.readWebBookChunks('book_a', 'opfs', r2.generation, r2.chunks)).toBe(text2)
    await expect(mod.readWebBookChunks('book_a', 'opfs', r1.generation, r1.chunks)).rejects.toThrow()

    const booksDir = root.dirs.get('heartflow-books')!
    await mod.clearWebBookChunks('book_a', 'opfs')
    expect(booksDir.dirs.size).toBe(0)
  })

  it('OPFS 不可用且无 IndexedDB 时返回 null 并抛出明确错误', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      storage: undefined,
    } as any)
    vi.stubGlobal('indexedDB', undefined)
    const mod = await import('../web-book-store')
    expect(mod.detectWebBookStore()).toBeNull()
    await expect(mod.writeWebBookChunks('book_b', 'x', 10)).rejects.toThrow('不支持 OPFS / IndexedDB')
  })
})

describe('book-content · Web 大书溢出与迁移', () => {
  it('超过阈值走 OPFS，不把大正文写进整库 KV，loadBookContent 可还原', async () => {
    stubOpfs()
    const mod = await import('../book-content')
    const big = '春'.repeat(2_000_001) + '秋'.repeat(2_000_050) // > 2M 阈值且跨 2 个 4M 分块
    expect(big.length).toBeGreaterThan(4_000_000)

    await mod.saveBookContentAsync('big_web', big, { normalized: true })
    expect(mod.getBookContent('big_web')).toBe('')
    const meta = mod.getBookFileMeta('big_web')
    expect(meta?.backend).toBe('opfs')
    expect(meta?.chunks).toBe(2)
    expect(meta?.normalized).toBe(true)
    expect(meta?.generation).toBeTruthy()
    expect(mod.hasBookContent('big_web')).toBe(true)
    expect(await mod.loadBookContent('big_web')).toBe(big)

    // 覆盖更新：写入新 generation 后旧 generation 清理，读取新正文
    const big2 = '冬'.repeat(2_100_000)
    await mod.saveBookContentAsync('big_web', big2)
    const meta2 = mod.getBookFileMeta('big_web')
    expect(meta2?.chars).toBe(big2.length)
    expect(meta2?.generation).not.toBe(meta?.generation)
    expect(await mod.loadBookContent('big_web')).toBe(big2)
    await new Promise((r) => setTimeout(r, 0))
    expect(await mod.loadBookContent('big_web')).toBe(big2)
  })

  it('旧内联大书迁移到 OPFS 后清空内联 KV，并保留目录/续读所需元信息', async () => {
    stubOpfs()
    const [{ storage }, mod] = await Promise.all([
      import('../../../engine/storage'),
      import('../book-content'),
    ])
    const big = '文'.repeat(2_100_000)
    storage.setKV(`${mod.BOOK_CONTENT_PREFIX}legacy_big`, big)
    storage.setKV('hf:reading:books', JSON.stringify([{ id: 'legacy_big' }]))

    const n = await mod.migrateLargeInlineBookContents()
    expect(n).toBe(1)
    expect(mod.getBookContent('legacy_big')).toBe('')
    expect(mod.getBookFileMeta('legacy_big')?.backend).toBe('opfs')
    expect(await mod.loadBookContent('legacy_big')).toBe(big)

    // 再次迁移应跳过已有元信息的书
    expect(await mod.migrateLargeInlineBookContents()).toBe(0)
  })

  it('移除书时清理 OPFS 分块与元信息', async () => {
    const root = stubOpfs()
    const mod = await import('../book-content')
    const big = '删'.repeat(2_000_100)
    await mod.saveBookContentAsync('rm_big', big)
    const meta = mod.getBookFileMeta('rm_big')
    expect(meta?.backend).toBe('opfs')
    mod.removeBookContent('rm_big')
    await new Promise((r) => setTimeout(r, 0))
    expect(mod.getBookFileMeta('rm_big')).toBeNull()
    expect(mod.hasBookContent('rm_big')).toBe(false)
    const booksDir = root.dirs.get('heartflow-books')!
    await vi.waitFor(() => expect(booksDir.dirs.size).toBe(0))
  })
})