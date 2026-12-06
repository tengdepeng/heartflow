// F4 · 本地分享卡：纯布局、白名单与折行（零 DOM）
import { describe, expect, it } from 'vitest'
import {
  SHARE_CARD_FOOTER,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  computeShareCardLayout,
  isShareCardImage,
  wrapCaption,
} from '../photo-share-card'

const PNG = 'data:image/png;base64,AAAA'

describe('photo-share-card · F4', () => {
  it('只接受本地图片 dataURL，拒绝外链与非图片', () => {
    expect(isShareCardImage(PNG)).toBe(true)
    expect(isShareCardImage('https://evil.example/x.png')).toBe(false)
    expect(isShareCardImage('data:text/html;base64,AAAA')).toBe(false)
    expect(computeShareCardLayout({ image: 'javascript:alert(1)', date: '2026-12-06' })).toBeNull()
  })

  it('布局尺寸固定、图片区与文案区不重叠、页脚声明本地生成', () => {
    const layout = computeShareCardLayout({ image: PNG, date: '2026-12-06', caption: '晨光' })!
    expect(layout.width).toBe(SHARE_CARD_WIDTH)
    expect(layout.height).toBe(SHARE_CARD_HEIGHT)
    expect(layout.imageBox.height).toBe(900)
    expect(layout.textBox.y).toBeGreaterThan(layout.imageBox.height)
    expect(layout.textBox.y + layout.textBox.height).toBeLessThan(layout.height)
    expect(layout.dateText).toBe('2026-12-06')
    expect(layout.captionLines).toEqual(['晨光'])
    expect(layout.footerText).toBe(SHARE_CARD_FOOTER)
  })

  it('脏日期回落空串但不影响卡片生成；超长说明折行并明确截断', () => {
    const layout = computeShareCardLayout({ image: PNG, date: 'not-a-date', caption: 'x'.repeat(200) })!
    expect(layout.dateText).toBe('')
    expect(layout.captionLines.length).toBeLessThanOrEqual(3)
    expect(layout.captionLines.join('')).toContain('…')
    expect(wrapCaption('  ')).toEqual([])
  })
})
