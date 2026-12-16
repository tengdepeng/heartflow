// ============================================================
// 全局 UI · 字体库（INCR-501）测试
// 覆盖：默认字族 / 正文·标题独立选择与持久化 / 未知 id 兜底 /
//       重置默认 / CSS 变量映射 / 写入 <html> 生效
// 键 hf:font_library，本地私有、不触云。
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  useFontLibrary,
  reloadFontLibrary,
  fontPreset,
  fontCssVars,
  applyFonts,
  clampFontScale,
  getFontScale,
  setFontScale,
  FONT_PRESETS,
  DEFAULT_FONT_LIBRARY,
  DEFAULT_FONT_SCALE,
  FONT_SCALE_MIN,
  FONT_SCALE_MAX,
  FONT_SCALE_STEP,
  FONT_SCALE_STORAGE_KEY,
  FONT_SCALE_CSS_VAR,
} from '../font-library'
import { storage } from '../../../engine/storage'

const KEY = 'hf:font_library'

describe('font-library · 字体库', () => {
  beforeEach(() => {
    storage.setKV(KEY, '')
    storage.setKV(FONT_SCALE_STORAGE_KEY, null)
    reloadFontLibrary()
  })

  it('默认正文黑体 / 标题宋体，共 7 款预设', () => {
    const { bodyId, headingId } = useFontLibrary()
    expect(bodyId.value).toBe('sans')
    expect(headingId.value).toBe('serif')
    expect(FONT_PRESETS).toHaveLength(7)
    expect(DEFAULT_FONT_LIBRARY).toEqual({ bodyId: 'sans', headingId: 'serif' })
  })

  it('setBody / setHeading 独立落盘，重载仍生效', () => {
    const { setBody, setHeading, body, heading } = useFontLibrary()
    expect(setBody('kai')).toBe('kai')
    expect(setHeading('mono')).toBe('mono')
    expect(body.value.label).toBe('楷体')
    expect(heading.value.label).toBe('等宽')
    expect(storage.getKV(KEY, null)).toEqual({ bodyId: 'kai', headingId: 'mono' })

    reloadFontLibrary()
    const g = useFontLibrary()
    expect(g.bodyId.value).toBe('kai')
    expect(g.headingId.value).toBe('mono')
  })

  it('未知 id 回落首个预设', () => {
    const { setBody } = useFontLibrary()
    expect(setBody('not-a-font')).toBe(FONT_PRESETS[0].id)
    expect(fontPreset('not-a-font').id).toBe(FONT_PRESETS[0].id)
  })

  it('存储脏数据按角色各自兜底', () => {
    storage.setKV(KEY, { bodyId: 'ghost', headingId: 'kai' })
    reloadFontLibrary()
    const g = useFontLibrary()
    expect(g.bodyId.value).toBe('sans')
    expect(g.headingId.value).toBe('kai')
  })

  it('reset 恢复默认字族', () => {
    const { setBody, setHeading, reset, bodyId, headingId } = useFontLibrary()
    setBody('rounded')
    setHeading('mono')
    reset()
    expect(bodyId.value).toBe('sans')
    expect(headingId.value).toBe('serif')
  })

  it('fontCssVars 映射 4 个字体变量', () => {
    const vars = fontCssVars({ bodyId: 'sans', headingId: 'serif' })
    expect(Object.keys(vars).sort()).toEqual(
      ['--font-body-en', '--font-body-zh', '--font-heading-en', '--font-heading-zh'].sort(),
    )
    expect(vars['--font-body-zh']).toContain('Noto Sans SC')
    expect(vars['--font-heading-zh']).toContain('Noto Serif SC')
  })

  it('applyFonts 将字族写入 <html> 内联样式', () => {
    applyFonts({ bodyId: 'mono', headingId: 'kai' })
    const root = document.documentElement
    expect(root.style.getPropertyValue('--font-body-zh')).toContain('monospace')
    expect(root.style.getPropertyValue('--font-heading-zh')).toContain('Kaiti')
  })
})

describe('font-library · 字号缩放 ui:font-scale', () => {
  it('默认倍率 1.0，CSS 变量为无单位 1（零行为变化）', () => {
    expect(DEFAULT_FONT_SCALE).toBe(1)
    expect(getFontScale()).toBe(1)
    expect(useFontLibrary().fontScale.value).toBe(1)
    const written = document.documentElement.style.getPropertyValue(FONT_SCALE_CSS_VAR)
    expect(written).toBe('1')
    expect(written).not.toContain('px')
  })

  it('setFontScale 写入独立 KV，reload 后仍生效且不污染字族 KV', () => {
    useFontLibrary().setBody('kai')
    expect(setFontScale(1.25)).toBe(1.25)
    expect(getFontScale()).toBe(1.25)
    expect(storage.getKV(FONT_SCALE_STORAGE_KEY, null)).toBe(1.25)
    expect(storage.getKV(KEY, null)).toEqual({ bodyId: 'kai', headingId: 'serif' })

    reloadFontLibrary()
    expect(getFontScale()).toBe(1.25)
    expect(useFontLibrary().bodyId.value).toBe('kai')
  })

  it('composable 暴露响应式倍率与百分比，并即时写 CSS 变量', () => {
    const lib = useFontLibrary()
    lib.setFontScale(1.4)
    expect(lib.fontScale.value).toBe(1.4)
    expect(lib.scalePercent.value).toBe(140)
    expect(document.documentElement.style.getPropertyValue(FONT_SCALE_CSS_VAR)).toBe('1.4')
  })

  it('越界钳制到 0.9–1.5，按 0.05 步长吸附，脏值回落 1', () => {
    expect([FONT_SCALE_MIN, FONT_SCALE_MAX, FONT_SCALE_STEP]).toEqual([0.9, 1.5, 0.05])
    expect(clampFontScale(0.5)).toBe(0.9)
    expect(clampFontScale(2)).toBe(1.5)
    expect(clampFontScale(1.23)).toBe(1.25)
    expect(clampFontScale(null)).toBe(1)
    expect(clampFontScale('not-a-number')).toBe(1)

    expect(setFontScale(9)).toBe(1.5)
    expect(document.documentElement.style.getPropertyValue(FONT_SCALE_CSS_VAR)).toBe('1.5')
  })

  it('reset 同时恢复字族与字号倍率', () => {
    const lib = useFontLibrary()
    lib.setBody('kai')
    lib.setFontScale(1.3)
    lib.reset()
    expect(lib.bodyId.value).toBe('sans')
    expect(lib.fontScale.value).toBe(1)
    expect(document.documentElement.style.getPropertyValue(FONT_SCALE_CSS_VAR)).toBe('1')
  })

  it('字号阶梯全部为 calc(Npx * var(--hf-font-scale, 1))，默认 1 时计算值等于原字面量', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/assets/design-tokens.css'), 'utf8')
    expect(css).toContain('syntax: \'<number>\';')
    const ladder: Array<[string, number]> = [
      ['micro', 11], ['xs', 12], ['sm', 13], ['base', 14], ['md', 16], ['lg', 18],
      ['xl', 20], ['2xl', 24], ['3xl', 28], ['4xl', 32], ['5xl', 36], ['6xl', 40], ['7xl', 48],
    ]
    for (const [name, px] of ladder) {
      expect(css).toContain(`--hf-f-${name}: calc(${px}px * var(--hf-font-scale, 1));`)
    }
    expect(css).toContain('--hf-font-scale: 1;')
  })
})
