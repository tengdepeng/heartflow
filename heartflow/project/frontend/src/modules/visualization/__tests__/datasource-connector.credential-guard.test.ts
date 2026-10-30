// ============================================================
// 数据源连接器 · 凭证守卫（D5/D6 加固回归）
// ------------------------------------------------------------
// D5：source.headers 中直接注入的 Authorization 必须被剔除，
//     凭证唯一出口是 isTokenScopeMatch 守卫（authToken 字段）。
// D6：重定向落点必须逐跳按实际 host 重新裁决凭证；跨源落点 fail-closed 拒绝，
//     杜绝 fetch 默认跟随把 Bearer Token 带往用户未预期的主机。
// 盯着守卫本身：删掉任一保护 ⇒ 用例立刻报红。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useDataSourceConnector, type DataSourceConfig } from '../datasource-connector'

function mk(over: Partial<DataSourceConfig>): DataSourceConfig {
  return {
    id: 's',
    name: 's',
    type: 'rest-api',
    source: '',
    format: 'json',
    ...over,
  } as DataSourceConfig
}

function okJson(body: unknown) {
  return {
    ok: true,
    status: 200,
    type: 'basic',
    json: () => Promise.resolve(body),
    headers: { get: () => null },
  }
}

describe('fetchData · D5 凭证唯一出口（无 Authorization 旁路）', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()))
  afterEach(() => vi.unstubAllGlobals())

  it('source.headers 注入的 Authorization 被剔除，仅保留守卫签发的 Bearer', async () => {
    const source = mk({
      id: 'd5',
      source: 'https://api.example.com/data',
      authToken: 'secret',
      headers: { Authorization: 'Bearer injected', 'X-Custom': 'cv' },
    })
    const fetchMock = vi.fn().mockResolvedValue(okJson({ a: 1 }))
    vi.stubGlobal('fetch', fetchMock)

    const c = useDataSourceConnector()
    c.registerSource(source)
    await c.connectSource('d5')
    await c.fetchData('d5')

    const init = fetchMock.mock.calls[0][1]
    expect(init.headers.Authorization).toBe('Bearer secret')
    expect(init.headers.Authorization).not.toBe('Bearer injected')
    expect(init.headers['X-Custom']).toBe('cv')
  })

  it('大小写变体的 authorization 同样被剔除', async () => {
    const source = mk({
      id: 'd5b',
      source: 'https://api.example.com/data',
      authToken: 'secret',
      headers: { AUTHORIZATION: 'Bearer injected' },
    })
    const fetchMock = vi.fn().mockResolvedValue(okJson({ a: 1 }))
    vi.stubGlobal('fetch', fetchMock)

    const c = useDataSourceConnector()
    c.registerSource(source)
    await c.connectSource('d5b')
    await c.fetchData('d5b')

    const init = fetchMock.mock.calls[0][1]
    expect(init.headers.Authorization).toBe('Bearer secret')
  })
})

describe('fetchData · D6 重定向落点逐跳守卫', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('同源重定向：跟随且凭证随同携带', async () => {
    const source = mk({
      id: 'd6a',
      source: 'https://api.example.com/data',
      authToken: 'secret',
    })
    const fetchMock = vi.fn()
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 301,
        type: 'basic',
        headers: { get: (k: string) => (k === 'Location' ? 'https://api.example.com/next' : null) },
      }),
    )
    fetchMock.mockImplementationOnce(() => Promise.resolve(okJson({ b: 2 })))
    vi.stubGlobal('fetch', fetchMock)

    const c = useDataSourceConnector()
    c.registerSource(source)
    await c.connectSource('d6a')
    const data = await c.fetchData('d6a')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.com/next')
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer secret')
    expect(data).toEqual({ b: 2 })
  })

  it('跨源重定向落点：fail-closed 拒绝跟随，凭证不外泄', async () => {
    const source = mk({
      id: 'd6b',
      source: 'https://api.example.com/data',
      authToken: 'secret',
    })
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 301,
      type: 'basic',
      headers: { get: (k: string) => (k === 'Location' ? 'https://evil.example.org/x' : null) },
    })
    vi.stubGlobal('fetch', fetchMock)

    const c = useDataSourceConnector()
    c.registerSource(source)
    await c.connectSource('d6b')
    await expect(c.fetchData('d6b')).rejects.toThrow(/跨源重定向被拒绝/)
    // 未向 evil 主机发起第二跳
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('opaqueredirect（无法检视落点的跨源重定向）：fail-closed 拒绝', async () => {
    const source = mk({
      id: 'd6c',
      source: 'https://api.example.com/data',
      authToken: 'secret',
    })
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 0,
      type: 'opaqueredirect',
      headers: { get: () => null },
    })
    vi.stubGlobal('fetch', fetchMock)

    const c = useDataSourceConnector()
    c.registerSource(source)
    await c.connectSource('d6c')
    await expect(c.fetchData('d6c')).rejects.toThrow(/无法安全跟随/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('无重定向的正常响应：行为与改造前一致（凭证仅发往 configuredHost）', async () => {
    const source = mk({
      id: 'd6d',
      source: 'https://api.example.com/data',
      authToken: 'secret',
    })
    const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    const c = useDataSourceConnector()
    c.registerSource(source)
    await c.connectSource('d6d')
    const data = await c.fetchData('d6d')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer secret')
    expect(data).toEqual({ ok: true })
  })
})
