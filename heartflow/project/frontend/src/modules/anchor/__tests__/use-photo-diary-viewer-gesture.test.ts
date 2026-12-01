import { describe, it, expect, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { usePhotoDiaryViewerGesture } from '../use-photo-diary-viewer-gesture'

function makeStage(w = 200, h = 100, left = 0, top = 0): HTMLElement {
  return {
    clientWidth: w,
    clientHeight: h,
    getBoundingClientRect: () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h }),
  } as unknown as HTMLElement
}

function pointer(id: number, x: number, y: number): PointerEvent {
  return { pointerId: id, clientX: x, clientY: y } as PointerEvent
}

function setup(stage = makeStage()) {
  const open = ref(false)
  const closeViewer = vi.fn()
  const step = vi.fn()
  const api = usePhotoDiaryViewerGesture({
    getViewerOpen: () => open.value,
    closeViewer,
    step,
  })
  api.stageEl.value = stage
  return { api, open, closeViewer, step, stage }
}

describe('usePhotoDiaryViewerGesture', () => {
  it('clampZoom 把缩放钳制在 1–4 倍', () => {
    const { api } = setup()
    expect(api.clampZoom(0.2)).toBe(1)
    expect(api.clampZoom(9)).toBe(4)
    expect(api.clampZoom(2.5)).toBe(2.5)
  })

  it('zoomAt 以原点缩放并可原路返回', () => {
    const { api } = setup()
    api.zoomAt(150, 75, 2)
    expect(api.viewerZoom.scale).toBe(2)
    expect(api.viewerZoom.tx).toBe(50)
    expect(api.viewerZoom.ty).toBe(25)
    api.zoomAt(150, 75, 1)
    expect(api.viewerZoom.scale).toBe(1)
    expect(api.viewerZoom.tx).toBeCloseTo(0)
    expect(api.viewerZoom.ty).toBeCloseTo(0)
  })

  it('viewerImgStyle 反映平移与缩放', () => {
    const { api } = setup()
    api.zoomAt(150, 75, 2)
    expect(api.viewerImgStyle.value.transform).toBe('translate(50px, 25px) scale(2)')
  })

  it('resetViewerZoom 归位', () => {
    const { api } = setup()
    api.zoomAt(150, 75, 3)
    api.resetViewerZoom()
    expect(api.viewerZoom.scale).toBe(1)
    expect(api.viewerZoom.tx).toBe(0)
    expect(api.viewerZoom.ty).toBe(0)
  })

  it('滚轮上滚放大、下滚在 1x 处不越界', () => {
    const { api } = setup()
    api.onViewerWheel({ deltaY: -1 } as WheelEvent)
    expect(api.viewerZoom.scale).toBeCloseTo(1.15)
    api.resetViewerZoom()
    api.onViewerWheel({ deltaY: 1 } as WheelEvent)
    expect(api.viewerZoom.scale).toBe(1)
  })

  it('双击 1x↔2.5x', () => {
    const { api } = setup()
    const e = { clientX: 150, clientY: 75 } as MouseEvent
    api.onViewerDblClick(e)
    expect(api.viewerZoom.scale).toBe(2.5)
    api.onViewerDblClick(e)
    expect(api.viewerZoom.scale).toBe(1)
  })

  it('缩放态单指拖拽只 pan 不切图', () => {
    const { api, step } = setup()
    api.onViewerDblClick({ clientX: 150, clientY: 75 } as MouseEvent)
    const baseTx = api.viewerZoom.tx
    const baseTy = api.viewerZoom.ty
    api.onViewerPointerDown(pointer(1, 10, 10))
    api.onViewerPointerMove(pointer(1, 30, 20))
    api.onViewerPointerUp(pointer(1, 30, 20))
    expect(api.viewerZoom.tx).toBe(baseTx + 20)
    expect(api.viewerZoom.ty).toBe(baseTy + 10)
    expect(step).not.toHaveBeenCalled()
  })

  it('1x 横拖越过阈值才切图，方向按手势反号', () => {
    const { api, step } = setup()
    // 手指向左 ⇒ 下一张；不足 80px 不切
    api.onViewerPointerDown(pointer(1, 100, 50))
    api.onViewerPointerMove(pointer(1, 40, 50))
    api.onViewerPointerUp(pointer(1, 40, 50))
    expect(step).not.toHaveBeenCalled()
    api.onViewerPointerDown(pointer(1, 100, 50))
    api.onViewerPointerMove(pointer(1, 10, 50))
    api.onViewerPointerUp(pointer(1, 10, 50))
    expect(step).toHaveBeenCalledWith(1)
    // 手指向右 ⇒ 上一张
    api.onViewerPointerDown(pointer(1, 10, 50))
    api.onViewerPointerMove(pointer(1, 100, 50))
    api.onViewerPointerUp(pointer(1, 100, 50))
    expect(step).toHaveBeenLastCalledWith(-1)
  })

  it('双指 pinch 按距离比缩放，中点固定', () => {
    const { api, step } = setup()
    api.onViewerPointerDown(pointer(1, 100, 50))
    api.onViewerPointerDown(pointer(2, 200, 50))
    api.onViewerPointerMove(pointer(2, 300, 50))
    expect(api.viewerZoom.scale).toBeCloseTo(2)
    api.onViewerPointerUp(pointer(1, 100, 50))
    api.onViewerPointerUp(pointer(2, 300, 50))
    expect(step).not.toHaveBeenCalled()
  })

  it('拖拽后的合成 click 被吞掉，普通 click 关闭查看器', () => {
    const { api, closeViewer } = setup()
    api.onViewerPointerDown(pointer(1, 10, 10))
    api.onViewerPointerMove(pointer(1, 30, 12))
    api.onStageClick({ stopPropagation: vi.fn() } as unknown as MouseEvent)
    expect(closeViewer).not.toHaveBeenCalled()
    api.onStageClick({ stopPropagation: vi.fn() } as unknown as MouseEvent)
    expect(closeViewer).toHaveBeenCalledTimes(1)
  })

  it('Esc 先复位缩放，再按 Esc 才关闭', () => {
    const { api, closeViewer } = setup()
    api.zoomAt(150, 75, 2)
    api.onViewerEsc()
    expect(api.viewerZoom.scale).toBe(1)
    expect(closeViewer).not.toHaveBeenCalled()
    api.onViewerEsc()
    expect(closeViewer).toHaveBeenCalledTimes(1)
  })

  it('打开时焦点移入对话框，关闭后归还触发元素', async () => {
    const { api, open } = setup()
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const openerFocus = vi.spyOn(opener, 'focus')
    const fakeViewer = document.createElement('div')
    api.viewerEl.value = fakeViewer
    const viewerFocus = vi.spyOn(fakeViewer, 'focus')
    open.value = true
    await nextTick()
    expect(viewerFocus).toHaveBeenCalled()
    open.value = false
    await nextTick()
    expect(openerFocus).toHaveBeenCalled()
    opener.remove()
  })
})
