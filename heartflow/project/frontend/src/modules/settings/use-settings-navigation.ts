// ============================================================
// 设置页 · 分组折叠 + 搜索过滤 + 导航（从 Settings.vue 抽出的内聚逻辑）
// 左侧 TOC 点击展开并平滑定位；搜索时只显示命中分组且自动展开。
// navItems + router 注入，逐字迁移零行为变化。
// ============================================================

import { computed, reactive, ref } from 'vue'
import type { Router } from 'vue-router'

export interface ISettingsNavItem {
  readonly key: string
  readonly label: string
}

export function useSettingsNavigation<T extends readonly ISettingsNavItem[]>(
  items: T,
  router: Router,
) {
  // 默认仅展开首个分组：原默认展开 7 个分区，功能增多后初始即超长单页、需大量滚屏。
  // 改为「一眼扫到全部分组标题 → 按需展开」，其余分组由左栏 TOC 点击（onNavClick）展开并平滑定位。
  const openSections = reactive<Record<string, boolean>>({
    bg: true,
    roombg: false,
    aura: false,
    font: false,
    operation: false,
    gesture: false,
    anim: false,
    visual: false,
    tile: false,
    chrome: false,
    sidebar: false,
    edgebar: false,
    astrolabe: false,
    taxonomy: false,
    rooms: false,
    appicon: false,
    widget: false,
    cfgbackup: false,
    feedback: false,
    onboarding: false,
  })
  function toggleSection(key: string) {
    openSections[key] = !openSections[key]
  }

  const navItems = items

  const sectionFilter = ref('')
  const filterActive = computed(() => sectionFilter.value.trim().length > 0)
  function matchSection(key: string): boolean {
    const kw = sectionFilter.value.trim()
    if (!kw) return true
    const item = navItems.find((n) => n.key === key)
    return item ? item.label.includes(kw) : false
  }
  // 折叠态 + 搜索过滤态合并：搜索时只显示匹配分组且自动展开，非匹配隐藏
  function sectionClass(key: string) {
    const hidden = filterActive.value && !matchSection(key)
    const collapsed = filterActive.value ? hidden : !openSections[key]
    return { 'is-collapsed': collapsed, 'is-hidden': hidden }
  }

  const activeKey = ref<string>('bg')
  function onNavClick(key: string) {
    openSections[key] = true
    activeKey.value = key
    const el = document.querySelector(`[data-section="${key}"]`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // 桌面小组件管理页入口（组件已从首页移出，仅在 /widgets 编辑，常驻展示在系统桌面）
  function goWidgets() {
    void router.push('/widgets')
  }

  return {
    openSections,
    toggleSection,
    navItems,
    sectionFilter,
    filterActive,
    sectionClass,
    activeKey,
    onNavClick,
    goWidgets,
  }
}
