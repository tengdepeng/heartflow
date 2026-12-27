// 幕僚悬浮窗小人回归（2026-12-22）：用户红线——不得再用 CSS 隐藏全局幕僚或把首页立绘替换成圆球
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')
const app = readFileSync(resolve(root, 'src/App.vue'), 'utf-8')
const appCss = app.replace(/\/\*[\s\S]*?\*\//g, '')

describe('幕僚小人可见性', () => {
  it('3D 院落不再隐藏全局幕僚节点 .ms-root', () => {
    expect(appCss).not.toMatch(/\.surface-3d\s+\.ms-root\s*\{[^}]*display:\s*none/)
  })

  it('首页 poster 不再隐藏立绘 img、不再用 ::before 伪元素替代小人', () => {
    expect(appCss).not.toMatch(/\.hf-garden-poster\s+\.ms-persona\s*>\s*img\s*\{[^}]*display:\s*none/)
    expect(appCss).not.toMatch(/\.hf-garden-poster\s+\.ms-persona::before\s*\{/)
    expect(appCss).not.toMatch(/\.hf-garden-poster\s+\.ms-persona\s*\{[^}]*border-radius:\s*50%/)
  })

  it('首页 poster 的幕僚 wrapper 保持不透明可见', () => {
    expect(appCss).toMatch(/html\.hf-garden-poster \.mirror-self-wrapper\s*\{[^}]*opacity:\s*1/)
  })
})