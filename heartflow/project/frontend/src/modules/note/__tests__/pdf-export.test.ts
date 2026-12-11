// PDF 导出集成：exportToPDF 必须产出真 PDF Blob（不再是伪装成 .pdf 的 HTML）
import { describe, it, expect, vi } from 'vitest'

const fakePdfBlob = new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' })
const buildPdfBlobMock = vi.fn((_markdown: string) => fakePdfBlob)
vi.mock('../pdf-writer', () => ({
  buildPdfBlob: (markdown: string) => buildPdfBlobMock(markdown),
}))

import { useMarkdownExport } from '../markdown-export'

const note = {
  id: 'note_1',
  title: '测试笔记',
  content: '# 标题\n读书不觉已春深',
  tags: ['test'],
  createdAt: '2026-01-05T10:00:00Z',
  updatedAt: '2026-01-05T10:00:00Z',
}

describe('PDF 导出集成', () => {
  it('exportToPDF 把 Markdown 交给 PDF 生成器并回传 application/pdf Blob', () => {
    const { exportToPDF } = useMarkdownExport()
    const result = exportToPDF(note)
    expect(buildPdfBlobMock).toHaveBeenCalled()
    expect(buildPdfBlobMock.mock.calls[0][0]).toContain('读书不觉已春深')
    expect(result.format).toBe('pdf')
    expect(result.filename.endsWith('.pdf')).toBe(true)
    expect(result.blob?.type).toBe('application/pdf')
    expect(result.blob).toBe(fakePdfBlob)
  })

  it('生成器不可用（无 Canvas）时回落 HTML Blob，不产出假 pdf MIME', () => {
    buildPdfBlobMock.mockReturnValueOnce(null as never)
    const { exportToPDF } = useMarkdownExport()
    const result = exportToPDF(note)
    expect(result.blob?.type).toMatch(/^text\/html/)
  })
})
