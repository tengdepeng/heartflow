import { describe, it, expect, vi } from 'vitest'
import { useSettingsConfigBackup } from '../use-settings-config-backup'

function makeDeps(exportResult: string | null, importResult: { fileName: string } | null) {
  return {
    exportConfig: vi.fn(async () => exportResult),
    importConfig: vi.fn(async () => importResult),
  }
}

describe('useSettingsConfigBackup · 配置导出导入', () => {
  it('初始态为空、非 busy', () => {
    const u = useSettingsConfigBackup(makeDeps('/x/cfg.json', null))
    expect(u.cfgLoading.value).toBeNull()
    expect(u.cfgMsg.value).toBe('')
    expect(u.cfgMsgType.value).toBe('ok')
  })

  it('导出成功只显示文件名，结束清 busy', async () => {
    const u = useSettingsConfigBackup(makeDeps('/tmp/heartflow-config.json', null))
    await u.cfgExport()
    expect(u.cfgMsg.value).toBe('已导出 → heartflow-config.json')
    expect(u.cfgMsgType.value).toBe('ok')
    expect(u.cfgLoading.value).toBeNull()
  })

  it('导出未选路径报 err', async () => {
    const u = useSettingsConfigBackup(makeDeps(null, null))
    await u.cfgExport()
    expect(u.cfgMsg.value).toBe('未选择保存路径')
    expect(u.cfgMsgType.value).toBe('err')
    expect(u.cfgLoading.value).toBeNull()
  })

  it('导出异常显示错误信息', async () => {
    const deps = makeDeps(null, null)
    deps.exportConfig.mockRejectedValueOnce(new Error('磁盘不可写'))
    const u = useSettingsConfigBackup(deps)
    await u.cfgExport()
    expect(u.cfgMsg.value).toBe('导出失败: 磁盘不可写')
    expect(u.cfgMsgType.value).toBe('err')
    expect(u.cfgLoading.value).toBeNull()
  })

  it('导入成功提示刷新后生效', async () => {
    const u = useSettingsConfigBackup(makeDeps(null, { fileName: 'backup.json' }))
    await u.cfgImport()
    expect(u.cfgMsg.value).toBe('已导入 backup.json（刷新页面后配置生效）')
    expect(u.cfgMsgType.value).toBe('ok')
    expect(u.cfgLoading.value).toBeNull()
  })

  it('导入未选文件报 err', async () => {
    const u = useSettingsConfigBackup(makeDeps(null, null))
    await u.cfgImport()
    expect(u.cfgMsg.value).toBe('未选择文件')
    expect(u.cfgMsgType.value).toBe('err')
    expect(u.cfgLoading.value).toBeNull()
  })

  it('导入异常显示错误信息', async () => {
    const deps = makeDeps(null, null)
    deps.importConfig.mockRejectedValueOnce(new Error('格式错误'))
    const u = useSettingsConfigBackup(deps)
    await u.cfgImport()
    expect(u.cfgMsg.value).toBe('导入失败: 格式错误')
    expect(u.cfgMsgType.value).toBe('err')
    expect(u.cfgLoading.value).toBeNull()
  })

  it('每次操作先清空上一条消息', async () => {
    const deps = makeDeps('/x/cfg.json', null)
    const seen: string[] = []
    const u = useSettingsConfigBackup(deps)
    await u.cfgExport()
    seen.push(u.cfgMsg.value)
    deps.exportConfig.mockImplementationOnce(async () => null)
    await u.cfgExport()
    seen.push(u.cfgMsg.value)
    expect(seen).toEqual(['已导出 → cfg.json', '未选择保存路径'])
  })
})
