import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

describe('浮岛水墨图标（替代手机易丢失的字形图标）', () => {
  it('本地图标存在且非空', () => {
    for (const name of ['ink-astrolabe.png', 'ink-surface.png']) {
      const file = path.join(root, 'public', 'icons', name)
      expect(fs.existsSync(file), `${name} 缺失`).toBe(true)
      expect(fs.statSync(file).size, `${name} 为空`).toBeGreaterThan(100)
    }
  })

  it('浮岛栏引用本地图标而非裸 emoji 字形', () => {
    const source = fs.readFileSync(path.join(root, 'src', 'components', 'FloatingNavBar.vue'), 'utf8')
    expect(source).toContain('/icons/ink-astrolabe.png')
    expect(source).toContain('/icons/ink-surface.png')
    expect(source).not.toContain('<span class="bar-astro-icon">✦</span>')
  })
})
