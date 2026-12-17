// ============================================================
// 灵感整理剧本面板测试
// 验证三层交互：新建剧本 / 加节拍 / 灵感转节拍 / 开关 / 导出
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, computed } from 'vue'

const kvStore: Record<string, any> = {}
vi.mock('../../../../engine/storage/kv', () => ({
  getKV: (key: string, defaultVal: any) => {
    const val = kvStore[key]
    return val !== undefined ? val : defaultVal
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
}))

const mockInspirations = ref<any[]>([])
vi.mock('../../../../modules/craft/useCraftUi', () => ({
  useCraftUi: () => ({ store: { works: [], stats: {} } }),
  CRAFT_UI_KEY: Symbol('craft-ui'),
}))
vi.mock('../../../../modules/craft/craft-advanced', () => ({
  useCraftAdvanced: () => ({
    pendingInspirations: computed(() => mockInspirations.value),
    addInspiration: (title: string, content: string, source: string) => {
      mockInspirations.value.push({ id: `i${Date.now()}`, title, content, source, status: 'raw', createdAt: new Date().toISOString() })
    },
    updateInspirationStatus: (id: string, status: string) => {
      const insp = mockInspirations.value.find(i => i.id === id)
      if (insp) insp.status = status
    },
  }),
}))

import InspirationScriptPanel from '../InspirationScriptPanel.vue'

describe('InspirationScriptPanel', () => {
  beforeEach(() => {
    Object.keys(kvStore).forEach(k => delete kvStore[k])
    mockInspirations.value = []
  })

  it('渲染标题、开关与空态', () => {
    const w = mount(InspirationScriptPanel)
    expect(w.text()).toContain('灵感整理剧本')
    expect(w.text()).toContain('已开启')
    expect(w.text()).toContain('还没有剧本')
  })

  it('开关可切换', async () => {
    const w = mount(InspirationScriptPanel)
    const btn = w.find('.isp-switch')
    await btn.trigger('click')
    expect(w.text()).toContain('本面板已关闭')
    await w.find('.isp-switch').trigger('click')
    expect(w.text()).not.toContain('本面板已关闭')
  })

  it('新建剧本后进入节拍 tab，加节拍并转分场', async () => {
    const w = mount(InspirationScriptPanel)
    const inputs = w.findAll('.isp-create input')
    await inputs[0].setValue('雨夜来信')
    await inputs[1].setValue('一封迟到的信')
    await w.find('.isp-create button').trigger('click')
    await w.vm.$nextTick()
    expect(w.text()).toContain('雨夜来信')
    expect(w.text()).toContain('一封迟到的信')

    // 默认进入节拍 tab，加一条节拍
    await w.find('.isp-beats .form-input').setValue('开端')
    await w.find('.isp-beats .hf-btn--sm').trigger('click')
    await w.vm.$nextTick()
    expect((w.find('.isp-beat-title').element as HTMLInputElement).value).toBe('开端')

    // 点「场」转为分场
    await w.find('.isp-icon-btn--to-scene').trigger('click')
    await w.vm.$nextTick()
    // 切到分场 tab
    const tabs = w.findAll('.isp-tab')
    await tabs[1].trigger('click')
    await w.vm.$nextTick()
    expect(w.text()).toContain('第 1 场')
  })

  it('灵感素材可记灵感并转为节拍', async () => {
    const w = mount(InspirationScriptPanel)
    const inputs = w.findAll('.isp-create input')
    await inputs[0].setValue('剧本A')
    await w.find('.isp-create button').trigger('click')
    await w.vm.$nextTick()

    // 切到灵感素材 tab
    const tabs = w.findAll('.isp-tab')
    await tabs[2].trigger('click')
    await w.vm.$nextTick()

    const inspInputs = w.findAll('.isp-inspirations .form-input')
    await inspInputs[0].setValue('梦境残片')
    await inspInputs[1].setValue('雨中站台')
    await w.find('.isp-inspirations .hf-btn--sm').trigger('click')
    await w.vm.$nextTick()
    expect(w.text()).toContain('梦境残片')

    // 转为节拍
    await w.find('.isp-insp .hf-btn--sm').trigger('click')
    await w.vm.$nextTick()
    expect(w.text()).toContain('源自灵感：梦境残片')
  })
})
