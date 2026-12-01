import { describe, it, expect, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import type { RoomNode } from '../../../engine/room-graph'
import type { BackgroundMediaConfig } from '../../../types'
import { useSettingsRoomBackground } from '../use-settings-room-background'

const { putMedia } = vi.hoisted(() => ({ putMedia: vi.fn(async (f: File) => `idb:m_${f.name}`) }))
vi.mock('../media-blob-store', () => ({ putMediaBlob: (file: File) => putMedia(file) }))

const room = (id: string): RoomNode => ({ id, name: id, icon: '·', path: `/${id}` }) as RoomNode

function makeRooms(...ids: string[]) {
  return ref(ids.map(room))
}

function makeStyle(backgrounds: Record<string, BackgroundMediaConfig | null> = {}) {
  return {
    roomBackground: vi.fn((id: string) => backgrounds[id] ?? null),
    setRoomBackground: vi.fn(),
    clearRoomBackground: vi.fn(),
  }
}

const MAX = 2 * 1024 * 1024

describe('useSettingsRoomBackground · 房间列表与选择', () => {
  it('过滤掉 home/home-space/settings，默认选中首个', () => {
    const rooms = makeRooms('home', 'calendar', 'settings', 'garden')
    const u = useSettingsRoomBackground(() => rooms.value, makeStyle(), MAX)
    expect(u.roomList.value.map(r => r.id)).toEqual(['calendar', 'garden'])
    expect(u.selectedRoomId.value).toBe('calendar')
  })

  it('房间列表变化导致当前选中失效时回退首个', async () => {
    const rooms = makeRooms('calendar', 'garden')
    const u = useSettingsRoomBackground(() => rooms.value, makeStyle(), MAX)
    expect(u.selectedRoomId.value).toBe('calendar')
    rooms.value = [room('garden')]
    await nextTick()
    expect(u.selectedRoomId.value).toBe('garden')
  })
})

describe('useSettingsRoomBackground · 模式判定与渐变', () => {
  it('无覆盖/默认→global，preset/gradient/image/video 对应', () => {
    const cases: [BackgroundMediaConfig | null, string][] = [
      [null, 'global'],
      [{ type: 'default', presetScene: 'none', dataUrl: null, mimeType: null, fileName: null, updatedAt: null }, 'global'],
      [{ type: 'preset', presetScene: 'forest-dawn', dataUrl: null, mimeType: null, fileName: null, updatedAt: null }, 'preset'],
      [{ type: 'gradient', presetScene: 'none', dataUrl: null, mimeType: null, fileName: null, updatedAt: null }, 'gradient'],
      [{ type: 'image', presetScene: 'none', dataUrl: null, mimeType: null, fileName: null, updatedAt: null }, 'image'],
      [{ type: 'video', presetScene: 'none', dataUrl: null, mimeType: null, fileName: null, updatedAt: null }, 'image'],
    ]
    for (const [bg, expected] of cases) {
      const rooms = makeRooms('calendar')
      const u = useSettingsRoomBackground(() => rooms.value, makeStyle({ calendar: bg }), MAX)
      expect(u.roomBgMode.value).toBe(expected)
    }
  })

  it('gradient 模式用自身渐变，其余回退默认渐变', () => {
    const g = { angle: 45, stops: [{ color: '#000', at: 0 }] }
    const gradBg: BackgroundMediaConfig = { type: 'gradient', presetScene: 'none', dataUrl: null, mimeType: null, fileName: null, updatedAt: null, gradient: g }
    const rooms = makeRooms('calendar')
    const grad = useSettingsRoomBackground(() => rooms.value, makeStyle({ calendar: gradBg }), MAX)
    expect(grad.roomGradient.value).toEqual(g)
    const presetBg: BackgroundMediaConfig = { type: 'preset', presetScene: 'forest-dawn', dataUrl: null, mimeType: null, fileName: null, updatedAt: null }
    const preset = useSettingsRoomBackground(() => rooms.value, makeStyle({ calendar: presetBg }), MAX)
    expect(preset.roomGradient.value).toEqual({ angle: 160, stops: [{ color: '#1a1208', at: 0 }, { color: '#0a0a0f', at: 100 }] })
  })
})

describe('useSettingsRoomBackground · 模式切换动作', () => {
  it('global 清覆盖、preset/gradient 写配置并给文案', () => {
    const rooms = makeRooms('calendar')
    const style = makeStyle()
    const u = useSettingsRoomBackground(() => rooms.value, style, MAX)
    u.setRoomBgMode('global')
    expect(style.clearRoomBackground).toHaveBeenCalledWith('calendar')
    expect(u.roomBgMessage.value).toBe('该房间已设为跟随全局背景。')
    u.setRoomBgMode('preset')
    expect(style.setRoomBackground).toHaveBeenCalledWith('calendar', expect.objectContaining({ type: 'preset', presetScene: 'forest-dawn' }))
    expect(u.roomBgMessage.value).toBe('已为该房间指定场景背景。')
    u.setRoomBgMode('gradient')
    expect(style.setRoomBackground).toHaveBeenLastCalledWith('calendar', expect.objectContaining({ type: 'gradient' }))
    expect(u.roomBgMessage.value).toBe('已为该房间指定渐变背景。')
  })

  it('setRoomPreset 与 onRoomGradientEdit 写配置', () => {
    const rooms = makeRooms('calendar')
    const style = makeStyle()
    const u = useSettingsRoomBackground(() => rooms.value, style, MAX)
    u.setRoomPreset('rainy-window')
    expect(style.setRoomBackground).toHaveBeenCalledWith('calendar', expect.objectContaining({ type: 'preset', presetScene: 'rainy-window' }))
    const g = { angle: 90, stops: [] }
    u.onRoomGradientEdit(g)
    expect(style.setRoomBackground).toHaveBeenLastCalledWith('calendar', expect.objectContaining({ type: 'gradient', gradient: g }))
  })

  it('pickRoomImage 点击文件输入 ref', async () => {
    const rooms = makeRooms('calendar')
    const u = useSettingsRoomBackground(() => rooms.value, makeStyle(), MAX)
    const click = vi.fn()
    u.roomImageInputRef.value = { click } as unknown as HTMLInputElement
    await nextTick()
    u.pickRoomImage()
    expect(click).toHaveBeenCalled()
  })

  it('图片类型校验拒绝；大文件不再被体积上限拦下，落 IDB 写 idb: 引用', async () => {
    const rooms = makeRooms('calendar')
    const style = makeStyle()
    const u = useSettingsRoomBackground(() => rooms.value, style, MAX)
    await u.onRoomImageChange({ target: { files: [{ type: 'text/plain', size: 1 }], value: 'x' } } as unknown as Event)
    expect(u.roomBgError.value).toBe('这里只接收图片文件。')
    expect(style.setRoomBackground).not.toHaveBeenCalled()

    putMedia.mockClear()
    await u.onRoomImageChange({ target: { files: [{ type: 'image/png', size: MAX + 1, name: 'big.png' }], value: 'x' } } as unknown as Event)
    expect(u.roomBgError.value).toBe('')
    expect(putMedia).toHaveBeenCalledOnce()
    expect(style.setRoomBackground).toHaveBeenCalledWith('calendar', expect.objectContaining({
      type: 'image', dataUrl: 'idb:m_big.png', fileName: 'big.png',
    }))
  })

  it('无文件直接返回', async () => {
    const style = makeStyle()
    const u = useSettingsRoomBackground(() => makeRooms('calendar').value, style, MAX)
    await u.onRoomImageChange({ target: { files: null, value: 'x' } } as unknown as Event)
    expect(style.setRoomBackground).not.toHaveBeenCalled()
  })
})
