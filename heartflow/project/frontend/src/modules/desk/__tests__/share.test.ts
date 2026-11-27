import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  exportSpaceShare, parseSpaceShare, shareToSpaceFields,
  copySpaceShare, readClipboardText,
  DESK_SHARE_KIND, DESK_SHARE_VERSION,
} from '../share'
import { DESK_WALLPAPER_PRESETS } from '../types'
import type { DeskSpace } from '../types'

function sample(overrides: Partial<DeskSpace> = {}): DeskSpace {
  return {
    id: 'space_x',
    name: '阅读空间',
    icon: '📚',
    accent: '#c49a6a',
    roomIds: ['study', 'reading'],
    appIds: [],
    look: { wallpaper: DESK_WALLPAPER_PRESETS[1].value, layout: 'list' },
    itemConfigs: { 'room:study': { pinned: true, note: '常读', color: '#7a9a5a' } },
    createdAt: 1,
    ...overrides,
  }
}

describe('desk space share', () => {
  it('导出剥离 id/createdAt，保留装扮与引用', () => {
    const share = exportSpaceShare(sample())
    expect(share.formatVersion).toBe(DESK_SHARE_VERSION)
    expect(share.kind).toBe(DESK_SHARE_KIND)
    expect(share).not.toHaveProperty('id')
    expect(share).not.toHaveProperty('createdAt')
    expect(share.roomIds).toEqual(['study', 'reading'])
    expect(share.itemConfigs?.['room:study']?.pinned).toBe(true)
  })

  it('导出不泄漏非预设 wallpaper（防外链二次传播）', () => {
    const share = exportSpaceShare(sample({
      look: { wallpaper: 'url(https://evil.example/x.png)', layout: 'grid' },
    }))
    expect(share.look?.wallpaper).toBeUndefined()
  })

  it('合法分享可往返解析', () => {
    const json = JSON.stringify(exportSpaceShare(sample()))
    const parsed = parseSpaceShare(json)
    expect(parsed).not.toBeNull()
    const fields = shareToSpaceFields(parsed!)
    expect(fields.name).toBe('阅读空间')
    expect(fields.look?.layout).toBe('list')
    expect(fields.itemConfigs?.['room:study']?.note).toBe('常读')
  })

  it('非法结构整份拒绝', () => {
    expect(parseSpaceShare('not json')).toBeNull()
    expect(parseSpaceShare('{}')).toBeNull()
    expect(parseSpaceShare(JSON.stringify({ ...exportSpaceShare(sample()), kind: 'other' }))).toBeNull()
    expect(parseSpaceShare(JSON.stringify({ ...exportSpaceShare(sample()), formatVersion: 99 }))).toBeNull()
  })

  it('★ 外链/自定义 wallpaper 导入必须拒绝（本地私有红线）', () => {
    expect(parseSpaceShare(JSON.stringify({
      ...exportSpaceShare(sample()),
      look: { wallpaper: 'url(https://evil.example/x.png)', layout: 'grid' },
    }))).toBeNull()
    expect(parseSpaceShare(JSON.stringify({
      ...exportSpaceShare(sample()),
      look: { wallpaper: 'linear-gradient(red, blue)', layout: 'grid' },
    }))).toBeNull()
  })

  it('非法 layout / 超长字段 / 非数组 ID 拒绝', () => {
    const base = exportSpaceShare(sample())
    expect(parseSpaceShare(JSON.stringify({ ...base, look: { layout: 'evil' } }))).toBeNull()
    expect(parseSpaceShare(JSON.stringify({ ...base, name: 'x'.repeat(61) }))).toBeNull()
    expect(parseSpaceShare(JSON.stringify({ ...base, roomIds: 'study' }))).toBeNull()
  })

  it('itemConfigs 非法键或颜色拒绝', () => {
    const base = exportSpaceShare(sample())
    expect(parseSpaceShare(JSON.stringify({
      ...base, itemConfigs: { 'bad-key': { pinned: true } },
    }))).toBeNull()
    expect(parseSpaceShare(JSON.stringify({
      ...base, itemConfigs: { 'room:study': { color: 'red' } },
    }))).toBeNull()
  })
})

describe('剪贴板分享（纯本地，权限失败 fail-soft）', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('复制写出可通过严格校验的主题 JSON', async () => {
    const writeText = vi.fn(async (text: string) => { void text })
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await copySpaceShare(sample())).toBe(true)
    const json = writeText.mock.calls[0][0]
    expect(parseSpaceShare(json)?.name).toBe('阅读空间')
  })

  it('读取剪贴板文本；无 API 或被拒均返回 null 不抛错', async () => {
    const readText = vi.fn(async () => '{ok:1}')
    vi.stubGlobal('navigator', { clipboard: { readText } })
    expect(await readClipboardText()).toBe('{ok:1}')

    vi.stubGlobal('navigator', {})
    expect(await readClipboardText()).toBeNull()
    expect(await copySpaceShare(sample())).toBe(false)

    vi.stubGlobal('navigator', { clipboard: { readText: async () => { throw new Error('denied') } } })
    expect(await readClipboardText()).toBeNull()
  })
})
