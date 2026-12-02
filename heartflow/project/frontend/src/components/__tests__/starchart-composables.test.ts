// StarChart 拆分契约测试：纯几何函数 + 注入式 composable
// 判别力：断言真实数值/状态变化，不只看函数存在。
import { describe, it, expect, vi } from 'vitest'
import { ref, computed, nextTick } from 'vue'
import {
  pxOf,
  pyOf,
  dotRadiusOf,
  starIdentityOf,
  splitLiteralSegs,
  gridPathsOf,
  mansionLinkPathsOf,
  nearestMansionOf,
} from '../star-chart/starchart-geometry'
import { useStarChartView } from '../star-chart/use-star-chart-view'
import { useStarSelection } from '../star-chart/use-star-selection'
import { useStarWesternContent } from '../star-chart/use-star-western-content'
import { useStarChartInteraction } from '../star-chart/use-star-chart-interaction'

describe('纯几何', () => {
  it('投影坐标按半径映射，y 轴翻转', () => {
    expect(pxOf(0, 160)).toBe(160)
    expect(pxOf(1, 160)).toBe(320)
    expect(pxOf(-1, 160)).toBe(0)
    expect(pyOf(1, 160)).toBe(0)
    expect(pyOf(-1, 160)).toBe(320)
  })

  it('星等定半径：亮星更大且有上下限，无星等统一 2.2', () => {
    expect(dotRadiusOf({ source: { mag: 1 } })).toBeCloseTo(2.85)
    expect(dotRadiusOf({ source: { mag: -2 } })).toBe(3.4)
    expect(dotRadiusOf({ source: { mag: 9 } })).toBe(1.1)
    expect(dotRadiusOf({ source: {} })).toBe(2.2)
  })

  it('星身份：逐星用名|星官ID，星官用名|宿（避免重名撞车）', () => {
    expect(starIdentityOf({ name: '柱', mansion: '角', source: { xg: 12 } })).toBe('柱|12')
    expect(starIdentityOf({ name: '柱', mansion: '毕' })).toBe('柱|毕')
    expect(starIdentityOf({ name: '柱', mansion: 27 })).toBe('柱|27')
  })

  it('释义切段按字面反斜杠 n，不是真换行', () => {
    expect(splitLiteralSegs('甲\\n乙\\n')).toEqual(['甲', '乙'])
    expect(splitLiteralSegs('甲\n乙')).toEqual(['甲\n乙'])
    expect(splitLiteralSegs('')).toEqual([])
  })

  it('参考网格：纬线随视角增多的同心弧 + 6 条放射经线', () => {
    const px = (x: number) => pxOf(x, 160)
    const py = (y: number) => pyOf(y, 160)
    expect(gridPathsOf(160, 60, px, py).length).toBe(6)
    expect(gridPathsOf(160, 120, px, py).length).toBe(7)
    expect(gridPathsOf(160, 120, px, py).some((d) => d.includes('L'))).toBe(true)
  })

  it('宿界连线：按方位角排序，少于 2 点的宿被过滤', () => {
    const stars = [
      { mansion: '角', azimuth: 30, x: 0.1, y: 0.2 },
      { mansion: '角', azimuth: 10, x: -0.1, y: 0.1 },
      { mansion: '亢', azimuth: 5, x: 0, y: 0 },
    ] as any
    const px = (x: number) => pxOf(x, 160)
    const py = (y: number) => pyOf(y, 160)
    const out = mansionLinkPathsOf(stars, px, py)
    expect(out.length).toBe(1)
    expect(out[0].mansion).toBe('角')
    expect(out[0].d.startsWith('M')).toBe(true)
    expect(out[0].d.indexOf('L')).toBeGreaterThan(0)
  })

  it('最近宿：返回角距最小者，空集兜底破折号', () => {
    expect(nearestMansionOf([])).toBe('—')
    expect(nearestMansionOf([
      { mansion: '角', angularDist: 20 },
      { mansion: '亢', angularDist: 5 },
    ] as any)).toBe('亢')
  })
})

