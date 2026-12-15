// G2 · 留光阁面板宽容区收敛为入口：状态仍展示、配置不在面板编辑
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
}))

async function getWrapper() {
  const { default: LightStreakPanel } = await import('../LightStreakPanel.vue')
  return mount(LightStreakPanel, { props: { records: [] } })
}

async function seed(cfg: unknown) {
  const core = await import('../../engine/storage/core')
  await core.flushStorage()
  localStorage.clear()
  core.invalidateCache()
  vi.resetModules()
  const { storage } = await import('../../engine/storage')
  if (cfg) storage.setKV('hf:light:streak-grace', JSON.stringify(cfg))
}

describe('留光阁面板 · 宽容入口', () => {
  beforeEach(() => push.mockClear())

  it('默认关闭：显示状态 + 跳转按钮，不在面板编辑', async () => {
    await seed(null)
    const w = await getWrapper()
    await flushPromises()
    expect(w.text()).toContain('连续宽容')
    expect(w.text()).toContain('已关闭')
    expect(w.find('[data-test="go-grace-room"]').exists()).toBe(true)
    expect(w.find('[data-test="weekday-1"]').exists()).toBe(false)
    await w.find('[data-test="go-grace-room"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/streak-grace')
  })

  it('已开启：面板只读展示休息日与剩余额度，不提供编辑控件', async () => {
    await seed({ enabled: true, restWeekdays: [1, 3], freezeQuota: 2, frozenDates: [] })
    const w = await getWrapper()
    await flushPromises()
    expect(w.text()).toContain('已开启')
    expect(w.text()).toContain('一、三')
    expect(w.text()).toContain('剩余 2 / 2')
    expect(w.find('[data-test="freeze-today"]').exists()).toBe(false)
  })
})
