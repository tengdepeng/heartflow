import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchUrl = vi.fn()
const readTextFile = vi.fn()
const ocrRunner = vi.fn()

vi.mock('../../../../engine/library/api', () => ({
  fetchUrl: (...args: unknown[]) => fetchUrl(...args),
  readTextFile: (...args: unknown[]) => readTextFile(...args),
}))

vi.mock('../ocr', () => ({
  recognizeImages: (...args: unknown[]) => ocrRunner(...args),
}))

import {
  detectUrlKind,
  imagePathsFromMarkdown,
  ingest,
  ingestFile,
  ingestFileContent,
  ingestOcrText,
  ingestText,
  isLocalTextFile,
} from '../ingest'

beforeEach(() => {
  fetchUrl.mockReset()
  readTextFile.mockReset()
  ocrRunner.mockReset()
})

describe('alchemy/ingest 形态判定', () => {
  it('detectUrlKind 识别 http(s)', () => {
    expect(detectUrlKind('https://mp.weixin.qq.com/s/abc')).toBe('url')
    expect(detectUrlKind('这是一段文字')).toBe('text')
  })

  it('isLocalTextFile 只认 md/txt', () => {
    expect(isLocalTextFile('a.md')).toBe(true)
    expect(isLocalTextFile('a.markdown')).toBe(true)
    expect(isLocalTextFile('a.txt')).toBe(true)
    expect(isLocalTextFile('a.png')).toBe(false)
  })

  it('imagePathsFromMarkdown 抽出图片地址', () => {
    expect(imagePathsFromMarkdown('# t\n\n![a](assets/a.jpg)\n![b](https://x/b.png)'))
      .toEqual(['assets/a.jpg', 'https://x/b.png'])
  })
})

describe('alchemy/ingest 文本', () => {
  it('纯文本入口：标题取首行，origin=clipboard', () => {
    const r = ingestText('第一行标题\n正文内容足够长')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.doc.title).toBe('第一行标题')
      expect(r.doc.kind).toBe('text')
      expect(r.doc.origin).toBe('clipboard')
    }
  })

  it('Markdown 入口：title 由 normalizeDoc 从 # 推导', () => {
    const r = ingestText('# 真标题\n\n正文')
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.doc.title).toBe('真标题')
  })

  it('空内容 fail-soft', () => {
    expect(ingestText('   ').ok).toBe(false)
  })
})

