import { describe, it, expect } from 'vitest'
import type { AdvisorCarrier, AdvisorProfile } from '../../../types/advisor'
import {
  FLOAT_COMPANION_ID,
  companionCarrierOf,
  companionMoodOf,
  companionSignature,
  projectCompanionForFloat,
} from '../companion'

function profileWithCarrier(carrier: AdvisorCarrier | undefined): AdvisorProfile[] {
  return [
    { id: 'preset-other', name: '其他' } as AdvisorProfile,
    { id: FLOAT_COMPANION_ID, name: '镜我', carrier } as AdvisorProfile,
  ]
}

describe('desktop-widget/companion · 桌面幕僚形象投射', () => {
  it('缺省 carrier → form=portrait（默认立绘）；显式关闭仍回 orb', () => {
    expect(projectCompanionForFloat(undefined)).toEqual({ form: 'portrait' })
    expect(projectCompanionForFloat(undefined, false)).toEqual({ form: 'orb' })
    expect(companionCarrierOf(undefined)).toBeUndefined()
  })

  it('镜我默认玉珠载体 → 安卓默认立绘；用户改配色/关开关则保留几何', () => {
    const defaultCarrier: AdvisorCarrier = { kind: 'official-geometry', geometry: 'orb', formLabel: '玉珠' }
    expect(projectCompanionForFloat(defaultCarrier)).toEqual({ form: 'portrait' })
    expect(projectCompanionForFloat(defaultCarrier, false)).toEqual({ form: 'orb' })
    expect(projectCompanionForFloat({ ...defaultCarrier, tint: '#ffffff' })).toEqual({ form: 'orb', tint: '#ffffff' })
    expect(companionSignature(defaultCarrier)).not.toBe(companionSignature(defaultCarrier, false))
  })

  it.each(['orb', 'crystal', 'flame', 'seed'] as const)('官方几何 %s 原样投射', (geometry) => {
    const carrier: AdvisorCarrier = { kind: 'official-geometry', geometry }
    expect(projectCompanionForFloat(carrier)).toEqual({ form: geometry })
  })

  it('用户导入图 → form=image 且带降采样 dataURL', () => {
    const imageData = 'data:image/png;base64,iVBORw0KGgo='
    const carrier: AdvisorCarrier = { kind: 'user-image', imageData }
    expect(projectCompanionForFloat(carrier)).toEqual({ form: 'image', imageData })
  })

  it('视觉参数 tint/glow/size/glass 一并投射（与镜我球同源）', () => {
    const carrier: AdvisorCarrier = {
      kind: 'official-geometry',
      geometry: 'crystal',
      tint: '#d4a15a',
      glow: 0.8,
      size: 1.2,
      glass: 0.9,
    }
    expect(projectCompanionForFloat(carrier)).toEqual({
      form: 'crystal',
      tint: '#d4a15a',
      glow: 0.8,
      size: 1.2,
      glass: 0.9,
    })
  })

  it('companionCarrierOf 精确取 preset-jingwo，不误取其他幕僚', () => {
    const carrier: AdvisorCarrier = { kind: 'official-geometry', geometry: 'flame' }
    expect(companionCarrierOf(profileWithCarrier(carrier))).toBe(carrier)
  })

  it('image 形态无 imageData 时回退 orb（渲染不出图，与 carrierIsImage 同口径）', () => {
    const carrier: AdvisorCarrier = { kind: 'user-image' }
    expect(projectCompanionForFloat(carrier)).toEqual({ form: 'orb' })
  })

  it('气质 mood 投射：合法六档透传，非法/缺省不带字段（原生维持 gentle）', () => {
    const carrier: AdvisorCarrier = { kind: 'official-geometry', geometry: 'orb', formLabel: '玉珠' }
    expect(projectCompanionForFloat(carrier, true, 'lively')).toEqual({ form: 'portrait', mood: 'lively' })
    expect(projectCompanionForFloat(undefined, true, 'sleepy')).toEqual({ form: 'portrait', mood: 'sleepy' })
    expect(projectCompanionForFloat(carrier, true, 'bogus' as string)).toEqual({ form: 'portrait' })
  })

  it('companionMoodOf 精确取 preset-jingwo 的 care.temperament', () => {
    const profiles = [
      { id: 'preset-other', name: '其他', care: { temperament: 'cool' } } as unknown as AdvisorProfile,
      { id: FLOAT_COMPANION_ID, name: '镜我', care: { temperament: 'snarky' } } as unknown as AdvisorProfile,
    ]
    expect(companionMoodOf(profiles)).toBe('snarky')
    expect(companionMoodOf(undefined)).toBeUndefined()
    expect(companionMoodOf([{ id: FLOAT_COMPANION_ID, name: '镜我' } as AdvisorProfile])).toBeUndefined()
  })

  it('气质变化触发签名变化（换 mood 即热更新原生动效）', () => {
    const carrier: AdvisorCarrier = { kind: 'official-geometry', geometry: 'orb' }
    expect(companionSignature(carrier, true, 'gentle')).not.toBe(companionSignature(carrier, true, 'sleepy'))
    expect(companionSignature(undefined, true, 'gentle')).not.toBe(companionSignature(undefined, true, 'cool'))
    // 缺省 mood 保持旧格式（兼容既有断言）
    expect(companionSignature(undefined)).toBe('portrait')
  })

  it('签名随形态与视觉参数变化（大字符串不全文比较）', () => {
    const base: AdvisorCarrier = { kind: 'official-geometry', geometry: 'orb', tint: '#fff' }
    const s1 = companionSignature(base)
    const s2 = companionSignature({ ...base, geometry: 'flame' })
    const s3 = companionSignature({ ...base, glow: 0.9 })
    expect(s1).not.toBe(s2)
    expect(s1).not.toBe(s3)
    expect(companionSignature(undefined)).toBe('portrait')
    expect(companionSignature(undefined, false)).toBe('orb')

    const prefix = 'data:image/png;base64,'
    const long = prefix + 'A'.repeat(5000)
    // 把 B 精确放在采样点 n>>1（前后端同算法），验证同长度换图可被捕获
    const mid = (long.length >> 1) - prefix.length
    const changed = prefix + 'A'.repeat(mid) + 'B' + 'A'.repeat(5000 - mid - 1)
    expect(long.length).toBe(changed.length)
    expect(companionSignature({ kind: 'user-image', imageData: long }))
      .not.toBe(companionSignature({ kind: 'user-image', imageData: changed }))
  })
})
