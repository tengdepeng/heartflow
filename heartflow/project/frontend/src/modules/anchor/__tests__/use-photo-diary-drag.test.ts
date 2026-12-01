import { describe, it, expect, vi } from 'vitest'
import { usePhotoDiaryDrag } from '../use-photo-diary-drag'
import type { usePhotoDiary } from '../photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function setup() {
  const moveImage = vi.fn(() => true)
  const diary = { moveImage } as unknown as TDiaryApi
  return { api: usePhotoDiaryDrag(diary), moveImage }
}

describe('usePhotoDiaryDrag', () => {
  it('初始状态为空', () => {
    const { api } = setup()
    expect(api.drag.date).toBe('')
    expect(api.drag.from).toBe(-1)
    expect(api.drag.over).toBe(-1)
  })

  it('onDragStart 记录日期与来源下标', () => {
    const { api } = setup()
    api.onDragStart('2026-12-01', 2)
    expect(api.drag.date).toBe('2026-12-01')
    expect(api.drag.from).toBe(2)
  })

  it('onDragOver 仅在同一天记录落点下标', () => {
    const { api } = setup()
    api.onDragStart('2026-12-01', 0)
    api.onDragOver('2026-12-02', 3)
    expect(api.drag.over).toBe(-1)
    api.onDragOver('2026-12-01', 3)
    expect(api.drag.over).toBe(3)
  })

  it('onDrop 同日且不同下标时移动图片并复位', () => {
    const { api, moveImage } = setup()
    api.onDragStart('2026-12-01', 0)
    api.onDragOver('2026-12-01', 2)
    api.onDrop('2026-12-01', 2)
    expect(moveImage).toHaveBeenCalledWith('2026-12-01', 0, 2)
    expect(api.drag.date).toBe('')
    expect(api.drag.from).toBe(-1)
    expect(api.drag.over).toBe(-1)
  })

  it('跨日 / 原地 / 无来源时不移动，但仍复位', () => {
    const { api, moveImage } = setup()
    api.onDragStart('2026-12-01', 0)
    api.onDrop('2026-12-02', 2)
    api.onDragStart('2026-12-01', 1)
    api.onDrop('2026-12-01', 1)
    api.onDragEnd()
    api.onDrop('2026-12-01', 2)
    expect(moveImage).not.toHaveBeenCalled()
    expect(api.drag.from).toBe(-1)
  })
})
