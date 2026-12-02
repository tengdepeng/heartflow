// 布局模板库真接线：8 预设含真实坐标 + SpaceCustomizer 有可见切换与预览
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useLayoutTemplates, LAYOUT_CANVAS, type LayoutType } from '../layouts'

const ROOT = join(__dirname, '../../../..')
const read = (p: string) => readFileSync(join(ROOT, 'src', p), 'utf-8')

describe('布局模板库真坐标', () => {
  it('8 个预设全部有非空房间坐标，且在画布内', () => {
    const tpl = useLayoutTemplates()
    const all = tpl.getAllLayouts()
    expect(all.length).toBeGreaterThanOrEqual(8)
    for (const layout of all) {
      expect(layout.roomPositions.length, `${layout.name} 应有真实坐标`).toBeGreaterThan(0)
      for (const p of layout.roomPositions) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.x + p.width).toBeLessThanOrEqual(LAYOUT_CANVAS.width + 1)
        expect(p.y + p.height).toBeLessThanOrEqual(LAYOUT_CANVAS.height + 1)
      }
    }
  })

  it('7 种布局类型都有预设覆盖且各模板坐标互不相同', () => {
    const tpl = useLayoutTemplates()
    const all = tpl.getAllLayouts()
    const types = new Set(all.map(l => l.type))
    const required: LayoutType[] = ['grid', 'list', 'masonry', 'freeform', 'radial', 'spiral', 'honeycomb']
    for (const t of required) {
      expect(types.has(t), `应有 ${t} 类型预设`).toBe(true)
    }
    const sigs = new Set(all.map(l => JSON.stringify(l.roomPositions.map(p => [p.x, p.y]))))
    expect(sigs.size, '每个模板的坐标应各不相同').toBe(all.length)
  })
})

describe('布局切换 UI 接线', () => {
  it('SpaceCustomizer 渲染布局切换与预览', () => {
    const s = read('views/SpaceCustomizer.vue')
    expect(s, '应引入 LayoutPreview').toContain("from '../components/LayoutPreview.vue'")
    expect(s, '应引入 useLayoutTemplates').toContain('useLayoutTemplates')
    expect(s, '应有布局 section').toContain('data-test="layout-templates"')
    expect(s, '布局按钮应调用 setActiveLayout').toContain('setActiveLayout(l.id)')
    expect(s, '应把活跃坐标传给预览').toContain(':positions="activeLayoutPositions"')
  })
})
