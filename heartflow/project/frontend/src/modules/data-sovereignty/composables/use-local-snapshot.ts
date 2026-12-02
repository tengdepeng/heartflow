import { ref } from 'vue'
import { getLocalDateKey } from '../../../utils/time'
import {
  setTransportAdapter, createLocalSnapshotAdapter, exportSnapshot, importSnapshot,
} from '../../sync'

/** 本地快照（文件接续）：导出当前完整数据为本地文件，或导入另一设备的快照文件（纯本地零网络） */
export function useLocalSnapshot() {
  const localStatus = ref('')

  async function exportLocal() {
    localStatus.value = ''
    try {
      setTransportAdapter(createLocalSnapshotAdapter())
      const blob = await exportSnapshot()
      if (!blob) { localStatus.value = '导出失败：未配置传输通道'; return }
      const json = JSON.stringify(blob, null, 2)
      const file = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(file)
      const a = document.createElement('a')
      a.href = url
      a.download = `heartflow-continuation-${getLocalDateKey()}.json`
      a.click()
      URL.revokeObjectURL(url)
      localStatus.value = '已导出快照文件，请将其带到目标设备导入'
    } catch (e) {
      localStatus.value = '导出失败：' + (e instanceof Error ? e.message : String(e))
    }
  }
  async function importLocal(e: Event) {
    localStatus.value = ''
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const blob = JSON.parse(reader.result as string)
        setTransportAdapter(createLocalSnapshotAdapter())
        void importSnapshot(blob)
          .then((ok: boolean) => { localStatus.value = ok ? '已导入快照，本机数据已接续' : '导入失败：未配置传输通道' })
          .catch(() => { localStatus.value = '导入失败：传输过程异常' })
      } catch {
        localStatus.value = '导入失败：文件无效或已损坏'
      } finally {
        input.value = ''
      }
    }
    reader.onerror = () => { localStatus.value = '导入失败：文件读取失败'; input.value = '' }
    reader.readAsText(file)
  }

  return { localStatus, exportLocal, importLocal }
}
