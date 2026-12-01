import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { usePhotoDiaryCaptureIntent } from '../use-photo-diary-capture-intent'

// 模块级可变 holder：每次测试注入一个真实 ref，watch 才能追踪。
const { state } = vi.hoisted(() => ({ state: { intent: null as any } }))
vi.mock('../photo-diary-bridge', () => ({
  get photoCaptureIntent() { return state.intent },
  consumePhotoCaptureIntent: vi.fn(() => {
    const v = state.intent.value
    state.intent.value = null
    return v
  }),
}))

function setup() {
  const viewModes: string[] = []
  const dates: string[] = []
  usePhotoDiaryCaptureIntent({
    setViewMode: (v) => viewModes.push(v),
    setDate: (d) => dates.push(d),
  })
  return { viewModes, dates }
}

describe('usePhotoDiaryCaptureIntent', () => {
  beforeEach(() => { state.intent = ref(null) })

  it('立即消费既有意图：切回 month 并跳到目标日期', async () => {
    state.intent.value = { date: '2026-11-20', nonce: 1 }
    const { viewModes, dates } = setup()
    await nextTick()
    expect(viewModes).toEqual(['month'])
    expect(dates).toEqual(['2026-11-20'])
  })

  it('无意图时不动', async () => {
    const { viewModes, dates } = setup()
    await nextTick()
    expect(viewModes).toEqual([])
    expect(dates).toEqual([])
  })

  it('新意图到达时再次响应且取出即清', async () => {
    const { viewModes, dates } = setup()
    state.intent.value = { date: '2026-10-01', nonce: 2 }
    await nextTick()
    expect(viewModes).toEqual(['month'])
    expect(dates).toEqual(['2026-10-01'])
    expect(state.intent.value).toBeNull()
  })
})
