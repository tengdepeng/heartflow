import { describe, it, expect, vi, beforeEach } from 'vitest'
import { shallowMount, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

// 设置页依赖 vue-router（仅在幕僚阁调令框等用到），单元测试中桩掉
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  // 房间合并后 Settings.vue 也会读 route.query 判断内嵌视图，缺此导出会让整组测试假失败
  useRoute: () => ({ query: {} }),
}))
// PerfDebugPanel 的 mounted 会读 IndexedDB（happy-dom 无此 API），与本组 UI 断言无关
vi.mock('../../components/PerfDebugPanel.vue', () => ({
  default: { name: 'PerfDebugPanel', template: '<div />' },
}))

import Settings, { SETTINGS_NAV_ITEMS } from '../Settings.vue'
import SyncCenterPanel from '../../components/SyncCenterPanel.vue'
import LanguageSettingsPanel from '../../components/LanguageSettingsPanel.vue'
import { setLocale } from '../../modules/i18n'

beforeEach(() => {
  setActivePinia(createPinia())
})

// 分组数与索引一律从 NAV_ITEMS 派生（写死魔数会在新增分组时静默腐烂——
// 历史上就因INCR-500 新增「字体」分组而红过一次）。
// 断言 DOM 数量 === NAV_ITEMS.length 才是真检查：若模板与常量不同步，测试会红。
const SIDEBAR_KEY = 'sidebar'
const SIDEBAR_IDX = SETTINGS_NAV_ITEMS.findIndex(n => n.key === SIDEBAR_KEY)
const GROUP_COUNT = SETTINGS_NAV_ITEMS.length

describe('Settings 两栏导航 + 搜索过滤（② 自适应）', () => {
  it(`渲染 ${SETTINGS_NAV_ITEMS.length} 个分组导航锚点`, () => {
    const wrapper = shallowMount(Settings)
    expect(wrapper.findAll('.settings-nav__item').length).toBe(GROUP_COUNT)
  })

  it(`渲染 ${SETTINGS_NAV_ITEMS.length} 个可折叠子分组`, () => {
    const wrapper = shallowMount(Settings)
    expect(wrapper.findAll('.sub-group').length).toBe(GROUP_COUNT)
  })

  it('点击导航锚点展开对应分组', async () => {
    const wrapper = shallowMount(Settings)
    const groups = wrapper.findAll('.sub-group')
    // 侧边栏默认展开，先收起再点开验证
    await wrapper.findAll('.settings-nav__item')[SIDEBAR_IDX].trigger('click')
    expect(groups[SIDEBAR_IDX].classes()).not.toContain('is-collapsed')
  })

  it('搜索「侧边栏」只留匹配分组可见，其余隐藏', async () => {
    const wrapper = shallowMount(Settings)
    await wrapper.find('.settings-filter__input').setValue('侧边栏')
    const groups = wrapper.findAll('.sub-group')
    expect(groups[SIDEBAR_IDX].classes()).not.toContain('is-hidden')
    expect(groups[0].classes()).toContain('is-hidden')
  })

  it('清空搜索恢复全部分组可见', async () => {
    const wrapper = shallowMount(Settings)
    const input = wrapper.find('.settings-filter__input')
    await input.setValue('星图')
    await input.setValue('')
    const groups = wrapper.findAll('.sub-group')
    expect(groups[0].classes()).not.toContain('is-hidden')
    expect(groups[11].classes()).not.toContain('is-hidden')
  })

  it('渲染 ABTestPanel A/B 测试面板', () => {
    const wrapper = shallowMount(Settings)
    expect(wrapper.findComponent({ name: 'ABTestPanel' }).exists()).toBe(true)
  })

  it('渲染 SyncCenterPanel 同步中心面板', () => {
    const wrapper = shallowMount(Settings)
    expect(wrapper.findComponent(SyncCenterPanel).exists()).toBe(true)
  })

  it('界面显隐提供安卓状态栏开关（默认开、可关回）', () => {
    const wrapper = shallowMount(Settings)
    expect(wrapper.text()).toContain('安卓隐藏系统状态栏')
    const toggle = wrapper.findAll('[role="switch"]').find((n) => n.text().includes('安卓隐藏系统状态栏'))
    expect(toggle).toBeTruthy()
    expect(toggle!.attributes('aria-checked')).toBe('true')
  })
})

