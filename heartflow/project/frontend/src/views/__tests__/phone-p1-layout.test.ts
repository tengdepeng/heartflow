// ============================================================
// 手机 P1 布局回归（2026-12-16）：立绘避让三株 / 诗句不叠字 / poster 卡片深墨字
// 真机证据：persona y148-229 压植株 y152-329；footnote 底 358 压标题顶 356；
// 决策台文字沿用深主题浅色令牌在宣纸底发灰。静态断言锁定契约。
// ============================================================
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')
const home = readFileSync(resolve(root, 'src/views/Home.vue'), 'utf-8')
const app = readFileSync(resolve(root, 'src/App.vue'), 'utf-8')

describe('手机 P1 布局', () => {
  it('诗句区用 margin 占布局流，不再用 transform 视觉下移', () => {
    const block = home.slice(home.indexOf('.garden-poster :deep(.fg) {\n    transform: none'))
    expect(block).toMatch(/margin-top:\s*calc\(var\(--hf-s-md[^\n]*\+ 48px/)
  })

  it('poster 手机端立绘上移，并按「幕僚小人大小」设置缩放以避让中央三株', () => {
    expect(app).toMatch(/html\.hf-garden-poster \.mirror-self-wrapper\s*\{[^}]*--column-offset:\s*300px/)
    expect(app).toMatch(/html\.hf-garden-poster \.ms-persona\s*\{[^}]*width:\s*calc\(30px \* var\(--hf-companion-size, 200\) \/ 100\)/)
    expect(app).toMatch(/html\.hf-garden-poster \.ms-persona\s*\{[^}]*height:\s*calc\(44px \* var\(--hf-companion-size, 200\) \/ 100\)/)
  })

  it('poster 深主题卡片覆写 --hf-text 令牌为深墨，保证浅宣纸上可读', () => {
    const block = home.slice(home.indexOf('poster 宣纸底上的深主题卡片'))
    expect(block).toContain('--hf-text: #3d2b18')
    expect(block).toContain('--hf-text-dim: #5c3d19')
    expect(block).toContain('garden-poster :deep(.tdb)')
  })
})
