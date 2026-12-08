// 桌面立绘 src 接线单测：自定义载体图覆盖、缺省回落、官方几何不误覆盖、自定义回落地址。
import { describe, expect, it } from 'vitest'
import { useDesktopCarrierSrc, DEFAULT_COMPANION_SRC } from '../use-desktop-carrier-src'
import type { AdvisorProfile } from '../../../types/advisor'

function profile(carrier?: AdvisorProfile['carrier']): AdvisorProfile {
  return {
    id: 'preset-jingwo',
    name: '镜我',
    carrier,
  } as unknown as AdvisorProfile
}

describe('useDesktopCarrierSrc', () => {
  it('用户导入图片载体 → 用自定义图作桌面立绘', () => {
    const imageData = 'data:image/png;base64,AAAA'
    const src = useDesktopCarrierSrc({
      advisors: () => [profile({ kind: 'user-image', imageData })],
    })
    expect(src.value).toBe(imageData)
  })

  it('无载体 / 官方几何 → 回落默认林晓满立绘（零行为回归）', () => {
    expect(useDesktopCarrierSrc({ advisors: () => [profile()] }).value).toBe(DEFAULT_COMPANION_SRC)
    expect(useDesktopCarrierSrc({
      advisors: () => [profile({ kind: 'official-geometry', geometry: 'orb' })],
    }).value).toBe(DEFAULT_COMPANION_SRC)
  })

  it('没有 preset-jingwo 幕僚 → 回落默认立绘，不崩', () => {
    expect(useDesktopCarrierSrc({ advisors: () => [] }).value).toBe(DEFAULT_COMPANION_SRC)
  })

  it('支持自定义回落地址', () => {
    expect(useDesktopCarrierSrc({
      advisors: () => [],
      fallbackSrc: '/companion/custom.png',
    }).value).toBe('/companion/custom.png')
  })
})