// ============================================================
// 集成：同步中心面板 SyncCenterPanel（INCR-251 补挂载孤儿组件）
// 引擎 useSync 内 config/targets/conflicts/snapshots 为 use 调用时自 storage 读
// 键 hf:sync:config|targets|conflicts|snapshots，无模块级 ref → 无跨用例污染；
// 面板组件在 Settings 中 shallowMount 系被 stub，故此处直接 mount 面板本体
// 以覆盖渲染/空态/添加目标/配置持久化/创建快照等 UI 交互流。
// ============================================================
describe('集成：同步中心面板', () => {
  const K_CONFIG = 'hf:sync:config'
  const K_TARGETS = 'hf:sync:targets'
  const K_SNAPSHOTS = 'hf:sync:snapshots'

  let storage: any

  beforeEach(async () => {
    vi.clearAllMocks()
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    ;(globalThis as any).localStorage = createMockStorage()
    core.invalidateCache()
    storage = (await import('../../engine/storage/index')).storage
  })

  it('集成渲染同步中心面板（.syc-panel + 标题 + 副题 + 四标签）', async () => {
    const wrapper = mount(SyncCenterPanel)
    const panel = wrapper.find('.syc-panel')
    expect(panel.exists()).toBe(true)
    expect(wrapper.text()).toContain('🔄 同步中心')
    expect(wrapper.text()).toContain('多端同步 · 冲突协调 · 快照备份')
    expect(panel.findAll('.syc-tab').length).toBe(4)
  })

  it('空数据下目标同步支持空态与零统计', async () => {
    const wrapper = mount(SyncCenterPanel)
    const panel = wrapper.find('.syc-panel')
    expect(panel.text()).toContain('同步目标')
    expect(panel.text()).toContain('未解决冲突')
    expect(panel.text()).toContain('快照备份')
    expect(panel.find('.syc-empty').text()).toContain('暂无同步目标')
  })

  it('添加同步目标后列表与存储同步', async () => {
    const wrapper = mount(SyncCenterPanel)
    // 目标名称输入位于「添加目标」卡片（placeholder 名称），非配置区首个 input
    await wrapper.find('input[placeholder="名称"]').setValue('我的书房')
    await wrapper.vm.$nextTick()
    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    const item = wrapper.find('.syc-item')
    expect(item.exists()).toBe(true)
    expect(item.find('.syc-item-name').text()).toContain('我的书房')
    expect(item.find('.syc-badge').text()).toContain('远端设备')
    expect(storage.getKV(K_TARGETS, []).length).toBe(1)
  })

  it('设备名变更持久化到存储', async () => {
    const wrapper = mount(SyncCenterPanel)
    const configInput = wrapper.findAll('input.syc-input')[0]
    await configInput.setValue('书房主机')
    await configInput.trigger('change')
    await wrapper.vm.$nextTick()
    const cfg = storage.getKV(K_CONFIG, {})
    expect(cfg.deviceName).toBe('书房主机')
  })

  it('快照备份 tab 创建快照后写入存储', async () => {
    const wrapper = mount(SyncCenterPanel)
    const tabs = wrapper.findAll('.syc-tab')
    await tabs[2].trigger('click')
    await wrapper.vm.$nextTick()
    // v-show 下各 tab body 均在 DOM，「暂无快照」须在快照 .syc-body 作用域内取
    const snapBody = wrapper.findAll('.syc-body')[2]
    expect(snapBody.find('.syc-empty').text()).toContain('暂无快照')
    await snapBody.find('.hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.syc-item').length).toBe(1)
    const snaps = storage.getKV(K_SNAPSHOTS, [])
    expect(snaps.length).toBe(1)
  })

  it('冲突协调 tab 空数据展示「无冲突记录」', async () => {
    const wrapper = mount(SyncCenterPanel)
    const tabs = wrapper.findAll('.syc-tab')
    await tabs[1].trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('无冲突记录')
  })
})

