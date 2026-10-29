// ============================================================
// 网页剪藏服务测试（clip.ts）
// ============================================================
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest'
import { loadSchema, saveSchema } from '../../../engine/storage/core'
import {
  fetchClipMeta,
  normalizeUrl,
  faviconUrl,
  EMPTY_CLIP,
  isExternalClipAllowed,
  clipTargetOrigin,
} from '../clip'

function setClipConsent(value: boolean): void {
  const schema = loadSchema()
  schema.config.complianceOverride.allowExternalClipFetch = value
  saveSchema(schema)
}

const SAMPLE_HTML = `<!DOCTYPE html>
<html>
<head>
  <title>示例文章标题</title>
  <meta name="description" content="这是一段页面描述" />
  <meta property="og:title" content="OG 标题" />
  <meta property="og:image" content="https://img.example.com/cover.png" />
  <meta property="og:type" content="article" />
</head>
<body>
  <p>第一段正文内容，用于估算阅读时长。</p>
  <p>第二段正文内容。</p>
</body>
</html>`

function stubFetchOk(html: string) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    text: () => Promise.resolve(html),
  }))
}

function stubFetchFail() {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('normalizeUrl', () => {
  it('为缺失协议补充 https', () => {
    expect(normalizeUrl('example.com/a')).toBe('https://example.com/a')
  })
  it('保留已有协议', () => {
    expect(normalizeUrl('http://example.com')).toBe('http://example.com')
  })
  it('空输入返回空串', () => {
    expect(normalizeUrl('  ')).toBe('')
  })
})

describe('faviconUrl', () => {
  it('从 URL 提取域名 favicon 地址', () => {
    expect(faviconUrl('https://example.com/path')).toBe('https://example.com/favicon.ico')
  })
  it('非法 URL 返回空串', () => {
    expect(faviconUrl('')).toBe('')
  })
})

describe('fetchClipMeta', () => {
  it('成功抓取页面元数据', async () => {
    stubFetchOk(SAMPLE_HTML)
    const meta = await fetchClipMeta('https://example.com/article')
    expect(meta.title).toBe('OG 标题')
    expect(meta.description).toBe('这是一段页面描述')
    expect(meta.previewImage).toBe('https://img.example.com/cover.png')
    expect(meta.contentType).toBe('article')
    expect(meta.readingTime).toBeGreaterThan(0)
    expect(meta.excerpt).toContain('第一段正文内容')
  })

  it('抓取失败时优雅降级为空结果', async () => {
    stubFetchFail()
    const meta = await fetchClipMeta('https://blocked.example.com')
    expect(meta).toEqual(EMPTY_CLIP)
  })

  it('非 2xx 响应返回空结果', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    const meta = await fetchClipMeta('https://example.com/404')
    expect(meta).toEqual(EMPTY_CLIP)
  })

  it('空 URL 直接返回空结果且不发起请求', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const meta = await fetchClipMeta('')
    expect(meta).toEqual(EMPTY_CLIP)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('检测视频类型页面', async () => {
    stubFetchOk(`<html><head><meta property="og:type" content="video.other" /></head><body></body></html>`)
    const meta = await fetchClipMeta('https://example.com/video')
    expect(meta.contentType).toBe('video')
  })
})

// ============================================================
// 第1条·本地私有 显式同意闸回归（breeze 范式）
// 盯着 isExternalClipAllowed 守卫本身：置 false ⇒ fetchClipMeta 零请求。
// ============================================================
describe('clip · 第1条 显式同意闸（breeze 范式）', () => {
  beforeEach(() => setClipConsent(true))
  afterEach(() => setClipConsent(true))

  it('默认开启 ⇒ 同意闸为 true（不硬拒，保留剪藏功能）', () => {
    expect(isExternalClipAllowed()).toBe(true)
  })

  it('开启 ⇒ 向目标发起抓取（阳性对照）', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve('<html><head><title>示例</title></head><body>正文</body></html>'),
    })
    vi.stubGlobal('fetch', fetchMock)
    const meta = await fetchClipMeta('example.com/article')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(meta.title).toBe('示例')
  })

  it('关闭 ⇒ 零请求发出（fail-closed），返回空结果', async () => {
    setClipConsent(false)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const meta = await fetchClipMeta('example.com/article')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(meta).toEqual(EMPTY_CLIP)
  })
})

describe('clipTargetOrigin · 目标 origin 解析（供 UI 明示 + 确认粒度）', () => {
  it('公网 URL ⇒ 返回 origin（含 scheme，默认端口省略）', () => {
    expect(clipTargetOrigin('example.com/article')).toBe('https://example.com')
    expect(clipTargetOrigin('https://news.example.org/x')).toBe('https://news.example.org')
  })
  it('⚠️ 非默认端口必须保留（只取 host 会让 :8443 被 https://A 的确认免掉）', () => {
    expect(clipTargetOrigin('https://example.com:8443/other')).toBe('https://example.com:8443')
  })
  it('⚠️ scheme 必须保留（https → http 明文降级须重新确认）', () => {
    expect(clipTargetOrigin('http://example.com/plain')).toBe('http://example.com')
    expect(clipTargetOrigin('http://example.com/plain')).not.toBe(
      clipTargetOrigin('https://example.com/x'),
    )
  })
  it('环回/本机 ⇒ 返回对应 origin', () => {
    expect(clipTargetOrigin('http://127.0.0.1:8080/x')).toBe('http://127.0.0.1:8080')
    expect(clipTargetOrigin('http://localhost:3000')).toBe('http://localhost:3000')
  })
  it('畸形输入 ⇒ 返回空串（不抛错）', () => {
    expect(clipTargetOrigin('http://%%%bad')).toBe('')
  })
})
