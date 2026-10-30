// ============================================================
// PDF 批注 · 类型定义
//
// 坐标系统：所有批注坐标以「页面原生尺寸」归一化到 [0,1] 存储
// （x/width、y/height），与渲染缩放解耦——缩放/翻页后按当前
// viewport 还原，不会错位。
// ============================================================

/** 批注种类：矩形高亮 / 便签 */
export type PdfAnnotationKind = 'rect' | 'note'

export interface BaseAnnotation {
  id: string
  kind: PdfAnnotationKind
  page: number // 1-based
  /** 归一化坐标（0..1，相对页面原生宽高） */
  x: number
  y: number
  color: string
  createdAt: number
}

/** 矩形高亮批注 */
export interface RectAnnotation extends BaseAnnotation {
  kind: 'rect'
  /** 归一化宽高（0..1） */
  w: number
  h: number
}

/** 便签批注 */
export interface NoteAnnotation extends BaseAnnotation {
  kind: 'note'
  text: string
}

export type PdfAnnotation = RectAnnotation | NoteAnnotation

/** 单个 PDF 文档的元信息（不含字节，字节存 IndexedDB） */
export interface PdfDocMeta {
  id: string
  name: string
  createdAt: number
  sizeBytes: number
  numPages: number
  /** 各页原生尺寸，用于归一化坐标还原：[page-1] = {w,h} */
  pageDims: Array<{ w: number; h: number }>
}

/** 文档清单条目（文档列表用，信息更少） */
export interface PdfDocSummary {
  id: string
  name: string
  createdAt: number
  sizeBytes: number
  numPages: number
}
