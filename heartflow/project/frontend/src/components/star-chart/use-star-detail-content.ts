// 逐星详情内容：中文释义 / 传说 / 西文描述 / 西文传说 / 星官传说。
// 分片按需加载：开关开启或切换宿时只取当前宿；并发竞态以最后一次为准。
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { starMythOf, xingguanMythOf } from '../../modules/civilization/xingguan-myth'
import type { XingguanStar } from '../../modules/civilization/xingguan-stars'
import { splitLiteralSegs } from './starchart-geometry'

type TStarDescModule = typeof import('../../modules/civilization/xingguan-star-desc')
type TStarHygModule = typeof import('../../modules/civilization/xingguan-star-hyg')

export interface IStarDetailDeps {
  showStarDesc: Ref<boolean>
  showHygDesc: Ref<boolean>
  showXgMyth: Ref<boolean>
  selectedStarKey: ComputedRef<string | null>
  selectedMansion: ComputedRef<string | null>
  selectedDetail: ComputedRef<{ name: string; source: unknown } | null>
  loadDescModule?: () => Promise<TStarDescModule>
  loadHygModule?: () => Promise<TStarHygModule>
}

export function useStarDetailContent(deps: IStarDetailDeps) {
  const descModule = ref<TStarDescModule | null>(null)
  const descLoading = ref(false)
  const hygModule = ref<TStarHygModule | null>(null)
  const hygLoading = ref(false)

  /**
   * 释义分片按需加载：开关开启 / 切换宿时只取当前宿。
   * 同一宿重复切换不重复解析；并发竞态以最后一次为准，避免旧的 finally 提前清掉 loading。
   */
  let descLoadSeq = 0
  watch(
    [deps.showStarDesc, deps.selectedMansion],
    async ([on, mansion]) => {
      if (!on) return
      const seq = ++descLoadSeq
      descLoading.value = true
      try {
        let mod = descModule.value
        if (!mod) {
          mod = await (deps.loadDescModule
            ? deps.loadDescModule()
            : import('../../modules/civilization/xingguan-star-desc'))
          descModule.value = mod
        }
        if (mansion && !mod.isDescLoaded(mansion)) {
          await mod.ensureDescLoaded(mansion)
        }
      } finally {
        if (seq === descLoadSeq) descLoading.value = false
      }
    },
    { immediate: true },
  )

  /** 西文视角分片按需加载（与释义同口径，独立竞态序号） */
  let hygLoadSeq = 0
  watch(
    [deps.showHygDesc, deps.selectedMansion],
    async ([on, mansion]) => {
      if (!on) return
      const seq = ++hygLoadSeq
      hygLoading.value = true
      try {
        let mod = hygModule.value
        if (!mod) {
          mod = await (deps.loadHygModule
            ? deps.loadHygModule()
            : import('../../modules/civilization/xingguan-star-hyg'))
          hygModule.value = mod
        }
        if (mansion && !mod.isHygLoaded(mansion)) {
          await mod.ensureHygLoaded(mansion)
        }
      } finally {
        if (seq === hygLoadSeq) hygLoading.value = false
      }
    },
    { immediate: true },
  )

  /** 详情：逐星中文释义（弹性条款，默认关闭） */
  const selectedDescLines = computed<string[]>(() => {
    if (!deps.showStarDesc.value || !descModule.value || !deps.selectedStarKey.value) return []
    return splitLiteralSegs(descModule.value.starDescOf(deps.selectedStarKey.value))
  })

  /** 详情：逐星传说（弹性条款，与释义同一开关；仅 10 颗星有） */
  const selectedMythLines = computed<string[]>(() => {
    if (!deps.showStarDesc.value || !deps.selectedStarKey.value) return []
    return splitLiteralSegs(starMythOf(deps.selectedStarKey.value))
  })

  /** 详情：西文描述（弹性条款，默认关闭；601 / 3151 颗星有） */
  const selectedHygLines = computed<string[]>(() => {
    if (!deps.showHygDesc.value || !hygModule.value || !deps.selectedStarKey.value) return []
    return splitLiteralSegs(hygModule.value.hygDescOf(deps.selectedStarKey.value))
  })

  /** 详情：西文传说（仅 16 颗星有，随西文开关一起呈现） */
  const selectedHygMythLines = computed<string[]>(() => {
    if (!deps.showHygDesc.value || !hygModule.value || !deps.selectedStarKey.value) return []
    return splitLiteralSegs(hygModule.value.hygMythOf(deps.selectedStarKey.value))
  })

  /**
   * 星官传说（弹性条款 · 默认关闭，零行为变化）：
   * 仅在星官模式（非逐星）生效 —— 传说挂在星官名上，逐星层走 starMythOf。
   */
  const selectedXgMythLines = computed<string[]>(() => {
    if (!deps.showXgMyth.value || !deps.selectedDetail.value) return []
    const src = deps.selectedDetail.value.source as Partial<XingguanStar> | undefined
    if (typeof src?.xg === 'number') return [] // 逐星层不适用
    return splitLiteralSegs(xingguanMythOf(deps.selectedDetail.value.name))
  })

  return {
    descModule,
    descLoading,
    hygModule,
    hygLoading,
    selectedDescLines,
    selectedMythLines,
    selectedHygLines,
    selectedHygMythLines,
    selectedXgMythLines,
  }
}
