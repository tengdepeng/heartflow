// 7D 素页入口构造 · 纯逻辑回归
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LONGHALL_PLAIN_PREF_KEY, buildReading3DHref, readLonghallPlainPref } from '../reading-3d-entry'

const BASE = 'http://localhost:5173/#/reading'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('reading-3d-entry', () => {
  it('显式素页入口写 plain=1，显式 3D 入口写 plain=0', () => {
    expect(buildReading3DHref('reading-3d.html', { plain: true, locationHref: BASE }))
      .toBe('http://localhost:5173/reading-3d.html?plain=1')
    expect(buildReading3DHref('reading-3d.html', { plain: false, locationHref: BASE }))
      .toBe('http://localhost:5173/reading-3d.html?plain=0')
  })

  it('未显式指定时沿用 hf:longhall:plain-access=1 偏好', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === LONGHALL_PLAIN_PREF_KEY ? '1' : null) })
    expect(readLonghallPlainPref()).toBe(true)
    expect(buildReading3DHref('reading-3d.html?start=room&room=garden&from=courtyard', { locationHref: BASE }))
      .toBe('http://localhost:5173/reading-3d.html?start=room&room=garden&from=courtyard&plain=1')
  })

  it('偏好为 0、未设置或读取抛错时不污染 3D 默认路径', () => {
    vi.stubGlobal('localStorage', { getItem: () => '0' })
    expect(readLonghallPlainPref()).toBe(false)
    expect(buildReading3DHref('reading-3d.html', { locationHref: BASE })).toBe('http://localhost:5173/reading-3d.html')
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') } })
    expect(readLonghallPlainPref()).toBe(false)
    expect(buildReading3DHref('reading-3d.html', { locationHref: BASE })).toBe('http://localhost:5173/reading-3d.html')
  })

  it('显式 plain=false 覆盖已保存的素页偏好，显式 plain=true 覆盖 0 偏好', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1' })
    expect(buildReading3DHref('reading-3d.html', { plain: false, locationHref: BASE }))
      .toBe('http://localhost:5173/reading-3d.html?plain=0')
    vi.stubGlobal('localStorage', { getItem: () => '0' })
    expect(buildReading3DHref('reading-3d.html', { plain: true, locationHref: BASE }))
      .toBe('http://localhost:5173/reading-3d.html?plain=1')
  })
})