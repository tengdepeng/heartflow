// PDF 批注 · 纯视图常量与样式 helper（从 PdfAnnotatePanel.vue 抽出）
import type { PdfAnnotation } from './index'

export type Tool = 'select' | 'rect' | 'note'

export const COLORS = ['#ffd54f', '#ff8a80', '#80d8ff', '#a7ffeb', '#b388ff', '#ffffff']

/** 批注在 overlay 内的绝对定位（百分比，随缩放自适应） */
export function annoStyle(a: PdfAnnotation): Record<string, string> {
  if (a.kind === 'rect') {
    return {
      left: a.x * 100 + '%',
      top: a.y * 100 + '%',
      width: a.w * 100 + '%',
      height: a.h * 100 + '%',
      color: a.color,
    }
  }
  return { left: a.x * 100 + '%', top: a.y * 100 + '%', color: a.color }
}

export interface DraftRect { x: number; y: number; w: number; h: number }

export function draftStyleOf(draft: DraftRect | null, color: string): Record<string, string> {
  if (!draft) return {}
  return {
    left: draft.x * 100 + '%',
    top: draft.y * 100 + '%',
    width: draft.w * 100 + '%',
    height: draft.h * 100 + '%',
    color,
  }
}

/** 指针事件坐标 → overlay 归一化坐标 [0,1] */
export function norm(e: PointerEvent, overlayEl: HTMLDivElement | null): { x: number; y: number } {
  const o = overlayEl!
  const r = o.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width
  const y = (e.clientY - r.top) / r.height
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }
}
