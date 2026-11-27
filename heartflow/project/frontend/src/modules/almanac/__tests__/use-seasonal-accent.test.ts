// 岁时阁强调色轴单测（超级自定义 · 单一真源）
//
// 覆盖：默认态（零行为变化）· 可关（不注入变量 ⇒ 回落紫）· 持久化 ·
//       即时生效 · fail-soft · 深浅底文字通道均达标（D7）。
import { describe, it, expect, beforeEach, vi } from 'vitest'

async function loadAccent() {
  vi.resetModules()
  return await import('../use-seasonal-accent')
}

const SEASON_HEXES = ['#6e9c8e', '#c9563c', '#b07a3c', '#5c84a0']

describe('岁时阁强调色轴（use-seasonal-accent）', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('默认开启 + 默认跟随大主题：房间色不注入，交给全局风格包', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    expect(a.tradOn.value).toBe(true)
    expect(a.palette.value).toBe('theme')
    expect(a.accentHex.value).toBe('var(--accent)')
    expect(a.accentRgb.value).toBe('var(--accent-rgb)')
    expect(a.paletteLabel.value).toBe('跟随大主题')
    // 不注入任何中式色变量 ⇒ CSS 回落到全局 --accent（风格包切换实时联动）
    expect(a.accentVars.value).toEqual({})
  })

  it('零强制：关闭中式氛围 → 不注入任何变量，CSS 回落全局紫', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    a.setTraditional(false)
    expect(a.accentVars.value).toEqual({})
  })

  it('D7 分离：深底边框用原色、文字通道提亮；浅底两者压深', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    a.setPalette('vermilion')
    const v = a.accentVars.value
    expect(v['--sr-accent-deep']).toBe('#c5402e') // 边框/底纹：原色
    expect(v['--sr-accent-text-deep']).toBe('#ce5f4f') // 文字：提亮到达标
    expect(v['--sr-accent-light']).toBe('#c5402e') // 浅底：压深（朱砂原色已达标）
    expect(v['--sr-accent-rgb-deep']).toBe('197, 64, 46')
  })

  it('注入的是数据属性而非最终变量（内联不得压过 [data-bg=light]）', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    a.setPalette('vermilion')
    const v = a.accentVars.value
    const keys = Object.keys(v)
    // 只注 --sr-accent-* 派生数据属性，绝不出现 --sr-accent / --sr-accent-text 本体
    expect(keys.some((k) => k === '--sr-accent')).toBe(false)
    expect(keys.some((k) => k === '--sr-accent-text')).toBe(false)
    // 数据属性命名约束：全部以 -deep / -light / -light-card 收尾
    // （-light-card 是「对真实卡片底色达标」的浅底文字通道，仍由 CSS [data-bg=light] 块取值，非最终变量）
    expect(keys.every((k) => k.endsWith('-deep') || k.endsWith('-light') || k.endsWith('-light-card'))).toBe(true)
  })

  it('WCAG：四个包在深浅底的文字通道均 ≥4.6', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    for (const p of ['vermilion', 'jade', 'gold', 'moon'] as const) {
      a.setPalette(p)
      expect(a.contrast.value.pass).toBe(true)
      expect(a.contrast.value.deep).toBeGreaterThanOrEqual(4.6)
      expect(a.contrast.value.light).toBeGreaterThanOrEqual(4.6)
    }
  })

  it('随节气：主色取自真实节气定季（四季色之一）', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    a.setPalette('season')
    expect(SEASON_HEXES).toContain(a.accentHex.value)
    expect(a.contrast.value.pass).toBe(true)
  })

  it('持久化：调色板写入既有 KV 键，不新增第二事实源', async () => {
    const m = await loadAccent()
    m.useSeasonalAccent().setPalette('jade')
    const kv = await import('../../../engine/storage/kv')
    expect(kv.getKV<string>(m.SEASONAL_PALETTE_KEY, 'theme')).toBe('jade')
    expect(m.SEASONAL_PALETTE_KEY).toBe('hf:almanac:trad-palette')
    expect(m.SEASONAL_TRAD_ON_KEY).toBe('hf:almanac:trad-on')
  })

  it('重载后从 KV 恢复：刷新仍保持所选包与关闭态', async () => {
    const kv = await import('../../../engine/storage/kv')
    const core = await import('../../../engine/storage/core')
    kv.setKV('hf:almanac:trad-palette', 'moon')
    kv.setKV('hf:almanac:trad-on', false)
    // saveSchema 走防抖落盘；vi.resetModules() 会重建 core 并清空 _schemaCache，
    // 若不先强制 flush，重载后只能从 localStorage 读到旧值（默认值）。
    await core.flushStorage()
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    expect(a.palette.value).toBe('moon')
    expect(a.tradOn.value).toBe(false)
    expect(a.accentVars.value).toEqual({})
  })

  it('单一真源：多个消费者共享同一 ref，改一处全局生效', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    const b = m.useSeasonalAccent()
    expect(a.palette).toBe(b.palette)
    a.setPalette('gold')
    expect(b.palette.value).toBe('gold')
    expect(b.accentHex.value).toBe('#b07a3c')
  })

  it('选包即视为启用中式氛围（与既有交互一致）', async () => {
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    a.setTraditional(false)
    a.setPalette('moon')
    expect(a.tradOn.value).toBe(true)
  })

  it('fail-soft：存储值被写脏时回退默认，不抛错', async () => {
    const kv = await import('../../../engine/storage/kv')
    kv.setKV('hf:almanac:trad-palette', 'not-a-palette')
    kv.setKV('hf:almanac:trad-on', 'not-a-boolean')
    const m = await loadAccent()
    const a = m.useSeasonalAccent()
    expect(a.palette.value).toBe('theme')
    expect(a.tradOn.value).toBe(true)
  })
})
