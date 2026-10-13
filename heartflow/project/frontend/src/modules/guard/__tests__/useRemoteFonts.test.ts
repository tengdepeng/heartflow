// ============================================================
// 远程 webfont 宪法门控 测试（宪法第1条 本地私有 · fail-closed）
// 范式对齐 external-gate.test.ts：走 loadSchema/saveSchema 真实运行时路径
// ============================================================
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { loadSchema, saveSchema } from '../../../engine/storage/core'
import {
  isRemoteFontConsented,
  syncRemoteFonts,
  removeRemoteFonts,
  useRemoteFontConsent,
} from '../useRemoteFonts'

/** 通过存储切换「允许远程字体」授权状态，贴近真实运行时路径 */
function setConsent(value: boolean): void {
  const schema = loadSchema()
  schema.config.complianceOverride.allowRemoteFonts = value
  saveSchema(schema)
}

function fontLinks(): HTMLLinkElement[] {
  return Array.from(document.querySelectorAll('link[data-hf-remote-fonts]'))
}

beforeEach(() => {
  setConsent(false)
  removeRemoteFonts()
})
afterEach(() => {
  setConsent(false)
  removeRemoteFonts()
})

describe('远程字体门控 · 授权判定（fail-closed）', () => {
  it('默认关闭：未授权时为 false', () => {
    expect(isRemoteFontConsented()).toBe(false)
  })

  it('显式授权后为 true', () => {
    setConsent(true)
    expect(isRemoteFontConsented()).toBe(true)
  })
})

describe('远程字体门控 · 注入行为', () => {
  it('默认关闭：零外链注入（开箱不出网）', () => {
    expect(syncRemoteFonts()).toBe(false)
    expect(fontLinks().length).toBe(0)
  })

  it('授权开启：注入 Google Fonts 链接', () => {
    setConsent(true)
    expect(syncRemoteFonts()).toBe(true)
    const links = fontLinks()
    expect(links.length).toBe(4)
    expect(links.some((l) => l.href.includes('fonts.googleapis.com/css2'))).toBe(true)
    expect(
      links.some((l) => l.rel === 'preconnect' && l.href.includes('fonts.gstatic.com')),
    ).toBe(true)
  })

  it('幂等：重复 sync 不产生重复 <link>', () => {
    setConsent(true)
    syncRemoteFonts()
    syncRemoteFonts()
    syncRemoteFonts()
    expect(fontLinks().length).toBe(4)
  })

  it('授权由真变假：sync 收回外链（回落系统字体栈）', () => {
    setConsent(true)
    syncRemoteFonts()
    expect(fontLinks().length).toBe(4)

    setConsent(false)
    expect(syncRemoteFonts()).toBe(false)
    expect(fontLinks().length).toBe(0)
  })

  it('removeRemoteFonts 清空全部注入', () => {
    setConsent(true)
    syncRemoteFonts()
    expect(fontLinks().length).toBe(4)
    removeRemoteFonts()
    expect(fontLinks().length).toBe(0)
  })

  it('判别力：显式传参覆盖读盘（UI 切换路径 · store 只改内存不落盘）', () => {
    // 磁盘为 false（未落盘），但调用方持有内存真值 true → 必须注入
    setConsent(false)
    expect(syncRemoteFonts(true)).toBe(true)
    expect(fontLinks().length).toBe(4)

    // 内存真值为 false → 收回，即使磁盘仍是 true
    setConsent(true)
    expect(syncRemoteFonts(false)).toBe(false)
    expect(fontLinks().length).toBe(0)
  })
})

describe('远程字体门控 · 响应式授权（依赖边写在 getter 内）', () => {
  it('存储变更后 computed 重算，不被永久缓存', () => {
    const consent = useRemoteFontConsent()
    expect(consent.value).toBe(false)
    setConsent(true)
    // 不 await nextTick 也会同步重算：依赖边 storageVersion 在 getter 内建立
    expect(consent.value).toBe(true)
    setConsent(false)
    expect(consent.value).toBe(false)
  })
})