// ============================================================
// crystalMotifs 的 SVG 输出安全
//
// motifSvg / pixelSvg 的返回值直接经 `v-html` 注入 <svg>（CrystalDetail 等），
// 而颜色参数可能来自导入的水晶数据 → 必须在拼进 `fill="..."` 前做白名单。
// ============================================================
import { describe, it, expect } from 'vitest'
import { motifSvg, pixelSvg } from '../crystalMotifs'

/** 解析成 DOM，判断 SVG 内是否存在可注入的事件属性 */
function hasInjection(svgInner: string): boolean {
  const host = document.createElement('div')
  host.innerHTML = `<svg>${svgInner}</svg>`
  for (const el of Array.from(host.querySelectorAll('*'))) {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) return true
      if (attr.value.toLowerCase().includes('javascript:')) return true
    }
  }
  return false
}

describe('crystalMotifs 颜色白名单', () => {
  it('合法 hex 颜色正常注入到 fill 上', () => {
    expect(motifSvg('sprout', '#ff8800', true)).toContain('#ff8800')
  })

  it('恶意颜色不能闭合属性注入事件处理器', () => {
    const malicious = '#fff" onload="alert(1)'
    expect(hasInjection(motifSvg('sprout', malicious, true))).toBe(false)
    expect(hasInjection(pixelSvg('sprout', malicious, true))).toBe(false)
  })

  it('非颜色串回退为默认色（不原样输出）', () => {
    const out = motifSvg('sprout', 'url(javascript:alert(1))', true)
    expect(out).not.toContain('javascript:')
    expect(out).toContain('#aab4ff')
  })

  it('空颜色回退为默认色', () => {
    expect(motifSvg('sprout', '', true)).toContain('#aab4ff')
  })

  it('三位简写与八位带 alpha 的 hex 均放行', () => {
    expect(motifSvg('sprout', '#f80', true)).toContain('#f80')
    expect(motifSvg('sprout', '#ff8800cc', true)).toContain('#ff8800cc')
  })

  it('像素角色在恶意颜色下同样安全', () => {
    expect(hasInjection(pixelSvg('sprout', '" onload="alert(1)" x="', true))).toBe(false)
  })
})
