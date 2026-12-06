import { beforeEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import UsageStatsPanel from '../UsageStatsPanel.vue'

vi.mock('../../modules/customization/android-usage-stats', () => ({
  getUsageStatsState: vi.fn(),
  setUsageStats: vi.fn(),
  openUsageStatsPermission: vi.fn(),
  readUsageStats: vi.fn(),
  toUsageChartItems: (items: { package: string; minutes: number }[] | undefined, labelOf: (p: string) => string) =>
    (items ?? [])
      .filter((i) => i && i.minutes > 0 && i.package)
      .map((i) => ({ label: labelOf(i.package) || i.package.split('.').pop() || i.package, value: i.minutes, pkg: i.package }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
}))

import {
  getUsageStatsState, setUsageStats, openUsageStatsPermission, readUsageStats,
} from '../../modules/customization/android-usage-stats'

const mGet = vi.mocked(getUsageStatsState)
const mSet = vi.mocked(setUsageStats)
const mOpen = vi.mocked(openUsageStatsPermission)
const mRead = vi.mocked(readUsageStats)

function mountPanel() {
  return mount(UsageStatsPanel, { attachTo: document.body })
}

beforeEach(() => {
  vi.clearAllMocks()
  mGet.mockResolvedValue({ enabled: false, permission: false, running: false })
  mSet.mockResolvedValue({ ok: true, running: false })
  mOpen.mockResolvedValue(true)
  mRead.mockResolvedValue({ items: [] })
})

describe('UsageStatsPanel · 用机记录 UI 流程', () => {
  it('默认关闭态：明示本地私有 + 系统授权，不读数据', async () => {
    const w = mountPanel()
    await Promise.resolve()
    expect(w.find('[data-testid="us-enable"]').exists()).toBe(true)
    expect(w.text()).toContain('不联网、不上传')
    expect(mRead).not.toHaveBeenCalled()
    w.unmount()
  })

  it('点开启且无权限 → 拉系统授权页，显示引导态', async () => {
    mSet.mockResolvedValue({ ok: true, needPermission: true, running: false })
    const w = mountPanel()
    await w.find('[data-testid="us-enable"]').trigger('click')
    await Promise.resolve()
    expect(mOpen).toHaveBeenCalled()
    expect(w.find('[data-testid="us-open-perm"]').exists()).toBe(true)
    w.unmount()
  })

  it('已授权态：显示时长排行，刷新可读数据', async () => {
    mGet.mockResolvedValue({ enabled: true, permission: true, running: true })
    mRead.mockResolvedValue({ items: [{ package: 'com.wechat', minutes: 95.5 }, { package: 'com.chrome', minutes: 40 }] })
    const w = mountPanel()
    await new Promise((r) => setTimeout(r, 0))
    expect(w.find('[data-testid="us-list"]').exists()).toBe(true)
    expect(w.findAll('.us-row').length).toBe(2)
    expect(w.text()).toContain('95.5')
    w.unmount()
  })

  it('关闭 → 下发 false 且清空列表（零强制）', async () => {
    mGet.mockResolvedValue({ enabled: true, permission: true, running: true })
    mRead.mockResolvedValue({ items: [{ package: 'com.wechat', minutes: 95.5 }] })
    const w = mountPanel()
    await new Promise((r) => setTimeout(r, 0))
    await w.find('[data-testid="us-disable"]').trigger('click')
    await Promise.resolve()
    expect(mSet).toHaveBeenCalledWith(false)
    expect(w.find('[data-testid="us-enable"]').exists()).toBe(true)
    w.unmount()
  })
})