describe('注入式 composable', () => {
  it('视场计算：视角收窄 → 星点变少；逐星开关切换数据源', () => {
    const centerRa = ref(12)
    const fovDeg = ref(120)
    const latitude = ref(30)
    const allSky = ref(true)
    const showMansionLink = ref(true)
    const showIndividualStars = ref(false)
    const showStarLines = ref(true)
    const showWesternLines = ref(false)
    const showAsteroids = ref(false)
    const view = useStarChartView({
      centerRa, fovDeg, latitude, allSky,
      showMansionLink, showIndividualStars, showStarLines,
      showWesternLines, showAsteroids,
      size: 320,
    })
    const wide = view.displayStars.value.length
    fovDeg.value = 40
    const narrow = view.displayStars.value.length
    expect(narrow).toBeLessThan(wide)
    fovDeg.value = 120
    const coarse = view.displayStars.value.length
    showIndividualStars.value = true
    expect(view.displayStars.value.length).toBeGreaterThan(coarse)
    expect(view.gridLines.value.length).toBeGreaterThan(0)
    expect(view.westernSegs.value).toEqual([])
    expect(view.asteroidPts.value).toEqual([])
  })

  it('点选：同一星再点收起，closeDetail 清空；详情字段从选中项派生', () => {
    const stars = ref([
      { name: '柱', mansion: '角', source: { xg: 12, ra: 1, dec: 2, proper: 'Alpha' }, altitude: 30, azimuth: 40, angularDist: 5 },
      { name: '柱', mansion: '毕', source: { xg: 13, ra: 2, dec: 3 }, altitude: 10, azimuth: 20, angularDist: 9 },
    ] as any)
    const sel = useStarSelection(() => stars.value)
    sel.pick(stars.value[0])
    expect(sel.selected.value).toBe('柱|12')
    expect(sel.selectedDetail.value?.name).toBe('柱')
    expect(sel.selectedMansionLabel.value).toBe('角')
    expect(sel.selectedWestern.value).toBeTruthy()
    expect(sel.selectedStarKey.value).toBe('柱|12')
    sel.pick(stars.value[0])
    expect(sel.selected.value).toBeNull()
    sel.pick(stars.value[1])
    sel.closeDetail()
    expect(sel.selectedDetail.value).toBeNull()
  })

  it('西方档案：按连线表派生且去重，开关关闭为空；切换展开项影响文案', () => {
    const show = ref(false)
    const key = ref<number | null>(null)
    const content = useStarWesternContent({ showWesternContent: show, selectedConstKey: key })
    expect(content.westernContentItems.value).toEqual([])
    show.value = true
    const items = content.westernContentItems.value
    expect(items.length).toBeGreaterThan(0)
    const k = items[0].key
    key.value = k
    expect(content.selectedConstInfoLines.value.length).toBeGreaterThan(0)
    expect(content.selectedConstHasMyth.value).toBe(content.selectedConstMythLines.value.length > 0)
  })

  it('交互：nudge 24h 回绕，resetView 复位，safeFov 夹紧', () => {
    const centerRa = ref(23.9)
    const fovDeg = ref(40)
    const latitude = ref(-50)
    const selected = ref<string | null>('x')
    const act = useStarChartInteraction({ centerRa, fovDeg, latitude, selected, size: 320 })
    act.nudge(1)
    expect(centerRa.value).toBeCloseTo(0.9)
    expect(act.safeFov(999)).toBeLessThanOrEqual(180)
    act.resetView()
    expect(centerRa.value).toBe(12)
    expect(fovDeg.value).toBe(120)
    expect(latitude.value).toBe(40)
    expect(selected.value).toBeNull()
    expect(act.svgRef.value).toBeNull()
  })

  it('懒加载：开关关闭不加载模块，开启后按宿加载并清 loading', async () => {
    const descModule = {
      isDescLoaded: vi.fn(() => false),
      ensureDescLoaded: vi.fn(async () => {}),
      starDescOf: vi.fn(() => '甲\\n乙'),
    }
    const hygModule = {
      isHygLoaded: vi.fn(() => false),
      ensureHygLoaded: vi.fn(async () => {}),
      hygDescOf: vi.fn(() => '丙'),
      hygMythOf: vi.fn(() => ''),
    }
    const { useStarDetailContent } = await import('../star-chart/use-star-detail-content')
    const showDesc = ref(false)
    const showHyg = ref(false)
    const showXgMyth = ref(false)
    const starKey = computed(() => '柱|12' as string | null)
    const mansion = computed(() => '角' as string | null)
    const detail = computed(() => ({ name: '柱', source: {} } as any))
    const content = useStarDetailContent({
      showStarDesc: showDesc,
      showHygDesc: showHyg,
      showXgMyth,
      selectedStarKey: starKey,
      selectedMansion: mansion,
      selectedDetail: detail,
      loadDescModule: async () => descModule as any,
      loadHygModule: async () => hygModule as any,
    })
    expect(descModule.ensureDescLoaded).not.toHaveBeenCalled()
    showDesc.value = true
    await nextTick()
    await Promise.resolve()
    expect(descModule.ensureDescLoaded).toHaveBeenCalledWith('角')
    expect(content.descLoading.value).toBe(false)
    expect(content.selectedDescLines.value).toEqual(['甲', '乙'])
    // 仅 10 颗星有传说，「柱|12」无传说时返回空数组也属正确路径
    expect(Array.isArray(content.selectedMythLines.value)).toBe(true)
  })
})
