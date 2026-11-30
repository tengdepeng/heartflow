import { describe, it, expect, vi, afterEach } from 'vitest'
import type { Router } from 'vue-router'
import { useSettingsNavigation } from '../use-settings-navigation'

const ITEMS = [
  { key: 'bg', label: '背景介质' },
  { key: 'roombg', label: '房间背景' },
  { key: 'taxonomy', label: '侧栏分类' },
] as const

function makeRouter() {
  return { push: vi.fn() } as unknown as Router
}

afterEach(() => vi.restoreAllMocks())

describe('useSettingsNavigation · 折叠与搜索', () => {
  it('透传 navItems，默认仅首项展开', () => {
    const u = useSettingsNavigation(ITEMS, makeRouter())
    expect(u.navItems).toBe(ITEMS)
    expect(u.openSections.bg).toBe(true)
    expect(u.openSections.roombg).toBe(false)
    expect(u.sectionClass('bg')).toEqual({ 'is-collapsed': false, 'is-hidden': false })
    expect(u.sectionClass('roombg')).toEqual({ 'is-collapsed': true, 'is-hidden': false })
  })

  it('toggleSection 翻转展开态', () => {
    const u = useSettingsNavigation(ITEMS, makeRouter())
    u.toggleSection('roombg')
    expect(u.openSections.roombg).toBe(true)
    u.toggleSection('roombg')
    expect(u.openSections.roombg).toBe(false)
  })

  it('搜索命中项自动展开、非命中隐藏并展开', () => {
    const u = useSettingsNavigation(ITEMS, makeRouter())
    u.sectionFilter.value = '房间'
    expect(u.filterActive.value).toBe(true)
    expect(u.sectionClass('roombg')).toEqual({ 'is-collapsed': false, 'is-hidden': false })
    expect(u.sectionClass('bg')).toEqual({ 'is-collapsed': true, 'is-hidden': true })
    expect(u.sectionClass('nonexistent')).toEqual({ 'is-collapsed': true, 'is-hidden': true })
  })

  it('清空搜索恢复折叠态', () => {
    const u = useSettingsNavigation(ITEMS, makeRouter())
    u.sectionFilter.value = '房间'
    u.sectionFilter.value = ''
    expect(u.filterActive.value).toBe(false)
    expect(u.sectionClass('roombg')).toEqual({ 'is-collapsed': true, 'is-hidden': false })
  })
})

describe('useSettingsNavigation · 导航点击与小组件入口', () => {
  it('onNavClick 展开+设 activeKey+平滑滚动（元素存在时）', () => {
    const u = useSettingsNavigation(ITEMS, makeRouter())
    const el = { scrollIntoView: vi.fn() }
    const query = vi.spyOn(document, 'querySelector').mockReturnValue(el as unknown as Element)
    u.onNavClick('taxonomy')
    expect(u.openSections.taxonomy).toBe(true)
    expect(u.activeKey.value).toBe('taxonomy')
    expect(query).toHaveBeenCalledWith('[data-section="taxonomy"]')
    expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('onNavClick 元素不存在时不报错', () => {
    const u = useSettingsNavigation(ITEMS, makeRouter())
    vi.spyOn(document, 'querySelector').mockReturnValue(null)
    expect(() => u.onNavClick('bg')).not.toThrow()
    expect(u.activeKey.value).toBe('bg')
  })

  it('goWidgets 跳转 /widgets', () => {
    const router = makeRouter()
    const u = useSettingsNavigation(ITEMS, router)
    u.goWidgets()
    expect(router.push).toHaveBeenCalledWith('/widgets')
  })
})
