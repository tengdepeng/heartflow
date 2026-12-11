// ============================================================
// 用户本地导入 + 启停接线单测
// ============================================================
import { describe, expect, it, vi } from 'vitest'
import {
  parsePluginFile,
  validateImportedPlugin,
  savePluginCode,
  loadPluginCode,
  deletePluginCode,
} from '../local-import'
import { usePmLocal } from '../../use-pm-local'
import { __resetRuntimeManager } from '../plugin-runtime-manager'

const MANIFEST = {
  meta: {
    id: 'community-demo',
    name: '本地示例',
    version: '1.0.0',
    description: '测试用插件',
    author: 'tester',
    tier: 'community',
    category: 'other',
    icon: '🧩',
  },
  permissions: ['read:current'],
  sandbox: { isolateFS: true, isolateNetwork: true, isolateDOM: true },
  entry: 'local',
  hooks: ['plugin:enabled', 'plugin:disabled'],
}

function file(text: string): File {
  return new File([text], 'demo.js', { type: 'text/javascript' })
}

describe('本地插件文件解析与校验', () => {
  it('解析头部声明块与代码，非法 JSON 返回 null', () => {
    const text = `/* @hf-plugin ${JSON.stringify(MANIFEST)} */\nwindow.HF.log('hi')`
    const parsed = parsePluginFile(text)
    expect(parsed).not.toBeNull()
    expect(parsed!.manifest.meta.id).toBe('community-demo')
    expect(parsed!.code).toBe("window.HF.log('hi')")
    expect(parsePluginFile('/* @hf-plugin {bad} */\ncode')).toBeNull()
    expect(parsePluginFile('console.log(1)')).toBeNull()
  })

  it('拒绝非 community 插件与空代码', () => {
    const official = { ...MANIFEST, meta: { ...MANIFEST.meta, tier: 'official' } }
    const errors = validateImportedPlugin(official, '')
    expect(errors.join(' ')).toContain('community')
    expect(errors.join(' ')).toContain('code')
    expect(validateImportedPlugin(MANIFEST, 'window.HF.log(1)')).toEqual([])
  })

  it('代码存于独立命名空间，可删除', () => {
    savePluginCode('community-demo', 'code-A')
    expect(loadPluginCode('community-demo')).toBe('code-A')
    deletePluginCode('community-demo')
    expect(loadPluginCode('community-demo')).toBe('')
  })
})

describe('导入后默认关 + 启停联动', () => {
  it('导入成功后立即关闭，且代码已落盘', async () => {
    const bridge = {
      installPlugin: vi.fn(() => true),
      uninstallPlugin: vi.fn(() => true),
      toggle: vi.fn(),
    }
    const runtime = { value: [{ manifest: MANIFEST, enabled: true }] as any[] }
    const togglePlugin = vi.fn()
    const m = usePmLocal(bridge as any, runtime as any, togglePlugin)
    const ok = await m.importFile(file(`/* @hf-plugin ${JSON.stringify(MANIFEST)} */\nwindow.HF.log('hi')`))
    expect(ok).toBe(true)
    expect(bridge.installPlugin).toHaveBeenCalledWith(MANIFEST)
    expect(bridge.toggle).toHaveBeenCalledWith('community-demo')
    expect(loadPluginCode('community-demo')).toBe("window.HF.log('hi')")
    expect(m.importMessage.value).toContain('默认关闭')
    __resetRuntimeManager()
  })

  it('格式错误不安装，给出明确提示', async () => {
    const bridge = { installPlugin: vi.fn(), uninstallPlugin: vi.fn(), toggle: vi.fn() }
    const m = usePmLocal(bridge as any, { value: [] } as any, vi.fn())
    expect(await m.importFile(file('console.log(1)'))).toBe(false)
    expect(bridge.installPlugin).not.toHaveBeenCalled()
    expect(m.importMessage.value).toContain('缺少')
  })
})
