// ============================================================
// PDF 批注 · 渲染层（pdfjs-dist v4）
//
// 复用 book-import.ts 的 worker 注入方式：
//   - 动态 import('pdfjs-dist')
//   - worker 经 Vite `?url` 注入 GlobalWorkerOptions.workerSrc
// 全程本地解析，零网络端点（宪法第 1 条·本地私有）。
// ============================================================

// 最小接口，避免硬依赖 pdfjs 完整类型链导致类型闸门返错。
export interface PdfViewport {
  width: number
  height: number
}
export interface PdfPage {
  getViewport(opts: { scale: number }): PdfViewport
  render(opts: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }): { promise: Promise<void> }
}
export interface PdfDocument {
  numPages: number
  getPage(n: number): Promise<PdfPage>
  destroy(): Promise<void>
}

let pdfjsLib: any = null
let workerReady = false

async function ensurePdfjs(): Promise<any> {
  if (pdfjsLib && workerReady) return pdfjsLib
  pdfjsLib = await import('pdfjs-dist')
  const workerMod: any = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default
  workerReady = true
  return pdfjsLib
}

/**
 * 载入 PDF。注意 getDocument 会接管（transfer）传入的 buffer，
 * 因此这里复制一份，原 bytes 仍用于落盘存储。
 */
export async function loadPdf(bytes: ArrayBuffer): Promise<PdfDocument> {
  const lib = await ensurePdfjs()
  const copy = bytes.slice(0)
  const doc = await lib.getDocument({ data: new Uint8Array(copy) }).promise
  return doc as PdfDocument
}

/** 渲染指定页到 canvas，返回该页在给定缩放下的像素尺寸。 */
export async function renderPage(
  doc: PdfDocument,
  canvas: HTMLCanvasElement,
  pageNum: number,
  scale: number,
): Promise<PdfViewport> {
  const page = await doc.getPage(pageNum)
  const viewport = page.getViewport({ scale })
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法获取 canvas 上下文')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return { width: viewport.width, height: viewport.height }
}

/** 取文档全部页面的原生尺寸（用于坐标归一化还原）。 */
export async function readPageDims(doc: PdfDocument): Promise<Array<{ w: number; h: number }>> {
  const dims: Array<{ w: number; h: number }> = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const vp = page.getViewport({ scale: 1 })
    dims.push({ w: vp.width, h: vp.height })
  }
  return dims
}
