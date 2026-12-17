import { describe, expect, it } from 'vitest'
import {
  isSupportedFontFile,
  fontFamilyFromFileName,
  makeCustomFontId,
  customFontSelectId,
  parseCustomFontSelectId,
  customFontPreset,
  isValidCustomFontEntry,
  type CustomFontEntry,
} from '../custom-fonts'

const entry: CustomFontEntry = {
  id: 'cf_123_abc',
  family: 'MyFont',
  fileName: 'MyFont.ttf',
  ref: 'idb:m_123',
}

describe('custom-fonts 用户导入字体纯逻辑', () => {
  it('扩展名白名单', () => {
    expect(isSupportedFontFile('方正.ttf')).toBe(true)
    expect(isSupportedFontFile('a.OTF')).toBe(true)
    expect(isSupportedFontFile('x.woff2')).toBe(true)
    expect(isSupportedFontFile('x.woff')).toBe(true)
    expect(isSupportedFontFile('evil.exe')).toBe(false)
    expect(isSupportedFontFile('book.txt')).toBe(false)
  })

  it('文件名 → family 名清洗', () => {
    expect(fontFamilyFromFileName('方正清刻本悦宋.ttf')).toBe('方正清刻本悦宋')
    expect(fontFamilyFromFileName('My Font-2.woff2')).toBe('My_Font_2')
    expect(fontFamilyFromFileName('.ttf')).toBe('CustomFont')
    expect(fontFamilyFromFileName('!!!.otf')).toBe('CustomFont')
  })

  it('family 名限长 40', () => {
    const long = 'a'.repeat(100) + '.ttf'
    expect(fontFamilyFromFileName(long).length).toBe(40)
  })

  it('id 生成 / 选择 id 往返', () => {
    expect(makeCustomFontId(123, 'xyz')).toBe('cf_123_xyz')
    const sid = customFontSelectId(entry)
    expect(sid).toBe('custom:cf_123_abc')
    expect(parseCustomFontSelectId(sid)).toBe('cf_123_abc')
    expect(parseCustomFontSelectId('sans')).toBeNull()
  })

  it('preset 构造：family 带引号，标签标本地', () => {
    const p = customFontPreset(entry)
    expect(p.id).toBe('custom:cf_123_abc')
    expect(p.stackZh).toContain('"MyFont"')
    expect(p.tags).toContain('自定义')
    expect(p.desc).toBe('MyFont.ttf')
  })

  it('元数据校验：结构完整才通过', () => {
    expect(isValidCustomFontEntry(entry)).toBe(true)
    expect(isValidCustomFontEntry({ ...entry, ref: 'http://x' })).toBe(false)
    expect(isValidCustomFontEntry({ ...entry, id: '' })).toBe(false)
    expect(isValidCustomFontEntry(null)).toBe(false)
    expect(isValidCustomFontEntry({ family: 'x' })).toBe(false)
  })
})
