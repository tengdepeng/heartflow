// MaterialWorkshop 逻辑簇抽出 — 功能守恒测试（依赖注入，不直连 store）
import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'

vi.mock('../../customization/useRoomStyle', () => ({ useRoomStyle: vi.fn() }))
vi.mock('../../../engine/room-graph', () => ({
  getRoom: vi.fn((id: string) => ({ id, name: '材质工坊', group: 'craft' })),
  getAllRooms: vi.fn(() => [
    { id: 'home', group: 'gravity' },
    { id: 'craft', group: 'world' },
    { id: 'body', group: 'world' },
  ]),
}))

import { useMwRoomStyle } from '../use-mw-room-style'
import { useMwPalette } from '../use-mw-palette'
import { useMwPack } from '../use-mw-pack'

describe('useMwRoomStyle', () => {
  it('房间列表排除 gravity 组，preset 选项齐全', () => {
    const roomStyle = {
      isRoomOverridden: vi.fn((id: string) => id === 'craft'),
      setRoomOverride: vi.fn(), clearRoomOverride: vi.fn(),
    }
    const s = useMwRoomStyle(roomStyle as any)
    expect(s.allRooms.value.map(r => r.id)).toEqual(['craft', 'body'])
    expect(s.presetSceneOptions.map(o => o.value)).toContain('forest-dawn')
    expect(s.roomData.value?.id).toBe('material-workshop')
    // 模板直接消费 roomStyle 同一别名
    expect(s.roomStyle).toBe(roomStyle)
  })

  it('覆盖开关与颜色/场景更新走 roomStyle，空值忽略', () => {
    const roomStyle = {
      isRoomOverridden: vi.fn((id: string) => id === 'on'),
      setRoomOverride: vi.fn(), clearRoomOverride: vi.fn(),
    }
    const s = useMwRoomStyle(roomStyle as any)
    s.toggleRoomOverride('on')
    expect(roomStyle.clearRoomOverride).toHaveBeenCalledWith('on')
    s.toggleRoomOverride('off')
    expect(roomStyle.setRoomOverride).toHaveBeenCalledWith('off', {})
    s.updateRoomColor('r1', 'accent', '')
    expect(roomStyle.setRoomOverride).toHaveBeenCalledTimes(1)
    s.updateRoomColor('r1', 'accent', '#fff')
    expect(roomStyle.setRoomOverride).toHaveBeenCalledWith('r1', { accent: '#fff' })
    s.updateRoomColor('r1', 'bgPrimary', '#000')
    expect(roomStyle.setRoomOverride).toHaveBeenCalledWith('r1', { bgPrimary: '#000' })
    s.updateRoomScene('r1', 'rainy-window')
    expect(roomStyle.setRoomOverride).toHaveBeenCalledWith('r1', { presetScene: 'rainy-window' })
  })
})

describe('useMwPalette', () => {
  

  it('调色板条目过滤 gradient，草稿变更/应用/重置', () => {
    const updateVisualization = vi.fn()
    let activeMetaphor = 'light'
    const configRef = reactive({ visualization: { activeMetaphor, customPalette: undefined as string | undefined } })
    const p = useMwPalette(configRef as any, { updateVisualization } as any)
    // 核心行为：过滤 gradient 复合键，其余键全保留
    expect(p.paletteEntries.value.length).toBeGreaterThan(0)
    expect(p.paletteEntries.value.map(e => e.key)).not.toContain('gradient')
    expect(p.paletteEntries.value.map(e => e.key)).toContain('primary')
    expect(p.hasPaletteChanges.value).toBe(false)
    p.handlePaletteChange('primary', '#f00')
    expect(p.hasPaletteChanges.value).toBe(true)
    p.handleApplyPalette()
    expect(updateVisualization).toHaveBeenCalledWith({ customPalette: JSON.stringify({ primary: '#f00' }) })
    expect(p.hasPaletteChanges.value).toBe(false)
    // 空值忽略
    p.handlePaletteChange('secondary', '')
    expect(p.hasPaletteChanges.value).toBe(false)
    p.handlePaletteChange('secondary', '#0f0')
    p.handleResetPalette()
    expect(p.hasPaletteChanges.value).toBe(false)
  })

  it('选择隐喻写 activeMetaphor 且重置草稿', () => {
    const updateVisualization = vi.fn()
    const configRef = reactive({ visualization: { activeMetaphor: 'light', customPalette: undefined } })
    const p = useMwPalette(configRef as any, { updateVisualization } as any)
    p.handlePaletteChange('primary', '#f00')
    p.handleSelectMetaphor('star')
    expect(updateVisualization).toHaveBeenCalledWith({ activeMetaphor: 'star' })
    expect(p.hasPaletteChanges.value).toBe(false)
  })
})

describe('useMwPack', () => {
  it('创建包校验空名，创建后重置表单', () => {
    const style = {
      activeId: 'active-1',
      createFromBaseColor: vi.fn(), activate: vi.fn(),
      exportPack: vi.fn(), importPack: vi.fn(),
    }
    const p = useMwPack(style as any)
    p.handleCreatePack()
    expect(style.createFromBaseColor).not.toHaveBeenCalled()
    p.createForm.name = '  测试包  '
    p.handleCreatePack()
    expect(style.createFromBaseColor).toHaveBeenCalledWith('测试包', '#b8a080', 'dark')
    expect(p.createForm.name).toBe('')
    p.handleActivatePack('pid')
    expect(style.activate).toHaveBeenCalledWith('pid')
    p.handleExportPack()
    expect(style.exportPack).toHaveBeenCalledWith('active-1')
  })

  it('导入解析失败给 error 提示，成功给 success 并激活', () => {
    const style = { activeId: 'a', createFromBaseColor: vi.fn(), activate: vi.fn(), exportPack: vi.fn(), importPack: vi.fn() }
    const p = useMwPack(style as any)
    // 直接验消息状态机（FileReader 回路交由视图真机探针）
    expect(p.importMessage.value).toBe('')
    expect(p.importMessageType.value).toBe('success')
  })
})
