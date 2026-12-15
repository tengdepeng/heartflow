import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import {
  decodeBookBytes, parseBookFile, parseEpub, stripHtmlToText,
  parseHtml, parseDocx, parseFb2, parseZipBooks,
  SUPPORTED_BOOK_EXTENSIONS, BOOK_ACCEPT,
} from '../book-import'

// 把 Buffer 转 ArrayBuffer（Node 测试环境）
function ab(bytes: number[] | Buffer | Uint8Array): ArrayBuffer {
  const b = Buffer.from(bytes as Buffer)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

describe('decodeBookBytes（多编码识别，借鉴静读天下 P0-①）', () => {
  it('UTF-8 无 BOM 正文', () => {
    expect(decodeBookBytes(ab(Buffer.from('第一章 中文正文', 'utf8')))).toBe('第一章 中文正文')
  })
  it('UTF-8 BOM 去掉标记后解码', () => {
    const bytes = [0xef, 0xbb, 0xbf, ...Buffer.from('带BOM', 'utf8')]
    expect(decodeBookBytes(ab(bytes))).toBe('带BOM')
  })
  it('GBK 字节回退解码（模拟老中文 txt）', () => {
    // “中文”二字的 GBK 编码 = D6 D0 CE C4，非合法 UTF-8，应回退 gb18030
    expect(decodeBookBytes(ab([0xd6, 0xd0, 0xce, 0xc4]))).toBe('中文')
  })
  it('UTF-16LE BOM 解码', () => {
    const body = Buffer.from('十六LE', 'utf16le')
    expect(decodeBookBytes(ab([0xff, 0xfe, ...body]))).toBe('十六LE')
  })
  it('UTF-16BE BOM 解码', () => {
    // 'BE文' 的 UTF-16BE 码元 = 0042 0045 6587（大端：高位在前）
    expect(decodeBookBytes(ab([0xfe, 0xff, 0x00, 0x42, 0x00, 0x45, 0x65, 0x87]))).toBe('BE文')
  })
  it('空文件不报错', () => {
    expect(decodeBookBytes(ab([]))).toBe('')
  })
})

// 纯函数：HTML → 文本，不依赖 DOM
describe('stripHtmlToText', () => {
  it('去除标签并保留文字', () => {
    expect(stripHtmlToText('<p>Hello <b>World</b></p>')).toBe('Hello World')
  })
  it('压缩多余空行', () => {
    expect(stripHtmlToText('<p>a</p>\n\n\n<p>b</p>')).toBe('a\n\nb')
  })
  it('解码常见实体', () => {
    expect(stripHtmlToText('&amp; &lt; &gt; &quot; &apos;')).toBe('& < > " \'')
  })
  it('剥离 script/style 内容', () => {
    expect(stripHtmlToText('<style>x</style><p>可见</p><script>隐藏</script>')).toBe('可见')
  })
})

// EPUB：用 jszip 现场构造最小合法包，走完整 container→OPF→spine→正文 链路
async function buildMinimalEpub(): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip')
  zip.folder('META-INF')!.file(
    'container.xml',
    `<?xml version="1.0"?>
     <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
       <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
     </container>`,
  )
  zip.folder('OEBPS')!.file(
    'content.opf',
    `<?xml version="1.0"?>
     <package xmlns="http://www.idpf.org/2007/opf" version="3.0"
       xmlns:dc="http://purl.org/dc/elements/1.1/">
       <metadata><dc:title>测试书</dc:title></metadata>
       <manifest><item id="c1" href="chap1.xhtml" media-type="application/xhtml+xml"/></manifest>
       <spine><itemref idref="c1"/></spine>
     </package>`,
  )
  zip.folder('OEBPS')!.file(
    'chap1.xhtml',
    '<html><head><title>x</title></head><body><p>第一</p><p>第二</p></body></html>',
  )
  return zip.generateAsync({ type: 'uint8array' })
}

describe('parseEpub（乙-2 本地解析）', () => {
  it('从 OPF 取书名、按 spine 顺序拼出正文', async () => {
    const bytes = await buildMinimalEpub()
    const result = await parseEpub(bytes as unknown as File)
    expect(result.title).toBe('测试书')
    expect(result.text).toContain('第一')
    expect(result.text).toContain('第二')
  })
})

