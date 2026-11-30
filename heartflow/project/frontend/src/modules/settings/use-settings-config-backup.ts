import { ref } from 'vue'

export interface IConfigBackupDeps {
  exportConfig: () => Promise<string | null>
  importConfig: () => Promise<{ fileName: string } | null>
}

export function useSettingsConfigBackup(deps: IConfigBackupDeps) {
  const cfgLoading = ref<'export' | 'import' | null>(null)
  const cfgMsg = ref('')
  const cfgMsgType = ref<'ok' | 'err'>('ok')

  async function cfgExport() {
    cfgLoading.value = 'export'; cfgMsg.value = ''
    try {
      const path = await deps.exportConfig()
      if (path) { cfgMsg.value = `已导出 → ${path.split(/[/\\]/).pop()}`; cfgMsgType.value = 'ok' }
      else { cfgMsg.value = '未选择保存路径'; cfgMsgType.value = 'err' }
    } catch (e: any) { cfgMsg.value = `导出失败: ${e?.message || e}`; cfgMsgType.value = 'err' }
    finally { cfgLoading.value = null }
  }

  async function cfgImport() {
    cfgLoading.value = 'import'; cfgMsg.value = ''
    try {
      const res = await deps.importConfig()
      if (res) { cfgMsg.value = `已导入 ${res.fileName}（刷新页面后配置生效）`; cfgMsgType.value = 'ok' }
      else { cfgMsg.value = '未选择文件'; cfgMsgType.value = 'err' }
    } catch (e: any) { cfgMsg.value = `导入失败: ${e?.message || e}`; cfgMsgType.value = 'err' }
    finally { cfgLoading.value = null }
  }

  return { cfgLoading, cfgMsg, cfgMsgType, cfgExport, cfgImport }
}
