import { describe, expect, it } from 'vitest'
import {
  alchemize,
  extractCards,
  extractEntities,
  extractOutline,
  extractRelations,
  markdownToPlainText,
  normalizeDoc,
  splitParagraphs,
  stableId,
} from '../extract'
import type { SourceDoc } from '../types'

function doc(markdown: string, kind: SourceDoc['kind'] = 'text'): SourceDoc {
  return normalizeDoc({ kind, title: '', markdown, origin: 'test' })
}

const SAMPLE = `# 心流工坊设计原则

## 本地私有
数据是用户的，必须**本地私有**。**隐私底线**不可动摇。因为云端会泄露隐私，所以全部落在本地。

## 超级自定义
用户可以自定义一切。不同于其他产品，这里默认关闭强制项。

- 主题可换
- 开关可关

## 减负策略
瓦片内存导致卡顿。因此引入减负策略，减负策略降低渲染开销。`

describe('alchemy/extract 基础工具', () => {
  it('markdownToPlainText 去记号但留文字', () => {
    const out = markdownToPlainText('## 标题\n**重点**与[链接](http://x) ![图](a.png)')
    expect(out).toContain('标题')
    expect(out).toContain('重点')
    expect(out).toContain('链接')
    expect(out).not.toContain('**')
    expect(out).not.toContain('http://x')
  })

  it('stableId 同输入同结果，不同输入不同', () => {
    expect(stableId('abc')).toBe(stableId('abc'))
    expect(stableId('abc')).not.toBe(stableId('abd'))
  })

  it('normalizeDoc 补 id/title/text，OCR 默认关', () => {
    const d = doc('# 标题\n正文')
    expect(d.title).toBe('标题')
    expect(d.text).toContain('正文')
    expect(d.ocrApplied).toBe(false)
    expect(d.id).toMatch(/^al_/)
  })

  it('splitParagraphs 兼容 CRLF 与多空行', () => {
    expect(splitParagraphs('a\r\n\r\nb\n\n\nc')).toEqual(['a', 'b', 'c'])
  })
})

describe('alchemy/extract 大纲', () => {
  it('Markdown 标题层级映射 level，列表项挂到最近标题下一级', () => {
    const items = extractOutline(doc(SAMPLE))
    expect(items[0]).toEqual({ level: 0, text: '心流工坊设计原则' })
    expect(items.some((i) => i.text === '本地私有' && i.level === 1)).toBe(true)
    expect(items.some((i) => i.text === '主题可换' && i.level === 2)).toBe(true)
  })

  it('跳过代码块内的 #', () => {
    const items = extractOutline(doc('# 真标题\n```\n# 假标题\n```\n## 次标题'))
    expect(items.map((i) => i.text)).not.toContain('假标题')
  })

  it('无标题时降级成段落首句，不抛错', () => {
    const items = extractOutline(doc('这是一段没有标题的正文内容，足够长以通过过滤。\n\n第二段正文内容，也有足够长度。'))
    expect(items.length).toBeGreaterThan(1)
    expect(items[0].level).toBe(0)
  })
})

describe('alchemy/extract 实体', () => {
  it('标题/加粗/中文高频词都能召回', () => {
    const entities = extractEntities(doc(SAMPLE))
    const names = entities.map((e) => e.name)
    expect(names).toContain('本地私有')
    expect(names).toContain('超级自定义')
    expect(entities.some((e) => e.source === 'bold')).toBe(true)
  })

  it('停用词与纯数字不入实体', () => {
    const entities = extractEntities(doc('# 我们\n我们我们我们 12345'))
    expect(entities.map((e) => e.name)).not.toContain('我们')
    expect(entities.map((e) => e.name)).not.toContain('12345')
  })

  it('maxEntities 限制生效', () => {
    const md = Array.from({ length: 40 }, (_, i) => `## 主题${i}\n内容${i}`).join('\n')
    expect(extractEntities(doc(md), { maxEntities: 5 }).length).toBeLessThanOrEqual(5)
  })
})

describe('alchemy/extract 关系', () => {
  it('标题层级产出 belongs', () => {
    const d = doc(SAMPLE)
    const relations = extractRelations(d, extractEntities(d))
    expect(relations.some((r) => r.type === 'belongs')).toBe(true)
  })

  it('因果信号词产出 causal 且带证据', () => {
    const d = doc('# 因果测试\n\n因为瓦片内存超限，所以页面卡顿。瓦片内存超限导致页面卡顿。')
    const relations = extractRelations(d, extractEntities(d))
    const causal = relations.filter((r) => r.type === 'causal')
    expect(causal.length).toBeGreaterThan(0)
    expect(causal[0].evidence).toContain('因为')
  })

  it('共现达到阈值产出 related', () => {
    const d = doc('# 共现\n\n甲方案和乙方案一起出现。甲方案和乙方案再次出现。')
    const entities = extractEntities(d)
    const relations = extractRelations(d, entities)
    expect(relations.some((r) => r.type === 'related')).toBe(true)
  })
})

describe('alchemy/extract 知识卡', () => {
  it('长段落成卡，标题取实体，带标签', () => {
    const d = doc('# 知识卡测试\n\n本地私有是核心原则。数据是用户的，必须全部落在本地，不能上传到任何云端服务器，这是底线。')
    const cards = extractCards(d, extractEntities(d))
    expect(cards.length).toBeGreaterThan(0)
    expect(cards[0].body.length).toBeGreaterThan(20)
    expect(cards[0].tags.some((t) => t.includes('本地'))).toBe(true)
  })

  it('短段落不成卡', () => {
    const d = doc('# 短\n\n太短。')
    expect(extractCards(d, extractEntities(d))).toEqual([])
  })
})

describe('alchemy/extract 一键提取', () => {
  it('完整 Sample 四产物齐全且 stats 一致', () => {
    const result = alchemize(doc(SAMPLE))
    expect(result.outline.length).toBeGreaterThan(3)
    expect(result.entities.length).toBeGreaterThan(3)
    expect(result.cards.length).toBeGreaterThan(0)
    expect(result.stats.entityCount).toBe(result.entities.length)
    expect(result.stats.relationCount).toBe(result.relations.length)
    expect(result.stats.cardCount).toBe(result.cards.length)
    expect(result.stats.degraded).toBe(false)
  })

  it('空文档不抛错，标记 degraded', () => {
    const result = alchemize(doc(''))
    expect(result.entities).toEqual([])
    expect(result.relations).toEqual([])
    expect(result.stats.degraded).toBe(true)
  })
})
