import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import {
  structureText,
  buildStructuredBook,
  normalizeChapters,
  deriveChaptersFromParagraphs,
  splitOversizedParagraph,
  normalizeBookForReader,
  READER_MAX_PARAGRAPH_CHARS,
} from '../book-structure'
import { extractHtmlBlocks, parseBookFile, parseEpub } from '../book-import'
import {
  saveBookStructure,
  getBookStructure,
  removeBookContent,
  BOOK_STRUCTURE_PREFIX,
} from '../book-content'
import { storage } from '../../../engine/storage'

async function makeEpub(): Promise<File> {
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip')
  zip.file('META-INF/container.xml', `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`)
  zip.file('OEBPS/content.opf', `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>结构测试书</dc:title><dc:creator>测试作者</dc:creator>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="c1" href="text/chap1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="text/chap2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`)
  zip.file('OEBPS/nav.xhtml', `<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<body><nav epub:type="toc"><ol>
  <li><a href="text/chap1.xhtml">第一章 起</a></li>
  <li><a href="text/chap2.xhtml">第二章 承</a></li>
</ol></nav></body></html>`)
  zip.file('OEBPS/text/chap1.xhtml', `<html><head><title>c1</title></head><body>
    <h1>第一章 起</h1><p>正文一</p><p>正文二</p>
  </body></html>`)
  zip.file('OEBPS/text/chap2.xhtml', `<html><body>
    <h2>第二章 承</h2><p>正文三</p>
  </body></html>`)
  const blob = await zip.generateAsync({ type: 'blob' })
  return new File([blob], '结构测试书.epub', { type: 'application/epub+zip' })
}

describe('书籍结构层', () => {
  it('TXT 章节标题 → 真实目录（startParagraph 与正文段落对齐）', () => {
    const built = structureText('第一章 起点\n段落一\n第二章 转折\n段落二')
    expect(built.paragraphs).toHaveLength(4)
    expect(built.chapters.map(c => c.title)).toEqual(['第一章 起点', '第二章 转折'])
    expect(built.chapters.map(c => c.startParagraph)).toEqual([0, 2])
  })

  it('Markdown 标题按级别生成目录', () => {
    const built = structureText('# 卷一\n正文甲\n## 第一节\n正文乙')
    expect(built.chapters.map(c => c.title)).toEqual(['卷一', '第一节'])
    expect(built.chapters.map(c => c.level)).toEqual([0, 1])
    expect(built.chapters.map(c => c.startParagraph)).toEqual([0, 2])
  })

  it('无标题正文给一章兜底；前置内容补「卷首」', () => {
    const plain = deriveChaptersFromParagraphs(['一段', '二段'], '我的书')
    expect(plain).toHaveLength(1)
    expect(plain[0]).toMatchObject({ title: '我的书', startParagraph: 0 })

    const withFront = normalizeChapters([{ id: 'c', title: '第一章', level: 0, startParagraph: 3 }], 6)
    expect(withFront.map(c => c.title)).toEqual(['卷首', '第一章'])
    expect(withFront.map(c => c.startParagraph)).toEqual([0, 3])
  })

  it('extractHtmlBlocks 保留标题级别并剥离 script/style/块标签', () => {
    const blocks = extractHtmlBlocks(`<html><head><style>p{}</style></head><body>
      <h2>小标题</h2><p>第一段 <b>加粗</b></p><script>alert(1)</script><div>第二段</div>
    </body></html>`)
    expect(blocks).toEqual([
      { text: '小标题', headingLevel: 2 },
      { text: '第一段 加粗' },
      { text: '第二段' },
    ])
  })

  it('buildStructuredBook 用显式章种子映射块下标', () => {
    const built = buildStructuredBook(
      [{ text: '楔子' }, { text: '第一章' }, { text: '正文' }],
      { chapters: [{ title: '开篇', blockIndex: 0 }, { title: '正文', blockIndex: 1 }] },
    )
    expect(built.text.split(/\n+/)).toEqual(['楔子', '第一章', '正文'])
    expect(built.chapters.map(c => c.startParagraph)).toEqual([0, 1])
  })

  it('PDF 抽取文本：按点线目录页还原章节与小节，内联标题不破坏段落下标', () => {
    const pdfLike = [
      '封面书名',
      'iii 目录 第一章 起点 ................ 1 第二章 转折 ................ 3 2.1 小节 ................ 4',
      '1 第一章 起点 正文从这里开始',
      '2 第一章 起点 页眉重复不另起一章',
      '第二章 转折 2.1 小节 正文紧随标题',
      '2.1 小节 续文仍属小节',
    ].join('\n')
    const built = structureText(pdfLike)
    expect(built.paragraphs).toHaveLength(6)
    expect(built.chapters.map(c => c.title)).toEqual(['卷首', '第一章 起点', '第二章 转折', '2.1 小节'])
    expect(built.chapters.map(c => c.startParagraph)).toEqual([0, 2, 4, 4])
    expect(built.chapters.map(c => c.level)).toEqual([0, 0, 0, 1])
    // 目录页「第一章」不能抢正文第一次出现的段落下标
    expect(built.paragraphs[2]).toContain('第一章 起点')
  })
})

