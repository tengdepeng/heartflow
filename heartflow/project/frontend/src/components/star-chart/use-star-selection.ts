// 点选与详情派生：选中身份、星官/逐星详情字段。
import { computed, ref, type ComputedRef } from 'vue'
import { westernName, type XingguanStar } from '../../modules/civilization/xingguan-stars'
import { starIdentityOf } from './starchart-geometry'

/** 星点最小契约：泛型保留调用方传入的完整类型，避免 source / desc 在边界被擦除 */
interface TDisplayStar {
  name: string
  mansion: string | number
  source: unknown
  altitude: number
  azimuth: number
  angularDist: number
  desc?: string
}

export function useStarSelection<T extends TDisplayStar>(displayStars: () => T[]) {
  const selected = ref<string | null>(null)
  const selectedDetail = computed(() =>
    selected.value ? displayStars().find((s) => starIdentityOf(s) === selected.value) ?? null : null,
  )

  /** 详情：宿名（313 星官与逐星均为中文宿名） */
  const selectedMansionLabel = computed(() => {
    const m = selectedDetail.value?.mansion
    return m === undefined ? '' : String(m)
  })
  /** 详情：西文名（仅逐星有 proper/bayer/con） */
  const selectedWestern = computed(() => {
    const s = selectedDetail.value?.source as Partial<XingguanStar> | undefined
    if (!s || !('proper' in s)) return ''
    return westernName(s as XingguanStar)
  })
  /** 详情：星等（仅逐星有） */
  const selectedMag = computed<number | null>(() => {
    const s = selectedDetail.value?.source as Partial<XingguanStar> | undefined
    return typeof s?.mag === 'number' ? s.mag : null
  })

  /**
   * 当前选中逐星的身份键「名|星官ID」（与释义/西文/传说三张表的键同源）。
   * 星官模式下 source 无 xg（只有 mansion），返回 null ⇒ 逐星专属内容不渲染。
   */
  const selectedStarKey = computed<string | null>(() => {
    const s = selectedDetail.value
    const src = s?.source as Partial<XingguanStar> | undefined
    if (!s || typeof src?.xg !== 'number') return null
    return `${s.name}|${src.xg}`
  })
  /** 当前选中星所属宿（星官模式无 mansion ⇒ null） */
  const selectedMansion = computed<string | null>(() => {
    const s = selectedDetail.value?.source as Partial<XingguanStar> | undefined
    return typeof s?.mansion === 'string' ? s.mansion : null
  })

  function pick(s: { name: string; mansion: string | number; source?: unknown }) {
    const id = starIdentityOf(s)
    selected.value = selected.value === id ? null : id
  }
  /** 关闭详情 */
  function closeDetail() {
    selected.value = null
  }

  return {
    selected,
    selectedDetail,
    selectedMansionLabel,
    selectedWestern,
    selectedMag,
    selectedStarKey,
    selectedMansion,
    pick,
    closeDetail,
  } as {
    selected: typeof selected
    selectedDetail: ComputedRef<T | null>
    selectedMansionLabel: ComputedRef<string>
    selectedWestern: ComputedRef<string>
    selectedMag: ComputedRef<number | null>
    selectedStarKey: ComputedRef<string | null>
    selectedMansion: ComputedRef<string | null>
    pick: typeof pick
    closeDetail: typeof closeDetail
  }
}
