// ============================================================
// 榜单通道（rank-feed）模块测试
// 隔离 storage（vi.hoisted + Map 后端），验证接入位的增删、启用开关、
// 下游取源（仅启用时供给）、状态。本模块为叶子，不碰 AI 重链。
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'

const hoisted = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return { store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (hoisted.store.has(k) ? hoisted.store.get(k) : d),
    setKV: (k: string, v: unknown) => void hoisted.store.set(k, v),
    removeKV: (k: string) => void hoisted.store.delete(k),
  },
}))

import {
  getSources,
  addSource,
  removeSource,
  isEnabled,
  setEnabled,
  getEnabledSources,
  getStatus,
  isValidSourceUrl,
} from '../rank-feed'

beforeEach(() => hoisted.store.clear())

describe('接入位增删', () => {
  it('初始为空', () => {
    expect(getSources()).toEqual([])
  })

  it('添加返回 label 缺省取 host', () => {
    const s = addSource({ url: 'https://feed.example/rank.json' })
    expect(s).not.toBeNull()
    expect(s!.label).toBe('feed.example')
    expect(getSources()).toHaveLength(1)
  })

  it('允许自定义 label', () => {
    const s = addSource({ url: 'https://a.example/x', label: '我的源' })
    expect(s!.label).toBe('我的源')
  })

  it('空 URL 与重复 URL 返回 null 且不写入', () => {
    expect(addSource({ url: '   ' })).toBeNull()
    addSource({ url: 'https://a.example/x' })
    expect(addSource({ url: 'https://a.example/x' })).toBeNull()
    expect(getSources()).toHaveLength(1)
  })

  it('删除按 id', () => {
    const a = addSource({ url: 'https://a.example/x' })!
    const b = addSource({ url: 'https://b.example/y' })!
    removeSource(a.id)
    const list = getSources()
    expect(list).toHaveLength(1)
    expect(list[0].id).toBe(b.id)
  })
})

// 协议白名单：源 URL 会经 getEnabledSources() 流向下游（镜我/顾问），
// 下游任何一处 fetch 就是 SSRF / 本地文件读取面，所以校验必须卡在写入侧。
describe('URL 协议白名单（安全）', () => {
  const BAD = [
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///C:/Windows/win.ini',
    'vbscript:msgbox(1)',
    'ftp://a.example/x',
    'chrome-extension://abc/x',
    'not-a-url',
    '//protocol-relative.example/x',
    '',
  ]

  it.each(BAD)('拒绝写入危险协议：%s', (url) => {
    expect(addSource({ url })).toBeNull()
    // 关键反向断言：不能只断言返回值，必须验证「真的没落盘」
    expect(getSources()).toEqual([])
  })

  it('拒绝时 UI 可据此给出精确原因（isValidSourceUrl 与 addSource 判定一致）', () => {
    for (const url of BAD) expect(isValidSourceUrl(url)).toBe(false)
    expect(isValidSourceUrl('https://ok.example/feed.json')).toBe(true)
    expect(isValidSourceUrl('http://localhost:8080/feed')).toBe(true)
  })

  it('拒绝无主机名的 http(s) 形态（标准 URL 会直接抛，仍保留兜底判定）', () => {
    // 这些形态 new URL() 本身就抛 ERR_INVALID_URL，走 catch 分支
    for (const url of ['http://', 'http:///', 'https://']) {
      expect(isValidSourceUrl(url)).toBe(false)
      expect(addSource({ url })).toBeNull()
    }
    // 防御性说明：'http:///etc/passwd' 被 WHATWG URL 归一化为 host='etc'
    // （即 http://etc/passwd），是**合法**的 http 地址，不是绕过口子。
    expect(new URL('http:///etc/passwd').hostname).toBe('etc')
  })

  it('拒绝非法项后仍能正常接受合法项（白名单不是一刀切封禁）', () => {
    addSource({ url: 'javascript:alert(1)' })
    const ok = addSource({ url: 'https://feed.example/a.json' })
    expect(ok).not.toBeNull()
    expect(getSources()).toHaveLength(1)
    expect(getSources()[0].url).toBe('https://feed.example/a.json')
  })
})

describe('启用开关与下游取源', () => {
  it('默认关闭', () => {
    expect(isEnabled()).toBe(false)
    expect(getEnabledSources()).toEqual([])
  })

  it('启用后下游可取全部源，关闭即零供给', () => {
    addSource({ url: 'https://a.example/x' })
    addSource({ url: 'https://b.example/y' })
    setEnabled(true)
    expect(isEnabled()).toBe(true)
    expect(getEnabledSources()).toHaveLength(2)
    setEnabled(false)
    expect(getEnabledSources()).toEqual([])
  })
})

describe('getStatus', () => {
  it('聚合 enabled / 源数 / 出口闸同意', () => {
    addSource({ url: 'https://a.example/x' })
    setEnabled(true)
    const st = getStatus(true)
    expect(st.enabled).toBe(true)
    expect(st.sourceCount).toBe(1)
    expect(st.consented).toBe(true)
    const off = getStatus(false)
    expect(off.consented).toBe(false)
  })
})
