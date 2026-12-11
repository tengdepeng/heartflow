// 设置页独立面板折叠状态：一个 KV 字典按面板 id 记住开合，默认收起。
// 宪法第2条：可关（收起不是删除）、持久化、零强制；只存 UI 状态，不动任何功能开关。
// 与 Settings.vue 里已有的 sub-group 折叠互不干扰（那套是组件内响应式，不落盘）。
import { ref, type Ref } from 'vue'
import { getKV, setKV } from '../../engine/storage/kv'

const FOLDS_KEY = 'ui:settings-panel-folds'

function readFolds(): Record<string, boolean> {
  const raw = getKV<Record<string, boolean>>(FOLDS_KEY, {})
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

/**
 * @param id 面板唯一标识（如 'almanac-display'）
 * @returns collapsed 为 true 表示收起；toggleFold 写 KV 持久化
 */
export function useSettingsPanelFold(id: string): { collapsed: Ref<boolean>; toggleFold: () => void } {
  const collapsed = ref(readFolds()[id] !== false)

  function toggleFold(): void {
    const next = !collapsed.value
    collapsed.value = next
    setKV(FOLDS_KEY, { ...readFolds(), [id]: next })
  }

  return { collapsed, toggleFold }
}
