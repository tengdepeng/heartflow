// 护眼增强 · 纯函数测试（默认关 / 零行为变化 / 温和提醒）
import { describe, expect, it } from 'vitest'
import {
  clampBlueLight, normalizeRulerStyle, normalizeEyeRest,
  blueLightOverlay, rulerMask, eyeRestCopy, shouldRemindEyeRest, paperTurnStyle,
} from '../reader-eye-care'

describe('蓝光过滤', () => {
  it('强度限幅 0~95，非法值落 0', () => {
    expect(clampBlueLight(40)).toBe(40)
    expect(clampBlueLight(200)).toBe(95)
    expect(clampBlueLight(-5)).toBe(0)
    expect(clampBlueLight(Number.NaN)).toBe(0)
  })

  it('关闭时不下发遮罩，开启时给暖色与透明度', () => {
    expect(blueLightOverlay(0)).toBeNull()
    const on = blueLightOverlay(95)
    expect(on).not.toBeNull()
    expect(on!.opacity).toBeGreaterThan(0)
    expect(on!.background).toContain('#')
  })
})

describe('阅读尺', () => {
  it('仅接受 0~6，非法值回落关', () => {
    expect(normalizeRulerStyle(3)).toBe(3)
    expect(normalizeRulerStyle(99)).toBe(0)
    expect(normalizeRulerStyle('2')).toBe(0)
  })

  it('关闭不渲染，开启给上中下三段遮罩且中央透明', () => {
    expect(rulerMask(0)).toBeNull()
    for (const s of [1, 2, 3, 4, 5, 6] as const) {
      const mask = rulerMask(s)!
      expect(mask.background).toContain('linear-gradient')
      expect(mask.background).toContain('rgba(0,0,0,0)')
    }
  })
})

describe('视力保护提醒', () => {
  it('间隔选项归一化，非法值回落关', () => {
    expect(normalizeEyeRest(20)).toBe(20)
    expect(normalizeEyeRest(25)).toBe(0)
  })

  it('关闭时恒不提醒（零行为变化），开启后到达间隔才提醒', () => {
    expect(shouldRemindEyeRest(999, 0)).toBe(false)
    expect(shouldRemindEyeRest(19, 20)).toBe(false)
    expect(shouldRemindEyeRest(20, 20)).toBe(true)
    expect(shouldRemindEyeRest(Number.NaN, 20)).toBe(false)
  })

  it('文案温和、不含强制或评判字眼', () => {
    const copy = eyeRestCopy()
    expect(copy.title).toContain('抬眼')
    expect(copy.title).not.toMatch(/必须|禁止|失败|惩罚|警告/)
  })
})

describe('纸张翻页仿真', () => {
  it('开关两态，关闭返回 null', () => {
    expect(paperTurnStyle(false)).toBeNull()
    expect(paperTurnStyle(true)!.transformOrigin).toContain('left')
  })
})
