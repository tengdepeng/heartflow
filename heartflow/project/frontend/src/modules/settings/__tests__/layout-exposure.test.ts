// 排版/布局入口露出（2026-12-02 滕拍板四项全做）：
// 1) docked/floating 导航模式接可见 UI（原孤儿 setNavMode）
// 2) 设置页排版与布局快捷区：宽屏宽度/tile-lite/侧栏密度一眼可见
// 3) 房间外观常驻入口
// 4) 2D/3D 默认触发键与注释对齐
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '../../../..')
const read = (p: string) => readFileSync(join(ROOT, 'src', p), 'utf-8')

describe('排版与布局入口露出', () => {
  it('docked/floating 导航模式有可见 UI 入口且接线', () => {
    const s = read('views/Settings.vue')
    expect(s, 'Settings 应解构 navMode').toMatch(/\bnavMode,\s*/)
    expect(s, 'Settings 应解构 setNavMode').toMatch(/\bsetNavMode,?\s*/)
    expect(s, '应有导航模式 seg 控件').toContain('导航模式')
    expect(s, '点击应写 setNavMode').toContain('setNavMode(opt.value)')
  })

  it('设置页有常驻的排版与布局快捷区（默认展开、非折叠组）', () => {
    const s = read('views/Settings.vue')
    expect(s, '应有快捷区容器').toContain('layout-quick')
    expect(s, '快捷区含桌面内容宽度').toContain('data-layout-quick="wide"')
    expect(s, '快捷区含瓦片减负档位').toContain('data-layout-quick="tile"')
    expect(s, '快捷区含侧栏密度').toContain('data-layout-quick="sidebar"')
  })

  it('房间外观有常驻入口（不再只能 Ctrl+K）', () => {
    const s = read('views/Settings.vue')
    expect(s, '排版快捷区应含房间外观按钮').toContain('data-test="room-shell-quick"')
    expect(s, '应挂载房间外观面板').toContain('<RoomAppearancePopover')
    expect(s, '按钮应绑定 open 状态').toContain('roomAppearanceOpen = true')
  })

  it('2D/3D 默认触发键与实现注释一致', () => {
    const impl = read('composables/useLayerSwitchTrigger.ts')
    const core = read('engine/storage/core.ts')
    const defaultKey = core.match(/switchTrigger:\s*\{[^}]*key:\s*'([^']+)'/)?.[1]
    const defaultMs = core.match(/switchTrigger:\s*\{[^}]*longPressMs:\s*(\d+)/)?.[1]
    expect(defaultKey, '默认值应能从 core 解析').toBeTruthy()
    expect(impl, `注释所述默认键应与 core 一致（${defaultKey}/${defaultMs}）`).toContain(`'${defaultKey}'`)
    if (defaultMs) expect(impl).toContain(defaultMs)
  })
})
