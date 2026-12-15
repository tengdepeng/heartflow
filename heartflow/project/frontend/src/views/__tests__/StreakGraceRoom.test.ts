// ============================================================
// G2 · 宽容阁房间节点测试
// mock RoomLayout 隔离并发污染；验证配置读写、冻结消耗与互链跳转。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: {
    template: '<div><slot /><slot name="actions" /></div>',
    props: ['title', 'subtitle'],
  },
}))

async function readKV(key: string): Promise<any> {
  const core = await import('../../engine/storage/core')
  await core.flushStorage()
  return JSON.parse(localStorage.getItem('heartflow:storage') || '{}').kvStore?.[key]
}

async function getWrapper() {
  const { default: StreakGraceRoom } = await import('../StreakGraceRoom.vue')
  return mount(StreakGraceRoom)
}

describe('G2 宽容阁房间视图', () => {
  beforeEach(async () => {
    push.mockClear()
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    localStorage.clear()
    core.invalidateCache()
    vi.resetModules()
  })

  it('默认关闭：状态显示已关闭，不暴露详细配置', async () => {
    const w = await getWrapper()
    await flushPromises()
    expect(w.text()).toContain('已关闭')
    expect(w.find('[data-test="weekday-1"]').exists()).toBe(false)
    expect(w.find('[data-test="go-grace-room"]').exists()).toBe(false) // 面板入口不在本视图
    expect(w.text()).toContain('自律习惯') // 四引擎覆盖范围标注
    expect(w.find('[data-test="scope"]').exists()).toBe(true)
    expect(await readKV('hf:light:streak-grace')).toBeUndefined()
  })

  it('开启 → 休息日多选 → 额度设置 → 冻结今天，全部落 KV', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="toggle-grace"]').trigger('click')
    await w.find('[data-test="weekday-1"]').trigger('click')
    await w.find('[data-test="weekday-3"]').trigger('click')
    await w.find('[data-test="freeze-quota"]').setValue(2)
    await w.find('[data-test="freeze-quota"]').trigger('change')
    await w.find('[data-test="freeze-today"]').trigger('click')
    await flushPromises()

    const cfg = JSON.parse(await readKV('hf:light:streak-grace'))
    expect(cfg.enabled).toBe(true)
    expect(cfg.restWeekdays).toEqual([1, 3])
    expect(cfg.freezeQuota).toBe(2)
    expect(cfg.frozenDates).toHaveLength(1)
    expect(w.find('[data-test="frozen-list"]').exists()).toBe(true)
  })

  it('冻结超出额度静默失败，不写多余日期', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="toggle-grace"]').trigger('click')
    await w.find('[data-test="freeze-quota"]').setValue(1)
    await w.find('[data-test="freeze-quota"]').trigger('change')
    await w.find('[data-test="freeze-today"]').trigger('click')
    await w.find('[data-test="freeze-today"]').trigger('click')
    await flushPromises()

    const cfg = JSON.parse(await readKV('hf:light:streak-grace'))
    expect(cfg.frozenDates).toHaveLength(1)
    expect(w.find('[data-test="freeze-today"]').attributes('disabled')).toBeDefined()
  })

  it('恢复默认：关闭并清空全部配置', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="toggle-grace"]').trigger('click')
    await w.find('[data-test="weekday-2"]').trigger('click')
    await w.find('[data-test="reset-grace"]').trigger('click')
    await flushPromises()

    const cfg = JSON.parse(await readKV('hf:light:streak-grace'))
    expect(cfg).toEqual({ enabled: false, restWeekdays: [], freezeQuota: 0, frozenDates: [] })
    expect(w.find('[data-test="weekday-2"]').exists()).toBe(false)
  })

  it('互链：两个按钮都跳留光阁 /goals', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="go-light"]').trigger('click')
    await w.find('[data-test="go-streak"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/goals')
    expect(push).toHaveBeenCalledTimes(2)
  })
})

describe('G2 宽容阁房间图节点', () => {
  it('静态注册：字段完整且与留光阁双向连通', async () => {
    const { getRoom, getAdjacentRooms, getRoomByPath } = await import('../../engine/room-graph')
    const room = getRoom('streak-grace')
    expect(room).toBeDefined()
    expect(room!.name).toBe('宽容阁')
    expect(room!.path).toBe('/streak-grace')
    expect(room!.group).toBe('world')
    expect(room!.domain).toBe('inward')
    expect(room!.slot).toBe('hall')
    expect(room!.branchFrom).toBe('goals')
    expect(getRoomByPath('/streak-grace')?.id).toBe('streak-grace')
    expect(getAdjacentRooms('goals').some(r => r.id === 'streak-grace')).toBe(true)
    expect(getAdjacentRooms('streak-grace').some(r => r.id === 'goals')).toBe(true)
  })
})
