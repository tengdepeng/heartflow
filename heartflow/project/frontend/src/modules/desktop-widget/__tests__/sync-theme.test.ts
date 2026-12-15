// 全局主题（L1）变更必须即时重推小组件快照：证明 watch 真的接上了 style/config store
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const state = vi.hoisted(() => ({
  style: null as any,
  config: null as any,
  pushed: [] as any[],
}))

vi.mock('@/stores/style', async () => {
  const { reactive } = await import('vue')
  state.style = reactive({ activeId: 'pack-a' })
  return { useStyleStore: () => state.style }
})
vi.mock('@/stores/config', async () => {
  const { reactive } = await import('vue')
  state.config = reactive({ config: { accentColor: '', background: 'dark' } })
  return { useConfigStore: () => state.config }
})
vi.mock('@/stores', () => ({
  useTimerStore: () => ({ session: null, elapsed: 0, isRunning: false }),
}))
vi.mock('@/modules/wish-anchor', async () => {
  const { ref } = await import('vue')
  return { useWishAnchor: () => ({ views: ref([]) }) }
})
vi.mock('@/modules/emotion/happy-box', async () => {
  const { ref } = await import('vue')
  return { useHappyBox: () => ({ todayCount: ref(0) }) }
})
vi.mock('@/modules/tasks', async () => {
  const { ref } = await import('vue')
  return { useTaskManager: () => ({ tasks: ref([]) }), buildQuadrantBoard: () => [] }
})
vi.mock('../touchpoints/widget-calendar', () => ({
  activityMarks: () => [], heatmapCells: () => [],
}))
vi.mock('../snapshot', () => ({
  composeWidgetSnapshot: {
    build: (input: any) => ({ ...input }), seasonOf: () => '', quoteOfDay: () => ({}),
  },
}))
vi.mock('@/engine/storage', async (importOriginal) => {
  // 只改写 getKV/setKV；其余存储 API（getAdvisorMessages 等）沿用真实现，
  // 否则 useAdvisor store 初始化时会在 storage.getAdvisorMessages 上直接抛错。
  const actual = await importOriginal<any>()
  return {
    ...actual,
    storage: {
      ...actual.storage,
      getKV: (key: string, d: unknown) => { void key; return d },
      setKV: () => {},
    },
  }
})
vi.mock('@tauri-apps/api/core', () => ({ invoke: async () => undefined }))
vi.mock('../index', () => ({
  useDesktopWidget: () => ({
    pushSystemWidgetSnapshot: async (snapshot: any) => { state.pushed.push(snapshot) },
  }),
}))

describe('小组件快照 · L1 全局主题联动', () => {
  // startWidgetSnapshotSync 现在会经 useAdvisor() 取幕僚快照，需要 active pinia；
  // 不装 pinia 会在 useStore 处直接抛 "no active Pinia"。
  beforeEach(() => {
    setActivePinia(createPinia())
  })
  it('环境编辑器改主色后立即重推快照，且 theme.accent 跟着变', async () => {
    const root = document.documentElement
    const prev = root.style.getPropertyValue('--accent')
    try {
      root.style.setProperty('--accent', '#3a6ea5')
      const { startWidgetSnapshotSync } = await import('../sync')
      startWidgetSnapshotSync()
      await flushPromises()
      state.pushed.length = 0

      state.config.config.accentColor = '#3a6ea5'
      await nextTick()
      await flushPromises()

      expect(state.pushed.length).toBeGreaterThan(0)
      expect(state.pushed[state.pushed.length - 1].theme.accent).toBe('#3a6ea5')
    } finally {
      root.style.setProperty('--accent', prev)
    }
  })
})
