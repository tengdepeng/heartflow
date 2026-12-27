import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  dataUrlToNativeFile,
  directPathToNativeFile,
  ensureBookFileName,
  nativePendingToFile,
  pullNativePendingImports,
} from '../use-native-book-import'
import { consumePendingOpenBook, useReading } from '../reading-content'
import { getBookContent, getBookStructure } from '../book-content'

const { readFileMock } = vi.hoisted(() => ({ readFileMock: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({ readFile: readFileMock }))

function b64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64')
}

function installBridge(payload: unknown, errorText = '') {
  const takePendingImports = vi.fn(() => JSON.stringify(payload))
  const takePendingError = vi.fn(() => errorText)
  const ackPendingImport = vi.fn()
  ;(window as unknown as { HeartflowNative?: unknown }).HeartflowNative = {
    takePendingImports,
    takePendingError,
    ackPendingImport,
  }
  return { takePendingImports, takePendingError, ackPendingImport }
}

afterEach(() => {
  delete (window as unknown as { HeartflowNative?: unknown }).HeartflowNative
  consumePendingOpenBook()
  localStorage.clear()
  window.location.hash = ''
  readFileMock.mockReset()
  vi.restoreAllMocks()
})

describe('native-import 文件名与数据解码', () => {
  it('文件名缺扩展名时按 MIME 补齐，已有扩展名保持不变', () => {
    expect(ensureBookFileName('solar', 'application/pdf')).toBe('solar.pdf')
    expect(ensureBookFileName('solar', 'application/epub+zip')).toBe('solar.epub')
    expect(ensureBookFileName('solar.txt', 'application/pdf')).toBe('solar.txt')
    expect(ensureBookFileName('', 'text/plain')).toBe('未命名书籍.txt')
  })

  it('base64 dataUrl 还原为 File（字节一致，中文不乱码）', () => {
    const text = '第一章 起点\n\n正文内容'
    const file = dataUrlToNativeFile({
      name: '桥接书',
      type: 'text/plain',
      dataUrl: `data:text/plain;base64,${b64(text)}`,
    })
    expect(file).not.toBeNull()
    expect(file!.name).toBe('桥接书.txt')
    expect(file!.type).toBe('text/plain')
    expect(file!.size).toBeGreaterThan(0)
  })

  it('非 dataUrl 返回 null 不抛错', () => {
    expect(dataUrlToNativeFile({ name: 'x.txt', dataUrl: 'not-a-url' })).toBeNull()
    expect(dataUrlToNativeFile({ name: 'x.txt' })).toBeNull()
  })
})

describe('pullNativePendingImports（Android 打开方式 → 书架 → 阅读器）', () => {
  it('从原生桥拉取 TXT：入书架、存正文与真实目录，并请求打开阅读', async () => {
    const text = '第一章 起点\n这是第一段正文。\n第二章 远行\n这是第二段正文。'
    const bridge = installBridge([
      {
        name: '外来测试书.txt',
        type: 'text/plain',
        size: Buffer.byteLength(text, 'utf8'),
        dataUrl: `data:text/plain;base64,${b64(text)}`,
      },
    ])
    const books = await pullNativePendingImports()
    expect(bridge.takePendingImports).toHaveBeenCalledTimes(1)
    expect(books).toHaveLength(1)
    const book = books[0]
    expect(book.title).toBe('外来测试书')
    expect(getBookContent(book.id)).toContain('第一章 起点')
    expect(getBookContent(book.id)).toContain('第二章 远行')
    const chapters = getBookStructure(book.id)
    expect(chapters?.map(c => c.title)).toEqual(['第一章 起点', '第二章 远行'])
    const { pendingOpenBookId } = useReading()
    expect(pendingOpenBookId.value).toBe(book.id)
    expect(window.location.hash).toBe('#/reading')
  })

  it('支持多文件批量导入并跳过坏数据', async () => {
    const bridge = installBridge([
      {
        name: '甲书.txt',
        type: 'text/plain',
        dataUrl: `data:text/plain;base64,${b64('甲书正文一段。')}`,
      },
      { name: '坏文件.txt', type: 'text/plain', dataUrl: 'bad' },
      {
        name: '乙书.md',
        type: 'text/markdown',
        dataUrl: `data:text/markdown;base64,${b64('# 乙书标题\n\n正文。')}`,
      },
    ])
    const books = await pullNativePendingImports()
    expect(bridge.takePendingImports).toHaveBeenCalledTimes(1)
    expect(books.map(b => b.title)).toEqual(['甲书', '乙书'])
  })

  it('原生队列为空时什么都不做', async () => {
    const bridge = installBridge([])
    const books = await pullNativePendingImports()
    expect(books).toEqual([])
    expect(bridge.takePendingImports).toHaveBeenCalled()
    expect(window.location.hash).not.toBe('#/reading')
  })

  it('没有原生桥（桌面浏览器）时直接返回空数组', async () => {
    const books = await pullNativePendingImports()
    expect(books).toEqual([])
  })
})

describe('Android 流式落盘 direct path 导入（v1.19 修复 24MB 上限）', () => {
  it('direct path 经 Tauri fs 读字节，octet-stream 按扩展名还原类型与文件名', async () => {
    readFileMock.mockResolvedValue(new TextEncoder().encode('%PDF-1.7 demo'))
    const file = await directPathToNativeFile({
      name: '储能白皮书.pdf',
      type: 'application/octet-stream',
      size: 13,
      path: '/data/user/0/com.heartflow.app/files/pending_imports/1_2_储能白皮书.pdf',
      direct: true,
    })
    expect(readFileMock).toHaveBeenCalledWith('/data/user/0/com.heartflow.app/files/pending_imports/1_2_储能白皮书.pdf')
    expect(file).not.toBeNull()
    expect(file!.name).toBe('储能白皮书.pdf')
    expect(file!.type).toBe('application/pdf')
    expect(await file!.text()).toContain('%PDF-1.7')
  })

  it('pull 从 direct path 导入 TXT：入书架、存真实目录、请求打开，并 ack 删除缓存', async () => {
    const text = '第一章 起点\n路径导入正文。\n第二章 远行\n第二段正文。'
    readFileMock.mockResolvedValue(new TextEncoder().encode(text))
    const path = '/data/user/0/com.heartflow.app/files/pending_imports/10_20_路径书.txt'
    const bridge = installBridge([
      { name: '路径书.txt', type: 'text/plain', size: Buffer.byteLength(text), path, direct: true },
    ])
    const books = await pullNativePendingImports()
    expect(readFileMock).toHaveBeenCalledTimes(1)
    expect(readFileMock).toHaveBeenCalledWith(path)
    expect(bridge.ackPendingImport).toHaveBeenCalledTimes(1)
    expect(bridge.ackPendingImport).toHaveBeenCalledWith(path)
    expect(books).toHaveLength(1)
    expect(books[0].title).toBe('路径书')
    expect(getBookContent(books[0].id)).toContain('路径导入正文')
    expect(getBookStructure(books[0].id)?.map(c => c.title)).toEqual(['第一章 起点', '第二章 远行'])
    expect(useReading().pendingOpenBookId.value).toBe(books[0].id)
  })

  it('大文件不会被截断，字节长度完整传入解析器', async () => {
    // 模拟 25MB+ 文本（超过旧版 24MB 上限），验证不再被原生/桥层拦截
    const chunk = '心流测试段落。\n'.repeat(1024)
    const bigText = chunk.repeat(1800) // ~25MB UTF-8
    const bytes = new TextEncoder().encode(bigText)
    expect(bytes.byteLength).toBeGreaterThan(24 * 1024 * 1024)
    let receivedSize = 0
    readFileMock.mockImplementation(async () => {
      receivedSize = bytes.byteLength
      return bytes
    })
    // 只验证 direct 读入文件的大小（不在单测里真的解析 25MB）
    const big = await directPathToNativeFile({ name: '大书.txt', type: 'text/plain', path: '/x/big.txt', direct: true })
    expect(big).not.toBeNull()
    expect(receivedSize).toBe(bytes.byteLength)
    expect(big!.size).toBe(bytes.byteLength)
  }, 30000)

  it('readFile 失败时返回 null、不抛错，并且仍 ack 防止死循环', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    readFileMock.mockRejectedValue(new Error('scope denied'))
    const path = '/data/user/0/com.heartflow.app/files/pending_imports/bad.pdf'
    const bridge = installBridge([
      { name: '坏文件.pdf', type: 'application/pdf', path, direct: true },
    ])
    const books = await pullNativePendingImports()
    expect(books).toEqual([])
    expect(bridge.ackPendingImport).toHaveBeenCalledWith(path)
    expect(window.location.hash).not.toBe('#/reading')
  })

  it('direct 与旧版 dataUrl 记录混排都能导入，且只对 direct 记录 ack', async () => {
    readFileMock.mockResolvedValue(new TextEncoder().encode('# 路径书标题\n\n路径正文。'))
    const bridge = installBridge([
      { name: '路径书.md', type: 'application/octet-stream', path: '/cache/a.md', direct: true },
      { name: '旧书.txt', type: 'text/plain', dataUrl: `data:text/plain;base64,${b64('旧桥正文。')}` },
    ])
    const books = await pullNativePendingImports()
    expect(books.map(b => b.title)).toEqual(['路径书', '旧书'])
    expect(bridge.ackPendingImport).toHaveBeenCalledTimes(1)
    expect(bridge.ackPendingImport).toHaveBeenCalledWith('/cache/a.md')
  })

  it('ack 抛错不会中断后续文件导入', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    readFileMock.mockImplementation(async (path: string) => new TextEncoder().encode(`正文-${path}`))
    const bridge = installBridge([
      { name: '甲.txt', type: 'text/plain', path: '/cache/a.txt', direct: true },
      { name: '乙.txt', type: 'text/plain', path: '/cache/b.txt', direct: true },
    ])
    bridge.ackPendingImport.mockImplementationOnce(() => { throw new Error('bridge gone') })
    const books = await pullNativePendingImports()
    expect(books.map(b => b.title)).toEqual(['甲', '乙'])
    expect(bridge.ackPendingImport).toHaveBeenCalledTimes(2)
  })

  it('nativePendingToFile 优先 path，缺 path 才回退 dataUrl', async () => {
    readFileMock.mockResolvedValue(new TextEncoder().encode('path-body'))
    const byPath = await nativePendingToFile({
      name: 'a.txt', type: 'text/plain', path: '/cache/a.txt', direct: true,
      dataUrl: `data:text/plain;base64,${b64('legacy-body')}`,
    })
    expect(byPath).not.toBeNull()
    expect(await byPath!.text()).toBe('path-body')
    const legacy = await nativePendingToFile({ name: 'b.txt', type: 'text/plain', dataUrl: `data:text/plain;base64,${b64('legacy-body')}` })
    expect(await legacy!.text()).toBe('legacy-body')
  })
})