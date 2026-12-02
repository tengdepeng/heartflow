import { ref } from 'vue'
import { showToast } from '../toast'
import {
  getNeutralityCoverageReport, getUserNeutralityExtensions,
  addNeutralityExtension, removeNeutralityExtension, setNeutralityFlagThreshold,
} from './neutrality-checker'

export type NeutralCatKey = 'forbidden' | 'comparative' | 'personification'

/** C2-EXT · 中性检测词表本地扩展（零外网 / 本地 KV） */
export function useNeutralExt() {
  const neutralCategories: { key: NeutralCatKey; label: string; hint: string; placeholder: string }[] = [
    { key: 'forbidden', label: '评价性 / 指令性', hint: '添加短语，命中即提示（如「务必」「赶紧」）', placeholder: '输入本地评价性短语…' },
    { key: 'comparative', label: '比较性（正则）', hint: '添加正则表达式 source，匹配比较性表达', placeholder: '输入正则，如 比.*强' },
    { key: 'personification', label: '拟人化（正则）', hint: '添加正则表达式 source，匹配拟人化人称', placeholder: '输入正则，如 它希望' },
  ]
  const extInput = ref<Record<NeutralCatKey, string>>({ forbidden: '', comparative: '', personification: '' })
  function buildExtList(): Record<NeutralCatKey, string[]> {
    const ext = getUserNeutralityExtensions()
    return { forbidden: ext.forbidden, comparative: ext.comparative, personification: ext.personification }
  }
  const extList = ref<Record<NeutralCatKey, string[]>>(buildExtList())
  const coverage = ref(getNeutralityCoverageReport())
  function refreshNeutralExt(): void {
    extList.value = buildExtList()
    coverage.value = getNeutralityCoverageReport()
  }
  function addExt(key: NeutralCatKey): void {
    const v = extInput.value[key].trim()
    if (!v) return
    addNeutralityExtension(key, v)
    extInput.value[key] = ''
    refreshNeutralExt()
    showToast('已添加本地词', 'success')
  }
  function removeExt(key: NeutralCatKey, value: string): void {
    removeNeutralityExtension(key, value)
    refreshNeutralExt()
  }
  function onThresholdChange(e: Event): void {
    const n = Number((e.target as HTMLInputElement).value)
    setNeutralityFlagThreshold(n)
    refreshNeutralExt()
  }

  return { neutralCategories, extInput, extList, coverage, addExt, removeExt, onThresholdChange }
}
