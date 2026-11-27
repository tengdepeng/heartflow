import { describe, it, expect, beforeEach, vi } from 'vitest'

const { store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  return { store }
})

vi.mock('@/engine/storage', () => ({
  storage: {
    getKV: (k: string, d: any) => (k in store ? store[k] : d),
    setKV: (k: string, v: any) => { store[k] = v },
  },
}))

describe('小组件主题包一键应用', () => {
  beforeEach(() => {
    vi.resetModules()
    Object.keys(store).forEach(k => delete store[k])
  })

  it('内置预设包存在且不可变（builtin）', async () => {
    const { BUILTIN_WIDGET_THEME_PACKS } = await import('../types')
    expect(BUILTIN_WIDGET_THEME_PACKS.length).toBeGreaterThanOrEqual(5)
    expect(BUILTIN_WIDGET_THEME_PACKS.every(p => p.builtin === true)).toBe(true)
    expect(BUILTIN_WIDGET_THEME_PACKS[0].theme).toMatchObject({ accent: '#d4a15a' })
  })

  it('一键套用主题包到全部小组件并持久化', async () => {
    const { useWidgetManager } = await import('../widget-manager')
    const m = useWidgetManager()
    m.addWidget('pomodoro')
    m.addWidget('quote')
    const n = m.applyThemePackToAll({ accent: '#5ab8a0', radius: 18, alpha: 0.9, bg: '' })
    expect(n).toBe(2)
    expect(m.widgets.value.every(w => w.theme?.accent === '#5ab8a0' && w.theme?.radius === 18)).toBe(true)
    const saved = JSON.parse(store['hf:touchpoints:widgets'])
    expect(saved.every((w: any) => w.theme.accent === '#5ab8a0')).toBe(true)
  })

  it('存为自定义包 → 删除；脏数据被 normalize 过滤', async () => {
    const { useWidgetManager } = await import('../widget-manager')
    const m = useWidgetManager()
    m.addWidget('pomodoro')
    m.setWidgetTheme(m.widgets.value[0].id, { accent: '#6b9fc4', radius: 20 })
    const pack = m.saveCurrentAsThemePack('  我的配色  ')
    expect(pack?.name).toBe('我的配色')
    expect(pack?.theme.accent).toBe('#6b9fc4')
    expect(m.customThemePacks.value.length).toBe(1)
    // 脏数据：非法颜色 / 越界数值被夹回合法区间
    store['hf:touchpoints:theme-packs'] = [
      { id: 'x', name: '脏', theme: { accent: 'url(evil)', bg: 123, radius: 999, alpha: -5 } },
    ]
    vi.resetModules()
    const m2 = (await import('../widget-manager')).useWidgetManager()
    const p = m2.customThemePacks.value[0]
    expect(p.theme.accent).toMatch(/^#/)
    expect(p.theme.radius).toBeLessThanOrEqual(40)
    expect(p.theme.alpha).toBeGreaterThanOrEqual(0.4)
    expect(p.theme.bg).toBe('')
    expect(m2.removeThemePack('x')).toBe(true)
  })

  it('空名称不建包；apply 到空列表返回 0', async () => {
    const { useWidgetManager } = await import('../widget-manager')
    const m = useWidgetManager()
    expect(m.saveCurrentAsThemePack('  ')).toBeNull()
    expect(m.applyThemePackToAll({ accent: '#fff' })).toBe(0)
  })
})
