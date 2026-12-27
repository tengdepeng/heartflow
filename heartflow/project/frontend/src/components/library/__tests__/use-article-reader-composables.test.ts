// ArticleReaderPanel 拆分契约测试：文档/划线、TTS、导航字号三组注入式 composable
import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useArticleReaderNav } from '../composables/use-article-reader-nav'
import { useArticleReaderTts } from '../composables/use-article-reader-tts'
import {
  decodeFileTextPayload,
  stripLeadingDuplicateTitle,
} from '../composables/use-article-reader-document'

function article(overrides: Record<string, any> = {}): any {
  return {
    id: 'a1', title: '文章', excerpt: '摘要', contentMdPath: 'md/a1.md',
    contentTextPath: 'txt/a1.txt', contentSource: 'summary', ...overrides,
  }
}

describe('正文解码与重复标题', () => {
  it('裸正文原样返回，JSON 编码正文正确解码', () => {
    expect(decodeFileTextPayload('# 标题\n正文')).toBe('# 标题\n正文')
    expect(decodeFileTextPayload(JSON.stringify('# 标题\n\n正文'))).toBe('# 标题\n\n正文')
    expect(decodeFileTextPayload('"未闭合')).toBe('"未闭合')
    expect(decodeFileTextPayload(null)).toBe('')
  })

  it('仅当开头 H1 与文章标题一致时去重，不误删正文标题层级', () => {
    const md = '# 我的文章\n\n第一段\n\n## 小节\n内容'
    expect(stripLeadingDuplicateTitle(md, '我的文章')).toBe('第一段\n\n## 小节\n内容')
    expect(stripLeadingDuplicateTitle(md, '其它标题')).toBe(md)
    expect(stripLeadingDuplicateTitle('## 我的文章\n\n正文', '我的文章')).toBe('## 我的文章\n\n正文')
    expect(stripLeadingDuplicateTitle(md, '')).toBe(md)
  })
})

describe('导航与字号 composable', () => {
  it('上下篇由 siblings 与当前 id 派生；边界返回 null', () => {
    const a = article()
    const list = [article({ id: 'a0' }), a, article({ id: 'a2' })]
    const emit = vi.fn()
    const nav = useArticleReaderNav({
      article: () => a,
      collectionId: () => null,
      siblings: () => list,
      emit,
      collections: ref([{ id: 'c1', kind: 'collection' }, { id: 'c2', kind: 'feed' }] as any),
      api: { copyArticleTo: vi.fn(), detachArticle: vi.fn(), updateArticle: vi.fn() } as any,
    })
    expect(nav.prevArticle.value?.id).toBe('a0')
    expect(nav.nextArticle.value?.id).toBe('a2')
    expect(nav.targetCollections.value.length).toBe(1)
  })

  it('字号边界夹紧 14..26，主题常量不变', () => {
    const nav = useArticleReaderNav({
      article: () => article(), collectionId: () => null, siblings: () => [], emit: vi.fn(),
      collections: ref([] as any),
      api: { copyArticleTo: vi.fn(), detachArticle: vi.fn(), updateArticle: vi.fn() } as any,
    })
    for (let i = 0; i < 20; i++) nav.bigger()
    expect(nav.fontSize.value).toBe(26)
    for (let i = 0; i < 30; i++) nav.smaller()
    expect(nav.fontSize.value).toBe(14)
    expect(nav.THEMES.map((t: any) => t.key)).toEqual(['warm', 'ink', 'indigo', 'night'])
    expect(nav.HL_COLORS.length).toBe(5)
  })

  it('归架清空目标、移出当前文集触发 close', async () => {
    const copy = vi.fn().mockResolvedValue({ success: true })
    const detach = vi.fn().mockResolvedValue({ success: true })
    const emit = vi.fn()
    const nav = useArticleReaderNav({
      article: () => article(), collectionId: () => null, siblings: () => [], emit,
      collections: ref([] as any),
      api: { copyArticleTo: copy, detachArticle: detach, updateArticle: vi.fn() } as any,
    })
    nav.copyTarget.value = 'c1'
    await nav.copyTo()
    expect(copy).toHaveBeenCalledWith('a1', 'c1')
    expect(nav.copyTarget.value).toBe('')
    await nav.markRead()
    expect(emit).not.toHaveBeenCalled()
  })
})

describe('TTS composable', () => {
  it('朗读文本优先渲染文本；速率循环在四档间回绕', () => {
    const tts = {
      supported: true,
      state: ref('idle'),
      progress: ref({ index: 0, total: 0 }),
      sentences: ref([]),
      rate: ref(1),
      speak: vi.fn(), pause: vi.fn(), resume: vi.fn(), stop: vi.fn(), setRate: vi.fn(),
    }
    const reader = useArticleReaderTts({
      article: () => article(),
      tts: tts as any,
      api: { updateArticle: vi.fn().mockResolvedValue({ success: true }) } as any,
      contentEl: ref(null),
      plainText: ref('纯文本'),
      renderedText: ref('渲染文本'),
    })
    expect(reader.readAloudText()).toBe('渲染文本')
    reader.cycleRate()
    expect(tts.setRate).toHaveBeenCalledWith(1.2)
    tts.rate.value = 1.5
    reader.cycleRate()
    expect(tts.setRate).toHaveBeenCalledWith(0.8)
  })

  it('toggleSpeak 按 idle→playing→paused 分派，不重复启动', () => {
    const tts = {
      supported: true,
      state: ref('idle'),
      progress: ref({ index: 0, total: 0 }),
      sentences: ref([]),
      rate: ref(1),
      speak: vi.fn(), pause: vi.fn(), resume: vi.fn(), stop: vi.fn(), setRate: vi.fn(),
    }
    const reader = useArticleReaderTts({
      article: () => article(),
      tts: tts as any,
      api: { updateArticle: vi.fn().mockResolvedValue({ success: true }) } as any,
      contentEl: ref(null),
      plainText: ref('纯文本'),
      renderedText: ref('渲染文本'),
    })
    reader.toggleSpeak()
    expect(tts.speak).toHaveBeenCalledTimes(1)
    tts.state.value = 'playing'
    reader.toggleSpeak()
    expect(tts.pause).toHaveBeenCalledTimes(1)
    tts.state.value = 'paused'
    reader.toggleSpeak()
    expect(tts.resume).toHaveBeenCalledTimes(1)
    reader.stopSpeak()
    expect(tts.stop).toHaveBeenCalled()
  })
})