describe('超长无换行段落规范化（WPS 大 TXT 防 OOM）', () => {
  it('splitOversizedParagraph 按句末切块，每块不超过上限且内容不丢', () => {
    const sentence = '这是一句用于测试切分的中文句子。'
    const raw = sentence.repeat(60) // 900 字
    const parts = splitOversizedParagraph(raw, 100)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every(p => p.length <= 100)).toBe(true)
    expect(parts.join('')).toBe(raw)
    expect(parts[0].endsWith('。')).toBe(true)
  })

  it('normalizeBookForReader 切分超长段并把后续章节 startParagraph 重映射到新下标', () => {
    const huge = '长'.repeat(READER_MAX_PARAGRAPH_CHARS * 2 + 30)
    const raw = ['第一章 开始', huge, '第二章 结束'].join('\n\n')
    const norm = normalizeBookForReader(raw, [
      { id: 'a', title: '第一章 开始', level: 0, startParagraph: 0 },
      { id: 'b', title: '第二章 结束', level: 0, startParagraph: 2 },
    ])
    expect(norm.changed).toBe(true)
    expect(norm.text).toContain('\n')
    const paras = norm.text.split(/\n+/)
    expect(paras.length).toBe(norm.paragraphCount)
    expect(paras.every(p => p.length <= READER_MAX_PARAGRAPH_CHARS)).toBe(true)
    expect(paras[0]).toBe('第一章 开始')
    expect(paras[norm.paragraphCount - 1]).toBe('第二章 结束')
    expect(norm.chapters.map(c => c.title)).toEqual(['第一章 开始', '第二章 结束'])
    expect(norm.chapters[1].startParagraph).toBe(norm.paragraphCount - 1)
  })

  it('普通书无改动时原样返回（不重排原文、不改目录）', () => {
    const raw = '第一章 起点\n段落一\n第二章 转折\n段落二'
    const chapters = structureText(raw).chapters
    const norm = normalizeBookForReader(raw, chapters)
    expect(norm.changed).toBe(false)
    expect(norm.text).toBe(raw)
    expect(norm.chapters).toEqual(chapters)
  })
})

describe('EPUB 原生目录解析', () => {
  it('优先读 nav.xhtml：不把导航页当正文，目录映射到章节段落下标', async () => {
    const parsed = await parseEpub(await makeEpub())
    expect(parsed.title).toBe('结构测试书')
    expect(parsed.author).toBe('测试作者')
    const paras = parsed.text.split(/\n+/)
    expect(paras).toEqual(['第一章 起', '正文一', '正文二', '第二章 承', '正文三'])
    expect(parsed.chapters?.map(c => c.title)).toEqual(['第一章 起', '第二章 承'])
    expect(parsed.chapters?.map(c => c.startParagraph)).toEqual([0, 3])
    expect(parsed.text).not.toContain('nav')
  })

  it('解析 TXT 文件产出章节（parseBookFile 统一入口）', async () => {
    const file = new File(['第一章 起点\n段落一\n第二章 转折\n段落二'], '小说.txt', { type: 'text/plain' })
    const parsed = await parseBookFile(file)
    expect(parsed.text).toContain('第一章 起点')
    expect(parsed.chapters?.map(c => c.title)).toEqual(['第一章 起点', '第二章 转折'])
    expect(parsed.chapters?.map(c => c.startParagraph)).toEqual([0, 2])
  })
})

describe('目录持久化（按书存储）', () => {
  it('保存/读取目录；旧书没有目录时返回 null；remove 一并清理', () => {
    const id = 'structure-test-book'
    expect(getBookStructure(id)).toBeNull()
    saveBookStructure(id, [{ id: 'ch-0', title: '第一章', level: 0, startParagraph: 0 }])
    expect(storage.getKV(`${BOOK_STRUCTURE_PREFIX}${id}`, '')).toContain('第一章')
    expect(getBookStructure(id)).toEqual([{ id: 'ch-0', title: '第一章', level: 0, startParagraph: 0 }])
    removeBookContent(id)
    expect(getBookStructure(id)).toBeNull()
  })

  it('坏 JSON / 非数组静默降级为 null', () => {
    storage.setKV(`${BOOK_STRUCTURE_PREFIX}bad`, '{broken')
    expect(getBookStructure('bad')).toBeNull()
    storage.setKV(`${BOOK_STRUCTURE_PREFIX}notarr`, '{"a":1}')
    expect(getBookStructure('notarr')).toBeNull()
  })
})