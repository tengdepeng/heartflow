// ============================================================
// clip · isExternalClipAllowed 存储异常 fail-closed（D7 加固回归）
// ------------------------------------------------------------
// 盯住 isExternalClipAllowed 的 catch 分支：loadSchema 抛错 ⇒ 返回 false（不出网），
// 而非 fail-open 的 true。删掉 fail-closed ⇒ 用例立刻报红。
// ============================================================
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('@/engine/storage/core', () => ({
  loadSchema: () => {
    throw new Error('corrupted storage')
  },
  saveSchema: () => {},
}))

import { isExternalClipAllowed, fetchClipMeta, EMPTY_CLIP } from '../clip'

describe('isExternalClipAllowed · 存储异常 fail-closed（D7）', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('loadSchema 抛错 ⇒ 返回 false（不出网），而非 fail-open 的 true', () => {
    expect(isExternalClipAllowed()).toBe(false)
  })

  it('存储异常 ⇒ fetchClipMeta 零请求并返回空结果', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const meta = await fetchClipMeta('https://example.com/a')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(meta).toEqual(EMPTY_CLIP)
  })
})
