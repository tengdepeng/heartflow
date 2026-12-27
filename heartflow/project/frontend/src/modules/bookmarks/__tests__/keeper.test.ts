import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bookmark } from '../bookmarks'
import type { KeeperStatus } from '../keeper'

const { getInvokeMock, kvStore } = vi.hoisted(() => ({
  getInvokeMock: vi.fn(),
  kvStore: new Map<string, unknown>(),
}))
vi.mock('../../../engine/tauri-invoke', () => ({ getTauriInvoke: getInvokeMock }))
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, fallback: unknown) => (kvStore.has(key) ? kvStore.get(key) : fallback),
    setKV: (key: string, value: unknown) => { kvStore.set(key, value) },
  },
}))

import { useBookmarks } from '../bookmarks'
import {
  clampKeeperDays,
  formatKeeperBytes,
  formatKeeperTime,
  getKeeperStatus,
  keeperItemsFromBookmarks,
  keeperSummary,
  listKeeperVersions,
  normalizeKeeperUrl,
  readKeeperVersion,
  refreshKeeperItem,
  removeKeeperItem,
  scheduleKeeperSync,
  setKeeperGlobal,
  setKeeperItem,
  syncKeeperFromBookmarks,
  syncKeeperItems,
} from '../keeper'

function bm(url: string, title = '', extra: Partial<Bookmark> = {}): Bookmark {
  return { bookmark_id: url, url, title, ...extra } as Bookmark
}

const STATUS: KeeperStatus = {
  enabled: true,
  interval_days: 7,
  total: 2,
  checked: 1,
  changed: 1,
  failed: 0,
  queued: 0,
  total_bytes: 2048,
  items: [],
}

describe('keeper 纯函数', () => {
  it('只保留 http(s) 并去掉 hash', () => {
    expect(normalizeKeeperUrl('  https://example.com/a?x=1#top  ')).toBe('https://example.com/a?x=1')
    expect(normalizeKeeperUrl('http://example.com/')).toBe('http://example.com/')
    expect(normalizeKeeperUrl('javascript:alert(1)')).toBe('')
    expect(normalizeKeeperUrl('file:///C:/secret')).toBe('')
    expect(normalizeKeeperUrl('')).toBe('')
    expect(normalizeKeeperUrl('not a url')).toBe('')
  })

  it('书签清单转保活项：去重、去 hash、过滤非 http(s)', () => {
    const items = keeperItemsFromBookmarks([
      bm('https://a.example/1#sec', '  A  '),
      bm('https://a.example/1', 'A dup'),
      bm('javascript:alert(1)', 'Bad'),
      bm('https://b.example/2', ''),
    ])
    expect(items).toEqual([
      { url: 'https://a.example/1', title: 'A', enabled: true },
      { url: 'https://b.example/2', title: '', enabled: true },
    ])
  })

  it('周期钳制在 1~365 天', () => {
    expect(clampKeeperDays(0)).toBe(1)
    expect(clampKeeperDays(-5)).toBe(1)
    expect(clampKeeperDays(999)).toBe(365)
    expect(clampKeeperDays('14')).toBe(14)
    expect(clampKeeperDays('abc')).toBe(7)
  })

  it('格式化字节、时间与汇总', () => {
    expect(formatKeeperBytes(512)).toBe('512 B')
    expect(formatKeeperBytes(2048)).toBe('2.0 KB')
    expect(formatKeeperBytes(2 * 1024 * 1024)).toBe('2.0 MB')
    expect(formatKeeperTime(null)).toBe('尚未检查')
    expect(formatKeeperTime(0)).toBe('尚未检查')
    expect(formatKeeperTime(new Date(2026, 0, 2, 3, 4).getTime())).toBe('2026-01-02 03:04')
    expect(keeperSummary(null)).toBe('未启用')
    expect(keeperSummary(STATUS)).toBe('2 条 · 已检 1 · 留存 1 · 2.0 KB')
  })
})

