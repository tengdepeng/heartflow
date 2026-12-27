import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ExternalRoom from '../ExternalRoom.vue'
import { storage } from '../../engine/storage'

// 外链房依赖 engine/ai/external-gate 读取合规覆盖；这里固定为「未同意远程 AI」，
// 以便稳定断言出口闸的关闭态文案。
// 注意：UI 层用的是响应式入口 useExternalAIConsent()（返回 ComputedRef），
// 不能用裸函数 computed(() => ...) —— loadSchema 不碰任何 ref，依赖收集不到，
// 闸门状态会永久卡在首次求值。真实现的修法见 external-gate.ts 注释。
vi.mock('../../engine/ai/external-gate', async () => {
  const { computed } = await import('vue')
  return {
    isExternalAIConsented: () => false,
    useExternalAIConsent: () => computed(() => false),
    isLocalAIModelHost: (url?: string) => !!url && /localhost|127\.0\.0\.1/.test(url),
    checkExternalAIGate: () => null,
  }
})

describe('外链房 /external', () => {
  beforeEach(() => {
    storage.setKV('external:tab', 'ai')
  })

  it('渲染房间标题与六个分区标签', () => {
    const wrapper = mount(ExternalRoom)
    // 标题现由统一房间壳层 RoomLayout 渲染（.rh-title），原 bespoke .header-title 已移除
    expect(wrapper.find('.rh-title').text()).toBe('外链房')
    const tabs = wrapper.findAll('.tab')
    expect(tabs).toHaveLength(6)
    const labels = tabs.map((t) => t.text().trim())
    expect(labels[0]).toContain('AI 模型与接口')
    expect(labels[1]).toContain('技能')
    expect(labels[2]).toContain('同步盘（本地快照）')
    expect(labels[3]).toContain('写作提示词')
    expect(labels[4]).toContain('榜单通道')
    expect(labels[5]).toContain('WebDAV')
  })

  it('默认停在 AI 分区并渲染模型设置面板（本轮已做实）', () => {
    const wrapper = mount(ExternalRoom)
    expect(wrapper.find('.tab.is-on').text()).toContain('AI 模型与接口')
    expect(wrapper.find('.ai-settings').exists()).toBe(true)
    expect(wrapper.find('.pending').exists()).toBe(false)
  })

  it('切到技能分区渲染 SkillChannel 面板（已做实，无待建占位）', async () => {
    const wrapper = mount(ExternalRoom)
    const tabs = wrapper.findAll('.tab')
    await tabs[1].trigger('click') // 技能
    expect(wrapper.find('.pending').exists()).toBe(false)
    expect(wrapper.find('.sc').exists()).toBe(true) // SkillChannel 根节点
    // 不应再渲染 AI 面板
    expect(wrapper.find('.ai-settings').exists()).toBe(false)
  })

  it('所有分区均已做实，标签均不带待建圆点', () => {
    const wrapper = mount(ExternalRoom)
    const tabs = wrapper.findAll('.tab')
    expect(tabs).toHaveLength(6)
    for (let i = 0; i < 6; i++) {
      expect(tabs[i].find('.tab-dot').exists()).toBe(false)
    }
  })

  it('出口闸未同意远程 AI 时显示关闭态文案', () => {
    const wrapper = mount(ExternalRoom)
    expect(wrapper.find('.gate-banner').classes()).toContain('is-closed')
    expect(wrapper.find('.gate-text').text()).toContain('仅本地端点放行')
  })

  it('分区选择会持久化到存储', async () => {
    const wrapper = mount(ExternalRoom)
    await wrapper.findAll('.tab')[2].trigger('click') // 云同步
    expect(storage.getKV<string>('external:tab', 'ai')).toBe('sync')
  })

  // 回归防线：animations.css 的 `.view-entrance > [data-enter] { opacity: 0 }`
  // 是**默认隐藏态**，只有 useViewEntrance() 挂上 enter-to 才转终态。
  // 曾经漏掉该 composable ⇒ 整房 opacity:0 白屏且无任何报错，极难排查。
  it('根节点必须走 useViewEntrance（否则整房 opacity:0 不可见）', () => {
    const wrapper = mount(ExternalRoom)
    const root = wrapper.find('.view-entrance')
    expect(root.exists()).toBe(true)
    // 挂载后经 nextTick + rAF 会切到 enter-to；这里断言「不是永远停在 enter-from」
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(root.classes()).toContain('enter-to')
        resolve()
      }, 60)
    })
  })
})
