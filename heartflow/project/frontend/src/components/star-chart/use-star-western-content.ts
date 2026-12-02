// 西方星座档案（弹性条款 · 默认关闭）：列表派生 + 展开项正文。
import { computed, type Ref } from 'vue'
import { WESTERN_CONST_CONTENT } from '../../modules/civilization/western-constellation-content'
import { archiveLinesOf, constellationArchiveOf } from './starchart-geometry'

export interface IStarWesternDeps {
  showWesternContent: Ref<boolean>
  selectedConstKey: Ref<number | null>
}

export function useStarWesternContent(deps: IStarWesternDeps) {
  const westernContentItems = computed(() => constellationArchiveOf(deps.showWesternContent.value))

  /** 展开项：简介（纯天文） */
  const selectedConstInfoLines = computed<string[]>(() =>
    archiveLinesOf(westernContentItems.value, deps.selectedConstKey.value, 'info'),
  )
  /** 展开项：神话（希腊罗马神话叙事） */
  const selectedConstMythLines = computed<string[]>(() =>
    archiveLinesOf(westernContentItems.value, deps.selectedConstKey.value, 'myth'),
  )
  /** 源表「无神话」占位符已归一化为 ''，无内容时给兜底文案 */
  const selectedConstHasMyth = computed<boolean>(() => selectedConstMythLines.value.length > 0)

  return {
    WESTERN_CONST_CONTENT,
    westernContentItems,
    selectedConstInfoLines,
    selectedConstMythLines,
    selectedConstHasMyth,
  }
}