// ============================================================
// 集成：语言设置面板 LanguageSettingsPanel（INCR-259 补挂载孤儿组件）
// 引擎 modules/i18n 的 useI18n 为全库唯一消费方（无任何视图接入语言切换），
// 挂载前该能力完全断开；注意 i18n 引擎 currentLocale 为**模块级 ref**
// （初始化读 storage.getConfig().locale），跨用例会残留，故 beforeEach 经
// setLocale('zh-CN') 重置并写回 mock 存储。面板在 Settings 中 shallowMount
// 系被 stub，故此处直接 mount 面板本体以覆盖渲染/切换/持久化/覆盖统计。
// ============================================================
describe('集成：语言设置面板', () => {
  let storage: any

  beforeEach(async () => {
    vi.clearAllMocks()
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    ;(globalThis as any).localStorage = createMockStorage()
    core.invalidateCache()
    storage = (await import('../../engine/storage/index')).storage
    // 重置 i18n 模块级 currentLocale，防跨用例残留
    setLocale('zh-CN')
  })

  it('渲染语言设置面板骨架（标题/副题/三语言卡片/预览/覆盖）', () => {
    const wrapper = mount(LanguageSettingsPanel)
    const panel = wrapper.find('.lsp-panel')
    expect(panel.exists()).toBe(true)
    expect(wrapper.text()).toContain('语言设置')
    expect(wrapper.text()).toContain('界面语言 · 翻译状态')
    expect(panel.findAll('.lsp-card').length).toBe(3)
    expect(wrapper.text()).toContain('中文')
    expect(wrapper.text()).toContain('English')
    expect(wrapper.text()).toContain('日本語')
    expect(wrapper.text()).toContain('翻译预览')
    expect(wrapper.text()).toContain('翻译覆盖')
  })

  it('默认中文激活且预览显示中文翻译', () => {
    const wrapper = mount(LanguageSettingsPanel)
    const active = wrapper.findAll('.lsp-card--active')
    expect(active.length).toBe(1)
    expect(active[0].text()).toContain('中文')
    expect(active[0].text()).toContain('当前')
    // 预览样本为中文
    expect(wrapper.text()).toContain('思绪书房')
    expect(wrapper.text()).toContain('5分钟前')
  })

  it('点击 English 切换激活并持久化 locale', async () => {
    const wrapper = mount(LanguageSettingsPanel)
    const enCard = wrapper.findAll('.lsp-card').find((c) => c.text().includes('English'))!
    await enCard.trigger('click')
    await wrapper.vm.$nextTick()
    const active = wrapper.findAll('.lsp-card--active')
    expect(active.length).toBe(1)
    expect(active[0].text()).toContain('English')
    // 预览切换为英文
    expect(wrapper.text()).toContain('Study')
    expect(wrapper.text()).toContain('5 min ago')
    // 持久化到 config
    expect(storage.getConfig().locale).toBe('en')
  })

  it('点击日本語 切换激活并持久化 locale', async () => {
    const wrapper = mount(LanguageSettingsPanel)
    const jaCard = wrapper.findAll('.lsp-card').find((c) => c.text().includes('日本語'))!
    await jaCard.trigger('click')
    await wrapper.vm.$nextTick()
    const active = wrapper.findAll('.lsp-card--active')
    expect(active.length).toBe(1)
    expect(active[0].text()).toContain('日本語')
    // 预览切换为日文
    expect(wrapper.text()).toContain('思索の書斎')
    expect(wrapper.text()).toContain('5分前')
    expect(storage.getConfig().locale).toBe('ja')
  })

  it('翻译覆盖展示各语言覆盖率（中文 100%）', () => {
    const wrapper = mount(LanguageSettingsPanel)
    const rows = wrapper.findAll('.lsp-cov-row')
    expect(rows.length).toBe(3)
    // 中文（zh-CN）覆盖条满格
    expect(rows[0].find('.lsp-cov-fill').attributes('style')).toContain('width: 100%')
    // 每行有 X/total 计数
    rows.forEach((row) => {
      expect(row.find('.lsp-cov-n').text()).toMatch(/\d+\/\d+/)
    })
  })
})
