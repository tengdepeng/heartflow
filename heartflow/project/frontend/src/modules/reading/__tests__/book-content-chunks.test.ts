import { describe, it, expect, vi, beforeEach } from 'vitest'

const invokeMock = vi.fn()
vi.mock('../../../utils/platform', () => ({ isTauriRuntime: () => true }))
vi.mock('../../../engine/tauri-invoke', () => ({ getTauriInvoke: async () => invokeMock }))

import { loadBookContent, BOOK_CONTENT_FILE_PREFIX } from '../book-content'
import { storage } from '../../../engine/storage'

const enc = new TextEncoder()

function setChunkMeta(bookId: string, chunks: number, chars: number): void {
  storage.setKV(`${BOOK_CONTENT_FILE_PREFIX}${bookId}`, JSON.stringify({ chunks, chars }))
}

describe('loadBookContent · 大书分块加载', () => {
  beforeEach(() => {
    invokeMock.mockReset()
    storage.removeKV?.(`${BOOK_CONTENT_FILE_PREFIX}t1`)
    storage.removeKV?.(`${BOOK_CONTENT_FILE_PREFIX}t2`)
  })

  it('优先二进制 IPC、每批并发 3 块并按原顺序拼回', async () => {
    setChunkMeta('t1', 5, 5)
    const chunks = ['甲', '乙', '丙', '丁', '戊']
    let inflight = 0
    let maxInflight = 0
    invokeMock.mockImplementation(async (cmd: string, args: { index: number }) => {
      expect(cmd).toBe('cmd_book_chunk_read_raw')
      inflight++
      maxInflight = Math.max(maxInflight, inflight)
      await new Promise(resolve => setTimeout(resolve, 5))
      inflight--
      return enc.encode(chunks[args.index])
    })

    expect(await loadBookContent('t1')).toBe('甲乙丙丁戊')
    expect(invokeMock).toHaveBeenCalledTimes(5)
    expect(maxInflight).toBe(3)
  })

  it('raw 命令不可用时回退旧字符串命令', async () => {
    setChunkMeta('t2', 2, 4)
    invokeMock.mockImplementation(async (cmd: string, args: { index: number }) => {
      if (cmd === 'cmd_book_chunk_read_raw') throw new Error('command not found')
      expect(cmd).toBe('cmd_book_chunk_read')
      return ['你好', '世界'][args.index]
    })

    expect(await loadBookContent('t2')).toBe('你好世界')
  })

  it('Uint8Array 与 ArrayBuffer 响应均按 UTF-8 正确解码', async () => {
    setChunkMeta('t1', 2, 3)
    invokeMock.mockImplementation(async (_cmd: string, args: { index: number }) => {
      if (args.index === 0) return enc.encode('中文')
      const bytes = enc.encode('🙂')
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    })

    expect(await loadBookContent('t1')).toBe('中文🙂')
  })
})