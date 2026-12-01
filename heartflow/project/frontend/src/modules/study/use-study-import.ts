// Study.vue 备份导入逻辑簇：从视图抽出，功能守恒（H18 域选择批量导入，默认全选）
import { ref } from 'vue'
import { restoreFromBackup } from '../../composables/useDataBackup'
import type { ImportDomains } from '../../engine/data-port'

const DEFAULT_IMPORT_DOMAINS: Record<string, boolean> = {
  sessions: true, crystals: true, notes: true, emotions: true,
  anchors: true, goals: true, relations: true, ledger: true,
  carriers: true, constitution: true,
}

export function useStudyImport() {
  const importDomains = ref<Record<string, boolean>>({ ...DEFAULT_IMPORT_DOMAINS })
  const importOpen = ref(false)
  const importResult = ref('')

  const toggleAllDomains = (v: boolean) => {
    Object.keys(importDomains.value).forEach(k => { importDomains.value[k] = v })
  }

  const runImport = async () => {
    const domains: ImportDomains = {}
    for (const [k, v] of Object.entries(importDomains.value)) {
      if (!v) domains[k as keyof ImportDomains] = false
    }
    try {
      const result = await restoreFromBackup(Object.keys(domains).length > 0 ? domains : undefined)
      if (result) {
        const e = result.counts
        const parts = Object.entries(e).filter(([, v]) => v > 0).map(([k, v]) => `${k}=${v}`)
        importResult.value = `✅ 导入成功：${result.fileName} (${parts.join(', ') || '0条'})`
      } else {
        importResult.value = '用户取消'
      }
    } catch (err: any) {
      importResult.value = `❌ 导入失败：${err.message || err}`
    }
    importOpen.value = false
  }

  return { importDomains, importOpen, importResult, toggleAllDomains, runImport }
}
