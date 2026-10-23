// ============================================================
// 逐日心锚 · 照片日记 · 导出（zip + 打印 PDF）测试
// ------------------------------------------------------------
// 重点（§0.2 / §8.4）：happy-dom 无网络（setup.ts:164 已 stub fetch 拒绝），
// 本测试只断言纯计算结果 + zip 内文件名清单 + 打印 HTML 含全部图。
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import {
  dataUrlToBytes,
  buildAlbumManifest,
  buildAlbumZip,
  buildPrintHtml,
  openPrintWindow,
  type IExportEntry,
} from '../photo-diary-export'

// 真机下是 JPEG；这里用可解码的 PNG base64（1x1 红点）做往返验证
const RED_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhADEAAAAUz/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAn//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AX//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AX//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/An//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IX//2gAMAwEAAgADAAAAEAf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EH//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/EH//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EH//2Q=='

const entries: IExportEntry[] = [
  {
    date: '2026-08-20',
    images: [RED_PNG, JPEG],
    captions: ['天空', ''],
    tags: [['蓝', '云'], []],
    edits: [{ rotateTurns: 1, flipped: false, filter: 'none' }, null],
    favorites: [true, false],
    caption: '今天的天空很美',
  },
  {
    date: '2026-08-19',
    images: [RED_PNG],
    captions: ['晨光'],
    tags: [['晨']],
    edits: [null],
    favorites: [false],
    caption: '',
  },
]

describe('photo-diary-export 导出', () => {
  it('dataUrlToBytes 往返', () => {
    const bytes = dataUrlToBytes(RED_PNG)
    expect(bytes).not.toBeNull()
    expect(bytes!.length).toBeGreaterThan(0)
    // 解码出的首字节应为 PNG 签名 0x89 0x50
    expect(bytes![0]).toBe(0x89)
    expect(bytes![1]).toBe(0x50)
  })

  it('dataUrlToBytes 非法输入 → null', () => {
    expect(dataUrlToBytes('')).toBeNull()
    expect(dataUrlToBytes('not-a-data-url')).toBeNull()
    expect(dataUrlToBytes('data:image/png,no-comma')).toBeNull()
    // 非 base64 编码段（缺 ;base64）
    expect(dataUrlToBytes('data:image/png,AAAA')).toBeNull()
  })

  it('buildAlbumManifest 字段完整', () => {
    const m = buildAlbumManifest(entries)
    expect(m.version).toBe(1)
    expect(m.photoCount).toBe(3)
    expect(m.photos.length).toBe(3)
    const first = m.photos[0]
    expect(first.date).toBe('2026-08-20')
    expect(first.caption).toBe('天空')
    expect(first.entryCaption).toBe('今天的天空很美')
    expect(first.tags).toEqual(['蓝', '云'])
    expect(first.favorite).toBe(true)
    // A1 按图收藏：同日第二张未被收藏 ⇒ 导出 manifest 逐张记录
    expect(m.photos[1].favorite).toBe(false)
    expect(m.photos[2].favorite).toBe(false)
    expect(first.edit).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
    expect(first.file).toBe('photos/2026-08-20_01.jpg')
    // 第二张（同日第二张）序号递增
    expect(m.photos[1].file).toBe('photos/2026-08-20_02.jpg')
    // 第二日从新序号开始
    expect(m.photos[2].file).toBe('photos/2026-08-19_03.jpg')
  })

  it('buildAlbumZip 产物含 README.txt / metadata.json / N 张 jpg，文件名 ASCII', async () => {
    const blob = await buildAlbumZip(entries)
    expect(blob).toBeInstanceOf(Blob)
    const buf = new Uint8Array(await blob.arrayBuffer())
    const mod: any = await import('jszip')
    const JSZip = mod.default ?? mod
    const z = await JSZip.loadAsync(buf)
    const names = Object.keys(z.files).sort()
    expect(names).toContain('README.txt')
    expect(names).toContain('metadata.json')
    const jpgs = names.filter(n => n.endsWith('.jpg'))
    expect(jpgs.length).toBe(3)
    // 全部 ASCII（无中文/空格/斜杠）
    for (const n of names) {
      expect(n).toMatch(/^[\x20-\x7e]+$/)
    }
    // metadata.json 可被解析且 photoCount 对齐
    const meta = JSON.parse(await z.file('metadata.json')!.async('string'))
    expect(meta.photoCount).toBe(3)
  })

  it('buildPrintHtml 含全部 dataURL 与日期·说明', () => {
    const html = buildPrintHtml(entries)
    expect(html).toContain('<!DOCTYPE html>')
    // 三张图全部出现
    expect(html).toContain(RED_PNG)
    expect(html).toContain(JPEG)
    // 日期与说明出现
    expect(html).toContain('2026-08-20')
    expect(html).toContain('今天的天空很美')
    expect(html).toContain('晨光')
    // 标签出现
    expect(html).toContain('#蓝')
    // 每页一图：出现 3 个 .page（每图一节）
    expect((html.match(/class="page"/g) || []).length).toBe(3)
  })

  it('openPrintWindow 被拦截（window.open 返回 null）→ false', () => {
    const orig = (window as any).open
    ;(window as any).open = vi.fn(() => null)
    expect(openPrintWindow('<html></html>')).toBe(false)
    ;(window as any).open = orig
  })

  it('openPrintWindow 成功打开 → true（写入 HTML）', () => {
    const orig = (window as any).open
    const fakeDoc = {
      open: vi.fn(),
      write: vi.fn(),
      close: vi.fn(),
    }
    const fakeWin: any = {
      document: fakeDoc,
      focus: vi.fn(),
      print: vi.fn(),
    }
    ;(window as any).open = vi.fn(() => fakeWin)
    const html = '<!DOCTYPE html><html><body>hi</body></html>'
    expect(openPrintWindow(html)).toBe(true)
    expect(fakeDoc.write).toHaveBeenCalledWith(html)
    ;(window as any).open = orig
  })
})