// .txt 分发：标题留空（由调用方按正文首行推导）
describe('parseBookFile 分发', () => {
  it('.txt 走纯文本读取且标题为空', async () => {
    const file = new File(['第一章\n这是正文'], 'notes.txt', { type: 'text/plain' })
    const r = await parseBookFile(file)
    expect(r.title).toBe('')
    expect(r.text).toContain('这是正文')
  })

  it('.md / .markdown 走纯文本且保留标记（标记本身是结构语义）', async () => {
    const r = await parseBookFile(new File(['# 标题\n\n正文 **加粗**'], 'a.md'))
    expect(r.title).toBe('')
    expect(r.text).toContain('# 标题')
    expect(r.text).toContain('**加粗**')
  })
})

describe('parseHtml / MHT', () => {
  it('从 <title> 取名、去标签取正文', async () => {
    const html = '<html><head><title>网页书</title></head><body><p>甲</p><p>乙</p></body></html>'
    const r = await parseHtml(new File([html], 'page.html'))
    expect(r.title).toBe('网页书')
    expect(r.text).toContain('甲')
    expect(r.text).toContain('乙')
    expect(r.text).not.toContain('<p>')
  })

  it('MHT 的 quoted-printable 软换行与 =3D 先解码', async () => {
    const mht = 'MIME-Version: 1.0\r\nContent-Type: text/html\r\n\r\n<html><body>中文=3D测试软=\r\n换行</body></html>'
    const r = await parseHtml(new File([mht], 'saved.mht'))
    expect(r.text).toContain('中文=测试软换行')
  })
})

describe('parseDocx（jszip）', () => {
  it('按 <w:p> 段取文字并解码实体', async () => {
    const zip = new JSZip()
    zip.file(
      'word/document.xml',
      '<w:document><w:body><w:p><w:r><w:t>第一段</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t>第二段 &amp; 尾</w:t></w:r></w:p></w:body></w:document>',
    )
    const bytes = await zip.generateAsync({ type: 'uint8array' })
    const r = await parseDocx(new File([ab(bytes)], '合同.docx'))
    expect(r.title).toBe('合同')
    expect(r.text).toContain('第一段')
    expect(r.text).toContain('第二段 & 尾')
  })

  it('缺 word/document.xml 时明确报错而非静默空书', async () => {
    const zip = new JSZip()
    zip.file('hello.txt', 'x')
    const bytes = await zip.generateAsync({ type: 'uint8array' })
    await expect(parseDocx(new File([ab(bytes)], 'bad.docx'))).rejects.toThrow('document.xml')
  })
})

describe('parseFb2', () => {
  it('取 book-title 并压平每段 <p>', async () => {
    const xml = '<?xml version="1.0"?><FictionBook><description><book-title>俄书</book-title></description>' +
      '<body><p>一</p><p>二</p></body></FictionBook>'
    const r = await parseFb2(new File([xml], 'book.fb2'))
    expect(r.title).toBe('俄书')
    expect(r.text).toContain('一')
    expect(r.text).toContain('二')
  })
})

describe('parseZipBooks（包内直读，不递归 zip 套 zip）', () => {
  it('合并包内 txt/html 两本书，忽略图片与嵌套 zip', async () => {
    const zip = new JSZip()
    zip.file('01.txt', 'Txt正文')
    zip.file('02.html', '<html><body>Html正文</body></html>')
    zip.file('cover.jpg', 'fake-image-bytes')
    zip.file('nested.zip', 'fake-zip')
    const bytes = await zip.generateAsync({ type: 'uint8array' })
    const r = await parseZipBooks(new File([ab(bytes)], '合集.zip'))
    expect(r.title).toBe('合集')
    expect(r.text).toContain('Txt正文')
    expect(r.text).toContain('Html正文')
    expect(r.text).not.toContain('fake-image-bytes')
  })
})

describe('SUPPORTED_BOOK_EXTENSIONS / BOOK_ACCEPT', () => {
  it('清单与 accept 字符串一致，覆盖静态林', () => {
    expect(SUPPORTED_BOOK_EXTENSIONS).toContain('pdf')
    expect(SUPPORTED_BOOK_EXTENSIONS).toContain('docx')
    expect(SUPPORTED_BOOK_EXTENSIONS).toContain('fb2')
    expect(BOOK_ACCEPT).toBe(SUPPORTED_BOOK_EXTENSIONS.map(e => `.${e}`).join(','))
    expect(BOOK_ACCEPT).toContain('.mht')
  })
})
