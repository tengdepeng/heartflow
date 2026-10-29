// ============================================================
// 数据源连接器 · Bearer Token 收束回归（宪法第1条·本地私有·fail-closed）
// ------------------------------------------------------------
// 为什么必须有本文件：原实现 `if (source.authToken) headers.Authorization = Bearer …`
// 会把 token 发往**任意解析落点**——包括相对路径解析到的本机 origin、以及
// fetch 跨源重定向后的第三方主机，造成凭证外泄。
// 本文件盯着 isTokenScopeMatch 守卫本身：删掉收束逻辑 ⇒ 用例立刻报红。
// ============================================================
import { describe, it, expect } from 'vitest'
import { isTokenScopeMatch, type DataSourceConfig } from '../datasource-connector'

function mk(over: Partial<DataSourceConfig>): DataSourceConfig {
  return {
    id: 's',
    name: 's',
    type: 'polling',
    source: '',
    format: 'json',
    ...over,
  } as DataSourceConfig
}

describe('isTokenScopeMatch · 凭证收束守卫', () => {
  it('绝对 URL 且同源 ⇒ 发 token', () => {
    const s = mk({ source: 'https://api.example.com/data', authToken: 'secret' })
    expect(isTokenScopeMatch(s, new URL('https://api.example.com/data'))).toBe(true)
  })

  it('相对 URL（解析到本机 origin 的本地数据源）⇒ 不发 token', () => {
    const s = mk({ source: '/api/local', authToken: 'secret' })
    expect(isTokenScopeMatch(s, new URL('/api/local', 'http://127.0.0.1:1'))).toBe(false)
  })

  it('跨源主机（含重定向落点）⇒ 不发 token', () => {
    const s = mk({ source: 'https://api.example.com', authToken: 'secret' })
    expect(isTokenScopeMatch(s, new URL('https://evil.example.org/x'))).toBe(false)
  })

  it('配置了 token 但 source 非绝对 URL（如 host:port 简写）⇒ 不发 token', () => {
    const s = mk({ source: 'localhost:8080/feed', authToken: 'secret' })
    expect(isTokenScopeMatch(s, new URL('http://localhost:8080/feed'))).toBe(false)
  })

  it('无 token ⇒ 不发', () => {
    const s = mk({ source: 'https://api.example.com', authToken: '' })
    expect(isTokenScopeMatch(s, new URL('https://api.example.com'))).toBe(false)
  })

  it('source 是畸形绝对 URL ⇒ 安全回落 false（不发 token）', () => {
    const s = mk({ source: 'http://%%%invalid', authToken: 'secret' })
    // 畸形由函数内部 new URL(source.source) 触发异常并 catch 回落，
    // url 参数只需是合法 URL 对象即可。
    expect(isTokenScopeMatch(s, new URL('http://example.com'))).toBe(false)
  })
})
