// ============================================================
// 逐日心锚 · 图片编辑运行时壳（photo-diary-edit.ts）测试
// ------------------------------------------------------------
// 重点：happy-dom 的 canvas 是空壳（ctx.filter 不存在、getContext 可能返 null），
// 本测试用**受控桩**模拟「能画的 canvas」，只验证：
//  1. ctx.filter 不存在时不抛（守卫生效）—— 这是设计明确要求
//  2. 解码失败 / 无 canvas → 静默返回原串（不抛）
//  3. rebakeThumb 透传 applyEditToDataUrl 的结果（或原串）
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { applyEditToDataUrl, rebakeThumb, loadImage } from '../photo-diary-edit'
import type { IPhotoImageEdit } from '../photo-diary'

const SRC = 'data:image/png;base64,AAAA'
const NONE: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

/** 受控 Image：src 赋值即触发 onload（带尺寸）或 onerror（按 flag） */
class OkImage {
  width = 100
  height = 200
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_v: string) {
    queueMicrotask(() => this.onload?.())
  }
}
class ErrImage {
  width = 0
  height = 0
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_v: string) {
    queueMicrotask(() => this.onerror?.())
  }
}

/** 受控 canvas：getContext 返回无 filter 属性的假 ctx（模拟 happy-dom 空壳）。
 *  toDataURL 挂在 canvas 元素上（与真实浏览器一致），而非 ctx。 */
function fakeCanvas(dataUrlResult = 'data:image/jpeg;base64,OUT') {
  const ctx = {
    fillStyle: '',
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
  }
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: vi.fn().mockReturnValue(dataUrlResult),
  }
  return { ctx, canvas }
}

describe('photo-diary-edit 运行时壳', () => {
  let origCreate: typeof document.createElement
  beforeEach(() => {
    vi.resetModules()
    origCreate = document.createElement.bind(document)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    ;(document as any).createElement = origCreate
  })

  it('loadImage：环境无 Image → reject（不挂起）', async () => {
    vi.stubGlobal('Image', undefined as unknown as typeof Image)
    await expect(loadImage(SRC)).rejects.toThrow()
  })

  it('ctx.filter 不存在时不抛，且返回 toDataURL 结果', async () => {
    const { canvas } = fakeCanvas('data:image/jpeg;base64,rotated')
    vi.stubGlobal('Image', OkImage)
    ;(document as any).createElement = vi.fn((tag: string) =>
      tag === 'canvas' ? (canvas as unknown as HTMLCanvasElement) : origCreate(tag as any),
    )
    const out = await applyEditToDataUrl(SRC, NONE, 320)
    expect(out).toBe('data:image/jpeg;base64,rotated')
    expect(canvas.toDataURL).toHaveBeenCalled()
    // 守卫：假 ctx 没有 filter 属性 ⇒ 赋值动作被跳过（不会抛 TypeError）
  })

  it('滤镜态下 ctx.filter 守卫仍不抛（假 ctx 无 filter）', async () => {
    const { canvas } = fakeCanvas('data:image/jpeg;base64,filt')
    vi.stubGlobal('Image', OkImage)
    ;(document as any).createElement = vi.fn((tag: string) =>
      tag === 'canvas' ? (canvas as unknown as HTMLCanvasElement) : origCreate(tag as any),
    )
    const out = await applyEditToDataUrl(SRC, { rotateTurns: 0, flipped: false, filter: 'mono' }, 320)
    expect(out).toBe('data:image/jpeg;base64,filt')
  })

  it('解码失败（onerror）→ 静默返回原串，不抛', async () => {
    vi.stubGlobal('Image', ErrImage)
    const out = await applyEditToDataUrl(SRC, NONE, 320)
    expect(out).toBe(SRC)
  })

  it('rebakeThumb = applyEditToDataUrl 的缩略图封装（失败回退原串）', async () => {
    vi.stubGlobal('Image', ErrImage)
    const out = await rebakeThumb(SRC, NONE)
    expect(out).toBe(SRC)
  })
})
