// 材质工坊 · 风格包创建/激活/导入导出簇
// 纯 bridge 注入；FileReader 回路保留在此（只读本地文件、零网络）。
import { reactive, ref } from 'vue'
import { importStylePack } from '../style'

/** activeId 由调用方从 reactive style bridge 解构传入（已解包为 string | undefined） */
export function useMwPack(style: any, activeId: string | undefined) {
  const createForm = reactive({
    name: '',
    color: '#b8a080',
    mode: 'dark' as 'dark' | 'light',
  })

  function handleCreatePack() {
    const name = createForm.name.trim()
    const color = createForm.color
    if (!name || !color) return
    style.createFromBaseColor(name, color, createForm.mode)
    createForm.name = ''
    createForm.color = '#b8a080'
    createForm.mode = 'dark'
  }

  function handleActivatePack(id: string) {
    style.activate(id)
  }

  const fileInputRef = ref<HTMLInputElement | null>(null)
  const importMessage = ref('')
  const importMessageType = ref<'success' | 'error'>('success')

  function handleExportPack() {
    style.exportPack(activeId)
  }

  function handleImportPack(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const share = importStylePack(text)
      if (share) {
        style.importPack(share)
        importMessage.value = `风格包「${share.name}」已导入并激活`
        importMessageType.value = 'success'
      } else {
        importMessage.value = '导入失败：无效的风格包文件'
        importMessageType.value = 'error'
      }
      // 重置 input 以便重复导入同一文件
      if (fileInputRef.value) fileInputRef.value.value = ''
    }
    reader.readAsText(file)
  }

  return {
    createForm, handleCreatePack, handleActivatePack,
    fileInputRef, importMessage, importMessageType, handleExportPack, handleImportPack,
  }
}
