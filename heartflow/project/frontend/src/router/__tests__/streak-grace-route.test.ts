// G2 · 宽容阁房间路由解析验证
import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('宽容阁路由', () => {
  beforeEach(() => {
    const mockLocation = { href: '', pathname: '/', hash: '', search: '' }
    vi.stubGlobal('location', mockLocation)
    vi.stubGlobal('document', {
      createElement: vi.fn(() => ({})),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      documentElement: {},
      createTextNode: vi.fn(() => ({})),
    })
    vi.stubGlobal('window', {
      location: mockLocation,
      history: { state: null, pushState: vi.fn(), replaceState: vi.fn() },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  })

  it('/streak-grace 解析到宽容阁且 roomId 来自房间图', async () => {
    const { default: router } = await import('../index')
    const r = router.resolve('/streak-grace')
    expect(r.name).toBe('streak-grace')
    expect(r.meta.roomId).toBe('streak-grace')
    expect(r.meta.title).toBe('宽容阁')
  })
})
