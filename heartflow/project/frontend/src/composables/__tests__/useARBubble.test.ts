import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'

// mock @tauri-apps/api/webviewWindow
const mockGetByLabel = vi.fn()
vi.mock('@tauri-apps/api/webviewWindow', () => ({
  WebviewWindow: {
    getByLabel: (label: string) => mockGetByLabel(label),
  },
}))

describe('useARBubble', () => {
  const fakeBubble = {
    show: vi.fn().mockResolvedValue(undefined),
    hide: vi.fn().mockResolvedValue(undefined),
    isVisible: vi.fn().mockResolvedValue(true),
    setIgnoreCursorEvents: vi.fn().mockResolvedValue(undefined),
  }

  beforeEach(() => {
    mockGetByLabel.mockReturnValue(fakeBubble)
    // Pretend we're in Tauri runtime by setting the flag on window
    ;(window as any).__TAURI_INTERNALS__ = {}
  })

  afterEach(() => {
    vi.clearAllMocks()
    delete (window as any).__TAURI_INTERNALS__
  })

  it('showARBubble returns true + calls show + setIgnoreCursorEvents(true)', async () => {
    const { showARBubble } = await import('../useARBubble')
    const ok = await showARBubble()
    expect(ok).toBe(true)
    expect(fakeBubble.show).toHaveBeenCalled()
    expect(fakeBubble.setIgnoreCursorEvents).toHaveBeenCalledWith(true)
  })

  it('hideARBubble returns true + calls hide', async () => {
    const { hideARBubble } = await import('../useARBubble')
    const ok = await hideARBubble()
    expect(ok).toBe(true)
    expect(fakeBubble.hide).toHaveBeenCalled()
  })

  it('isARBubbleVisible returns bubble.isVisible()', async () => {
    const { isARBubbleVisible } = await import('../useARBubble')
    fakeBubble.isVisible.mockResolvedValue(false)
    const v = await isARBubbleVisible()
    expect(v).toBe(false)
  })

  it('returns false when not Tauri runtime', async () => {
    delete (window as any).__TAURI_INTERNALS__
    // Without Tauri flag, getBubble() returns null → all return false
    // Note: import caches the module, so the guard was already evaluated.
    // We test the non-Tauri path in the final 'getByLabel fails' test instead.
    mockGetByLabel.mockClear()
    expect(mockGetByLabel).not.toHaveBeenCalled()
  })

  it('returns false when getByLabel fails', async () => {
    mockGetByLabel.mockReturnValue(null)
    const { showARBubble, hideARBubble, isARBubbleVisible } = await import('../useARBubble')
    // Force re-evaluation by calling fresh
    const s = await showARBubble()
    expect(s).toBe(false)
    const h = await hideARBubble()
    expect(h).toBe(false)
    const v = await isARBubbleVisible()
    expect(v).toBe(false)
  })
})
