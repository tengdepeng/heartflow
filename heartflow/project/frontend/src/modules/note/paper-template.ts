// 思绪书房 · 笔记纸张模板（纯函数，零网络、零外部图片）
// 借鉴：GoodNotes「纸张模板 —— 思绪书房「纸张模板」」
export type PaperTemplate = 'blank' | 'lined' | 'grid' | 'dotted'

export const PAPER_TEMPLATE_KEY = 'hf:note:paper_template'

export interface PaperTemplateOption {
  id: PaperTemplate
  label: string
  description: string
}

export const PAPER_TEMPLATES: PaperTemplateOption[] = [
  { id: 'blank', label: '空白', description: '保持现有排版，不叠加纸纹（默认）' },
  { id: 'lined', label: '横线', description: '28px 行距横线纸，适合长文与日记' },
  { id: 'grid', label: '方格', description: '20px 方格纸，适合列式与结构草拟' },
  { id: 'dotted', label: '点阵', description: '20px 点阵纸，适合子弹笔记与手帐感' },
]

/** 归一化外部持久化值；非法值回退 blank，不改变现有默认排版 */
export function normalizePaperTemplate(raw: unknown): PaperTemplate {
  return PAPER_TEMPLATES.some(t => t.id === raw) ? raw as PaperTemplate : 'blank'
}

/** 返回可直接绑定到 textarea 的 CSS backgroundImage（纯 CSS 渐变，无外链） */
export function paperBackgroundImage(template: PaperTemplate): string {
  switch (template) {
    case 'lined':
      return 'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(160, 146, 124, 0.28) 27px, rgba(160, 146, 124, 0.28) 28px)'
    case 'grid':
      return 'repeating-linear-gradient(to right, rgba(160, 146, 124, 0.18) 0px, rgba(160, 146, 124, 0.18) 1px, transparent 1px, transparent 20px), repeating-linear-gradient(to bottom, rgba(160, 146, 124, 0.18) 0px, rgba(160, 146, 124, 0.18) 1px, transparent 1px, transparent 20px)'
    case 'dotted':
      return 'radial-gradient(circle, rgba(160, 146, 124, 0.32) 1px, transparent 1.2px)'
    default:
      return 'none'
  }
}

/** 返回与纸张类型匹配的 backgroundSize（点阵需要显式瓦片尺寸） */
export function paperBackgroundSize(template: PaperTemplate): string {
  return template === 'dotted' ? '20px 20px' : 'auto'
}

export function paperTemplateLabel(template: PaperTemplate): string {
  return PAPER_TEMPLATES.find(t => t.id === template)?.label || '空白'
}
