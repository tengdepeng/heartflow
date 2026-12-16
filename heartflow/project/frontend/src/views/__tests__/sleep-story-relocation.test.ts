// ============================================================
// 睡前故事归位校验（2026-12-16）：从留光阁迁至息壤睡眠 tab
// 用真码静态断言，避免组件挂载依赖，直接锁定"在哪挂/不在哪挂"。
// ============================================================
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')
const rest = readFileSync(resolve(root, 'src/views/Rest.vue'), 'utf-8')
const light = readFileSync(resolve(root, 'src/views/LightPavilion.vue'), 'utf-8')

describe('睡前故事房间归位', () => {
  it('息壤睡眠 tab 挂载 SleepStoryPanel 且有 import', () => {
    expect(rest).toMatch(/import SleepStoryPanel from ['"]\.\.\/components\/SleepStoryPanel\.vue['"]/)
    // 睡眠 tab 的 <template v-if> 块内含 SleepStoryPanel
    const blockStart = rest.indexOf('<template v-if="activeTab === \'sleep\'">')
    expect(blockStart).toBeGreaterThan(-1)
    const sleepBlock = rest.slice(blockStart, blockStart + 600)
    expect(sleepBlock).toContain('<RestSleepPanel />')
    expect(sleepBlock).toContain('<SleepStoryPanel />')
  })

  it('留光阁不再挂载 SleepStoryPanel', () => {
    expect(light).not.toContain('<SleepStoryPanel />')
    expect(light).not.toMatch(/import SleepStoryPanel from/)
    // 保留迁移说明注释，便于溯源
    expect(light).toMatch(/迁至息壤/)
  })
})
