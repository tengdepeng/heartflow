import { describe, it, expect } from 'vitest'
import {
  PAPER_TEMPLATES,
  normalizePaperTemplate,
  paperBackgroundImage,
  paperBackgroundSize,
  paperTemplateLabel,
} from '../paper-template'

describe('K30 笔记纸张模板', () => {
  it('内置 4 种纸张且默认空白', () => {
    expect(PAPER_TEMPLATES.map(t => t.id)).toEqual(['blank', 'lined', 'grid', 'dotted'])
    expect(paperTemplateLabel('blank')).toBe('空白')
  })

  it('非法持久化值回退 blank', () => {
    expect(normalizePaperTemplate(undefined)).toBe('blank')
    expect(normalizePaperTemplate('')).toBe('blank')
    expect(normalizePaperTemplate('ruled')).toBe('blank')
    expect(normalizePaperTemplate({ id: 'grid' })).toBe('blank')
    expect(normalizePaperTemplate('dotted')).toBe('dotted')
  })

  it('空白无背景图，其余三种各生成纯 CSS 渐变', () => {
    expect(paperBackgroundImage('blank')).toBe('none')
    expect(paperBackgroundImage('lined')).toContain('repeating-linear-gradient')
    expect(paperBackgroundImage('grid')).toContain('repeating-linear-gradient')
    expect(paperBackgroundImage('dotted')).toContain('radial-gradient')
    expect(paperBackgroundImage('lined')).not.toContain('url(')
    expect(paperBackgroundImage('grid')).not.toContain('url(')
    expect(paperBackgroundImage('dotted')).not.toContain('url(')
  })

  it('点阵纸显式 20px 瓦片尺寸', () => {
    expect(paperBackgroundSize('dotted')).toBe('20px 20px')
    expect(paperBackgroundSize('blank')).toBe('auto')
  })
})