describe('keeper Tauri 命令桥接', () => {
  const invoke = vi.fn()

  beforeEach(() => {
    invoke.mockReset()
    getInvokeMock.mockReset()
    getInvokeMock.mockResolvedValue(invoke)
  })

  it('同步清单使用 cmd_bk_keeper_sync 并去除无效项', async () => {
    invoke.mockResolvedValue(1)
    const n = await syncKeeperFromBookmarks([bm('https://example.com/a#x', 'A'), bm('ftp://x')])
    expect(n).toBe(1)
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_sync', {
      items: [{ url: 'https://example.com/a', title: 'A', enabled: true }],
    })
  })

  it('status 解析 JSON 字符串，异常时降级 null', async () => {
    invoke.mockResolvedValueOnce(JSON.stringify(STATUS))
    expect(await getKeeperStatus()).toEqual(STATUS)

    invoke.mockResolvedValueOnce('{bad json')
    expect(await getKeeperStatus()).toBeNull()
  })

  it('void 命令成功返回 true（区分 null 返回值与失败）', async () => {
    invoke.mockResolvedValue(undefined)
    expect(await setKeeperGlobal({ enabled: true, intervalDays: 999 })).toBe(true)
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_set_global', {
      enabled: true,
      intervalDays: 365,
    })
    invoke.mockResolvedValue(undefined)
    expect(await setKeeperItem('https://example.com/a#x', { enabled: false })).toBe(true)
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_set', {
      url: 'https://example.com/a',
      enabled: false,
    })
    invoke.mockResolvedValue(undefined)
    expect(await removeKeeperItem('https://example.com/a')).toBe(true)
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_remove', { url: 'https://example.com/a' })
  })

  it('手动重抓、版本列表与快照读取参数正确', async () => {
    const state = { url: 'https://example.com/a', version_count: 1 }
    invoke.mockResolvedValueOnce(JSON.stringify({ state, changed: true, message: '已新增版本' }))
    expect(await refreshKeeperItem('https://example.com/a#top')).toEqual({
      state,
      changed: true,
      message: '已新增版本',
    })
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_refresh', { url: 'https://example.com/a' })

    invoke.mockResolvedValueOnce(JSON.stringify([{ version_no: 2, html_rel: 'a/2.html' }]))
    expect(await listKeeperVersions('https://example.com/a')).toEqual([
      { version_no: 2, html_rel: 'a/2.html' },
    ])
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_versions', { url: 'https://example.com/a' })

    invoke.mockResolvedValueOnce('<html>...</html>')
    expect(await readKeeperVersion('https://example.com/a', 2)).toBe('<html>...</html>')
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_read_version', {
      url: 'https://example.com/a',
      versionNo: 2,
    })
  })

  it('命令抛错时静默降级', async () => {
    invoke.mockRejectedValue(new Error('ipc failed'))
    expect(await syncKeeperItems([{ url: 'https://example.com', title: 'A', enabled: true }])).toBe(0)
    expect(await getKeeperStatus()).toBeNull()
    expect(await setKeeperGlobal({ enabled: false })).toBe(false)
    expect(await listKeeperVersions('https://example.com')).toEqual([])
  })

  it('非 Tauri 环境不调用 invoke', async () => {
    getInvokeMock.mockResolvedValue(null)
    expect(await getKeeperStatus()).toBeNull()
    expect(await setKeeperGlobal({ enabled: true })).toBe(false)
    expect(await syncKeeperFromBookmarks([bm('https://example.com')])).toBe(0)
    expect(invoke).not.toHaveBeenCalled()
  })

  it('scheduleKeeperSync 防抖合并多次保存', async () => {
    vi.useFakeTimers()
    try {
      invoke.mockResolvedValue(3)
      const provider = () => [bm('https://example.com/a', 'A')]
      scheduleKeeperSync(provider)
      scheduleKeeperSync(provider)
      scheduleKeeperSync(provider)
      await vi.advanceTimersByTimeAsync(1200)
      expect(invoke).toHaveBeenCalledTimes(1)
      expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_sync', {
        items: [{ url: 'https://example.com/a', title: 'A', enabled: true }],
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('删除最后一个同 URL 书签时调用 cmd_bk_keeper_remove', async () => {
    kvStore.set('hf:bookmarks_v2', [
      bm('https://example.com/dup#a', 'A'),
      bm('https://example.com/dup#b', 'B'),
    ])
    const store = useBookmarks()
    store.load()
    store.remove('https://example.com/dup#a')
    await new Promise((r) => setTimeout(r, 0))
    // 同 URL 仍有另一条书签时不应清理
    expect(invoke).not.toHaveBeenCalledWith('cmd_bk_keeper_remove', expect.anything())
    store.remove('https://example.com/dup#b')
    await new Promise((r) => setTimeout(r, 0))
    expect(invoke).toHaveBeenCalledWith('cmd_bk_keeper_remove', { url: 'https://example.com/dup' })
  })
})
