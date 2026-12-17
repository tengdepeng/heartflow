import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const main = readFileSync(resolve(__dirname, '../../main.ts'), 'utf-8')
const css = readFileSync(resolve(__dirname, '../panel-system.css'), 'utf-8')
const base = readFileSync(resolve(__dirname, '../../components/ui/BaseButton.vue'), 'utf-8')

describe('全站按钮统一样式基线', () => {
  it('入口导入 panel-system.css，避免 hf-btn 退化成原生按钮', () => {
    expect(main).toContain("import './assets/panel-system.css'")
  })

  it('BaseButton 不再自带重复样式，与普通 hf-btn 共用同一份基线', () => {
    expect(base).not.toMatch(/<style/)
  })

  it('旧模板中的 primary/secondary/ghost/danger/small 别名统一收口', () => {
    expect(css).toContain('.hf-btn.primary')
    expect(css).toContain('.hf-btn.secondary')
    expect(css).toContain('.hf-btn.ghost')
    expect(css).toContain('.hf-btn.danger')
    expect(css).toContain('.hf-btn.small')
  })
})