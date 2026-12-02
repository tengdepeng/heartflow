// 可视化图表数据层：dev 空态兜底 + 数值字段集合/同步，从 VisualChartPanel.vue 原样搬移。
import { computed, onMounted, ref, watch } from 'vue'
import type { SevenDimensionDataItem } from '../../modules/visualization/dimension-mapping/seven-dimensions'

export function useVisualChartData(items: () => SevenDimensionDataItem[]) {
  // ---- 开发模式空态兜底：当真实数据源为空时，自动 fetch sample.json 让 VCP 可见 ----
  // 仅 import.meta.env.DEV 时启用，生产构建会被 tree-shake 掉
  const devFallbackItems = ref<SevenDimensionDataItem[]>([])
  const devFetched = ref(false)
  async function tryDevFallback(): Promise<void> {
    if (!import.meta.env.DEV) return
    if (items().length > 0) return          // 有真实数据就不兜底
    if (devFetched.value) return            // 已 fetch 过就不重复请求
    devFetched.value = true
    try {
      const res = await fetch('/data/sample.json')
      if (res.ok) {
        const data = await res.json() as SevenDimensionDataItem[]
        if (Array.isArray(data) && data.length > 0) devFallbackItems.value = data
      }
    } catch {
      // fetch 失败静默忽略，空态引导依然可见
    }
  }
  const resolvedItems = computed<SevenDimensionDataItem[]>(() => {
    if (items().length > 0) return items()
    return devFallbackItems.value
  })
  onMounted(tryDevFallback)
  watch(() => items().length, tryDevFallback)

  // ---- 可用数值字段 ----
  const fields = computed<string[]>(() => {
    const set = new Set<string>()
    for (const it of resolvedItems.value) for (const k of Object.keys(it.values)) set.add(k)
    return [...set]
  })
  const field = ref<string>('')

  // 默认取 fields 第一个；items 变化（换主题）时同步
  function syncField(): void {
    if (!fields.value.includes(field.value)) field.value = fields.value[0] ?? ''
  }
  syncField()
  // 主题/数据源切换后 items.values 键集合变化时，自动把 field 同步到新集合的第一个
  watch(fields, syncField)

  const isEmpty = computed(() => resolvedItems.value.length === 0 || fields.value.length === 0)

  return { devFallbackItems, items: resolvedItems, fields, field, isEmpty, tryDevFallback }
}
