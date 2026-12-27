// PDF 导出引擎单测：纯字节组装 + 报告行（不依赖 DOM）
import { describe, it, expect } from 'vitest'
import { buildPdfBytes, buildReportLines, A4, type PdfPage } from '../pdf-export'
import type { DataPortPayload } from '../data-port-types'

// 一个最小合法 JPEG 字节序列（仅用于验证容器组装，不做图像解码）
const fakeJpeg = new Uint8Array([
  0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xFF, 0xD9,
])

function bytesToAscii(bytes: Uint8Array, len = 200): string {
  let s = ''
  for (let i = 0; i < Math.min(len, bytes.length); i++) s += String.fromCharCode(bytes[i])
  return s
}

describe('PDF 字节组装（零依赖最小 PDF 1.4）', () => {
  it('单页：头部/trailer/xref/EOF 语法完整', () => {
    const page: PdfPage = { jpeg: fakeJpeg, width: 1240, height: 1754 }
    const pdf = buildPdfBytes([page])
    const head = bytesToAscii(pdf, 40)
    const tail = bytesToAscii(pdf.slice(pdf.length - 120))
    expect(head.startsWith('%PDF-1.4')).toBe(true)
    expect(tail).toContain('trailer')
    expect(tail).toContain('/Root 1 0 R')
    expect(tail).toContain('startxref')
    expect(tail.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(pdf.length).toBeGreaterThan(fakeJpeg.length)
  })

  it('多页：页数与对象数正确，每页一个 Image XObject', () => {
    const pages: PdfPage[] = [
      { jpeg: fakeJpeg, width: 1240, height: 1754 },
      { jpeg: fakeJpeg, width: 1240, height: 1754 },
      { jpeg: fakeJpeg, width: 1240, height: 1754 },
    ]
    const pdf = buildPdfBytes(pages)
    const all = bytesToAscii(pdf, pdf.length)
    expect(all).toContain('/Count 3')
    expect(all).toContain('/Kids [3 0 R 4 0 R 5 0 R]')
    // N=3 ⇒ Size=3+3*3=12
    expect(all).toContain('xref\n0 12\n')
    expect((all.match(/\/Subtype \/Image/g) || []).length).toBe(3)
    expect((all.match(/\/Filter \/DCTDecode/g) || []).length).toBe(3)
  })

  it('MediaBox 用 A4', () => {
    const pdf = buildPdfBytes([{ jpeg: fakeJpeg, width: 10, height: 10 }])
    const all = bytesToAscii(pdf, pdf.length)
    expect(all).toContain(`/MediaBox [0 0 ${A4.width.toFixed(2)} ${A4.height.toFixed(2)}]`)
  })

  it('xref 每条严格 20 字节（自描述一致性）', () => {
    const pdf = buildPdfBytes([{ jpeg: fakeJpeg, width: 10, height: 10 }])
    const all = bytesToAscii(pdf, pdf.length)
    const xrefStart = all.indexOf('xref\n')
    const trailerStart = all.indexOf('trailer\n')
    const xrefBlock = all.slice(xrefStart, trailerStart)
    // 去掉 "xref\n" 与 "0 6\n" 头，剩余应是 6 条 × 20 字节
    const body = xrefBlock.slice('xref\n'.length).replace(/^0 6\n/, '')
    expect(body.length % 20).toBe(0)
  })
})

describe('报告行生成', () => {
  const payload: DataPortPayload = {
    exportedAt: '2026-01-01T00:00:00.000Z', version: 2,
    sessions: [{ id: 's1', elapsed: 3600000 } as never],
    crystals: [{ id: 'c1' } as never],
    notes: [{ id: 'n1', title: '', content: '今天读了书', updatedAt: '2026-12-12T00:00:00.000Z' } as never],
    emotions: [], anchors: [], goals: [], relations: [], ledger: [], carriers: [],
    constitution: {} as never, motivationGraph: {} as never,
  }

  it('含时间之书标题、专注时长换算、笔记摘录', () => {
    const lines = buildReportLines(payload, 30)
    expect(lines[0]).toBe('心流工坊 · 时间之书')
    expect(lines).toContain('专注次数：1 次')
    expect(lines).toContain('专注时长：60 分钟')
    expect(lines.join('\n')).toContain('今天读了书')
  })
})
