// ============================================================
// 文字骨力 · --text-faint 令牌双源一致性
// 覆盖：深底 faint alpha 提亮后，CSS :root 静态兜底 与 style.ts deriveVars
//       运行时派生两处同值（只改一处会被内联覆盖 / 首帧闪烁）。
// 实测依据：原 α0.52 在 #0a0a0f 上 4.85:1（贴 4.5 线），提至 0.58 ≈5.5:1。
// ============================================================

import { describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('@/engine/storage', () => ({
  storage: {
    getKV: (...args: any[]) => args[1],
    setKV: () => {},
  },
}))

const frontendRoot = path.resolve(__dirname, '../..')

describe('文字令牌 · --text-faint 深底 alpha 双源一致', () => {
  it('CSS :root 静态兜底为 0.58', () => {
    const css = fs.readFileSync(path.join(frontendRoot, 'assets/design-tokens.css'), 'utf8')
    // 深底定义是暖白 rgba(232,224,216,...)，浅底覆写是深墨 rgba(31,27,22,...)，
    // 按暖白 RGB 匹配即可锁定深底 :root 兜底值、排除浅底覆写。
    const match = css.match(/--text-faint:\s*rgba\(232,\s*224,\s*216,\s*([\d.]+)\)/)
    expect(match).not.toBeNull()
    expect(parseFloat(match![1])).toBe(0.58)
  })

  it('deriveVars 运行时派生同为 0.58', async () => {
    const mod = await import('../style')
    const vars = mod.deriveVars({
      accent: '#7c6cf0', bgPrimary: '#0a0a0f', bgSecondary: '#141218',
      textPrimary: '#e8e8ed', textSecondary: '#8e8e93', border: 'rgba(255,255,255,0.06)',
    })
    expect(vars['--text-faint']).toBe('rgba(232,232,237,0.58)')
  })
})