describe('alchemy/ingest URL', () => {
  it('抓取成功：读正文文件，meta 带 articleId', async () => {
    fetchUrl.mockResolvedValueOnce({
      success: true,
      data: {
        article: {
          id: 'art_1',
          title: '测试文章',
          contentMdPath: 'md/art_1.md',
          contentTextPath: '',
          excerpt: '摘要',
          sourceAccount: '公众号',
          author: '作者',
        },
        duplicated: false,
      },
    })
    readTextFile.mockResolvedValueOnce({ success: true, data: '# 测试文章\n\n正文内容' })
    const r = await ingest('https://mp.weixin.qq.com/s/abc')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.doc.kind).toBe('url')
      expect(r.doc.title).toBe('测试文章')
      expect(r.doc.meta.articleId).toBe('art_1')
      expect(r.doc.text).toContain('正文内容')
    }
  })

  it('抓取成功但正文空：提示图片消息走 OCR', async () => {
    fetchUrl.mockResolvedValueOnce({
      success: true,
      data: {
        article: { id: 'art_2', title: '图片消息', contentMdPath: '', contentTextPath: '', excerpt: '' },
        duplicated: false,
      },
    })
    const r = await ingest('https://mp.weixin.qq.com/s/img')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toContain('OCR')
  })

  it('公众号图片消息：自动 OCR，合并识别正文与图片占位', async () => {
    fetchUrl.mockResolvedValueOnce({
      success: true,
      data: {
        article: {
          id: 'art_img',
          title: '图片消息',
          contentMdPath: 'md/art_img.md',
          excerpt: '',
          sourceAccount: '',
          author: '',
        },
        duplicated: false,
      },
    })
    readTextFile.mockResolvedValueOnce({
      success: true,
      data: '# 图片消息\n\n![](assets/art_img/1.jpg)\n![](assets/art_img/2.jpg)',
    })
    ocrRunner.mockResolvedValueOnce({
      ok: true,
      text: '甲方案导致乙结果\n甲方案和丙方案不同',
      elapsedMs: 12,
      confidence: 88,
      errors: [],
    })
    const r = await ingest('https://mp.weixin.qq.com/s?t=pages/image_detail&mid=1', {
      ocrRunner,
      resolveAsset: (p: string) => `resolved:${p}`,
    })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.doc.ocrApplied).toBe(true)
      expect(r.doc.meta.ocrApplied).toBe('true')
      expect(r.doc.text).toContain('甲方案')
      expect(r.doc.markdown).toContain('![图片](assets/art_img/1.jpg)')
    }
    expect(ocrRunner).toHaveBeenCalledWith([
      'resolved:assets/art_img/1.jpg',
      'resolved:assets/art_img/2.jpg',
    ])
  })

  it('普通图文正文足够长时不触发 OCR', async () => {
    fetchUrl.mockResolvedValueOnce({
      success: true,
      data: {
        article: { id: 'art_long', title: '长文', contentMdPath: 'md/art_long.md', excerpt: '' },
        duplicated: false,
      },
    })
    readTextFile.mockResolvedValueOnce({
      success: true,
      data: `# 长文\n\n${'正文内容足够长'.repeat(12)}\n\n![](assets/a.jpg)`,
    })
    const r = await ingest('https://example.com/long', { ocrRunner })
    expect(r.ok).toBe(true)
    expect(ocrRunner).not.toHaveBeenCalled()
  })

  it('图片消息 OCR 未开启时给出明确原因', async () => {
    fetchUrl.mockResolvedValueOnce({
      success: true,
      data: {
        article: { id: 'art_off', title: '图片消息', contentMdPath: 'md/art_off.md', excerpt: '' },
        duplicated: false,
      },
    })
    readTextFile.mockResolvedValueOnce({ success: true, data: '# 图片消息\n\n![](assets/a.jpg)' })
    ocrRunner.mockResolvedValueOnce({
      ok: false,
      text: '',
      elapsedMs: 0,
      confidence: 0,
      error: 'OCR 未开启（设置里打开「图片文字识别」）',
      errors: [],
    })
    const r = await ingest('https://mp.weixin.qq.com/s?t=pages/image_detail&mid=2', {
      ocrRunner,
      resolveAsset: (p: string) => p,
    })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toContain('OCR 未开启')
  })

  it('抓取失败 fail-soft', async () => {
    fetchUrl.mockResolvedValueOnce({ success: false, error: 'network' })
    const r = await ingestUrlDirect('https://example.com/x')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toBe('network')
  })
})

describe('alchemy/ingest 文件', () => {
  it('读文件成功，标题取文件名', async () => {
    readTextFile.mockResolvedValueOnce({ success: true, data: '# 文件内标题\n正文' })
    const r = await ingestFile('notes/我的笔记.md')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.doc.kind).toBe('file')
      expect(r.doc.title).toBe('我的笔记')
    }
  })

  it('非文本扩展名直接拒', async () => {
    const r = await ingestFile('pic.png')
    expect(r.ok).toBe(false)
  })

  it('系统选择器读入的内容：kind=file，标题取文件名', () => {
    const r = ingestFileContent('我的笔记.txt', '# 文件内标题\n正文')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.doc.kind).toBe('file')
      expect(r.doc.title).toBe('我的笔记')
      expect(r.doc.meta.inputType).toBe('picked')
      expect(r.doc.text).toContain('正文')
    }
  })
})

describe('alchemy/ingest OCR', () => {
  it('OCR 文本归一化：kind=image，ocrApplied=true', () => {
    const r = ingestOcrText('识别出的标题\n识别出的正文', ['/tmp/a.png'])
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.doc.kind).toBe('image')
      expect(r.doc.ocrApplied).toBe(true)
      expect(r.doc.images).toEqual(['/tmp/a.png'])
    }
  })

  it('OCR 空文本 fail-soft', () => {
    expect(ingestOcrText('  ', []).ok).toBe(false)
  })
})

// 直接导入避免与统一入口的判定耦合
async function ingestUrlDirect(url: string) {
  const { ingestUrl } = await import('../ingest')
  return ingestUrl(url)
}
