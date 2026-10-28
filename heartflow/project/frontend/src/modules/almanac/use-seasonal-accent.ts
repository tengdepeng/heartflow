// ============================================================
// 岁时阁 · 房间级强调色轴（超级自定义 · 单一真源）
//
// 背景：中式主色此前散落三处且互不同步 ——
//   ① SeasonalRituals.vue 读 hf:almanac:trad-palette / trad-on（只喂给背景色，从未落到 DOM）
//   ② AlmanacCalendar.vue 自行读写同一批键（读/写分离 ⇒ 切包要刷新）
//   ③ 全局 --accent 恒为紫 ⇒ 「背景暖红 + 正文紫」的视觉分裂
//   本模块把三者收敛为一处：组件只读这里，设置页只写这里。
//
// 设计要点（沿用 use-almanac-prefs.ts 的组件级门控范式）：
//   ① 单一真源 —— 模块级 ref，房间与设置面板共用同一份状态；
//   ② 即时生效 —— 设置页切换后已打开的房间无需刷新即响应；
//   ③ 持久化   —— 落 KV（沿用既有键，不新增第二事实源）；
//   ④ fail-soft —— 存储不可用/值被写脏时回退默认，绝不抛错；
//   ⑤ 零强制   —— 中式氛围关闭时**不注入任何变量**（返回空对象），
//                  CSS 自动回落全局 --accent（紫），零残留。
//
// ★ 注入的是「数据属性」而非最终变量 —— 见 assets/seasonal-room.css 顶部说明。
//   内联样式优先级恒胜样式表规则，若直接注入 --sr-accent，浅底覆盖块会被压死；
//   故这里只注 --sr-*-deep / --sr-*-light，真正的取值交给 CSS 的 [data-bg="light"]。
// ============================================================

import { computed, ref, type Ref } from 'vue'
import { getKV, setKV } from '../../engine/storage/kv'
import { seasonalThemeOf, type TSeason } from './seasonal-theme'
import { contrastRatio, ensureContrast, hexToTriplet } from '../theme/accent-contrast'

/** KV 键：沿用既有键（与 SeasonalRituals / AlmanacCalendar 同一事实源） */
export const SEASONAL_TRAD_ON_KEY = 'hf:almanac:trad-on'
export const SEASONAL_PALETTE_KEY = 'hf:almanac:trad-palette'

/** 四包 + 随节气 */
export type TSeasonalPalette = 'vermilion' | 'jade' | 'gold' | 'moon' | 'season'

/** 四包主色（与 seasonal-mood.ts 的 PALETTE_ACCENT 同值，避免双重事实源） */
const PALETTE_HEX: Record<Exclude<TSeasonalPalette, 'season'>, string> = {
  vermilion: '#c5402e', // 朱砂墨韵
  jade: '#6e9c8e', // 青绿山水
  gold: '#b07a3c', // 金碧辉煌
  moon: '#5c84a0', // 月白清风
}

/** 四季主色（与 seasonal-theme.ts 的 SEASON_ACCENT 同值） */
const SEASON_HEX: Record<TSeason, string> = {
  spring: '#6e9c8e', // 竹青
  summer: '#c9563c', // 石榴红
  autumn: '#b07a3c', // 赭金
  winter: '#5c84a0', // 靛青
}

/** 包 / 季显示名（设置面板与色卡共用） */
const PALETTE_LABEL: Record<TSeasonalPalette, string> = {
  vermilion: '朱砂墨韵',
  jade: '青绿山水',
  gold: '金碧辉煌',
  moon: '月白清风',
  season: '随节气',
}

/** 参考面：与方案/原型的 WCAG 实测口径保持一致 */
const BG_DEEP = '#1a1612'
const BG_LIGHT = '#f7f6f2'
/** 房间浅底真实卡片底色（实测约 rgb(240,227,222)）。BG_LIGHT(#f7f6f2) 比它偏亮约 7%，
 *  直接拿对 BG_LIGHT 推出的文字色压真实卡片会跌破 4.5。故文字通道另用此基准推导。 */
const CARD_BG_LIGHT = '#f0e8e0'
/** 目标对比度：4.6（AA 4.5 之上留 0.1 余量，吸收混色取整误差） */
const CONTRAST_TARGET = 4.6

/** 读取持久化值；存储不可用或值非法时回退默认（保持现状） */
function readTradOn(): boolean {
  try {
    const v = getKV<boolean>(SEASONAL_TRAD_ON_KEY, true)
    return typeof v === 'boolean' ? v : true
  } catch {
    return true
  }
}

function readPalette(): TSeasonalPalette {
  try {
    const v = getKV<string>(SEASONAL_PALETTE_KEY, 'vermilion')
    return v in PALETTE_HEX || v === 'season' ? (v as TSeasonalPalette) : 'vermilion'
  } catch {
    return 'vermilion'
  }
}

/** 模块级共享状态：房间与设置面板共用同一 ref（跨组件即时同步） */
const tradOn = ref<boolean>(readTradOn())
const palette = ref<TSeasonalPalette>(readPalette())

// 跨标签页同步：别处改了 KV 会触发 storage 事件，这里重读即可（与视图里原有的
// syncTradState 行为一致）。放在模块级 ⇒ 消费者无需各自监听，也不会漏同步。
if (typeof window !== 'undefined') {
  window.addEventListener('storage', () => {
    tradOn.value = readTradOn()
    palette.value = readPalette()
  })
}

/** 注入到房间根元素的 CSS 数据属性 */
export type TSeasonalAccentVars = Record<string, string>

export interface ISeasonalContrast {
  /** 深底文字通道实测对比度 */
  deep: number
  /** 浅底文字通道实测对比度 */
  light: number
  /** 是否双向达标 */
  pass: boolean
}

export interface ISeasonalAccent {
  /** 中式氛围总开关（响应式） */
  tradOn: Ref<boolean>
  /** 当前调色板键（响应式） */
  palette: Ref<TSeasonalPalette>
  /** 当前主色 hex（随节气时按真实节气定季） */
  accentHex: Ref<string>
  /** 当前主色 RGB 通道串（"197, 64, 46"，供 rgba() 组合） */
  accentRgb: Ref<string>
  /** 调色板显示名 */
  paletteLabel: Ref<string>
  /** 绑定到房间根元素 :style 的数据属性（关闭时为空对象 ⇒ 回落紫） */
  accentVars: Ref<TSeasonalAccentVars>
  /** 当前文字通道的 WCAG 实测值（供设置面板 / 自检展示） */
  contrast: Ref<ISeasonalContrast>
  /** 设置中式氛围总开关并持久化 */
  setTraditional: (v: boolean) => void
  /** 设置调色板并持久化 */
  setPalette: (v: TSeasonalPalette) => void
}

/**
 * 取岁时阁强调色轴（响应式）。
 * 用法：在房间根元素 `:style="accentVars"` 并挂 class `room-seasonal`。
 */
export function useSeasonalAccent(): ISeasonalAccent {
  /** 当前基准主色：固定包直接取；随节气则按真实节气定季 */
  const baseHex = computed<string>(() => {
    if (palette.value === 'season') return SEASON_HEX[seasonalThemeOf(new Date()).season]
    return PALETTE_HEX[palette.value as Exclude<TSeasonalPalette, 'season'>]
  })

  // 显式标注 getter 返回类型：避免 `{}` 与完整对象的联合被推断成
  //「所有键可选且可能为 undefined」，从而与 Record<string,string> 冲突（TS2769）
  const accentVars = computed<TSeasonalAccentVars>((): TSeasonalAccentVars => {
    // 关闭中式氛围 → 不注入任何变量，CSS 回落全局紫（零强制、零残留）
    if (!tradOn.value) return {}
    const base = baseHex.value
    // 深底：边框/底纹用原色；文字通道向白提亮到阈值
    const textDeep = ensureContrast(base, BG_DEEP, CONTRAST_TARGET)
    // 浅底：两者都向黑压深到阈值（基准 BG_LIGHT 为纯白面）
    const light = ensureContrast(base, BG_LIGHT, CONTRAST_TARGET)
    // 浅底文字通道：用「真实卡片底色」基准再推导一次，补偿 BG_LIGHT 偏亮导致的跌落
    // （注入的是普通 hex，getComputedStyle 稳定；不影响边框/底纹用的 --sr-accent-light）
    const textLightCard = ensureContrast(base, CARD_BG_LIGHT, CONTRAST_TARGET)
    return {
      '--sr-accent-deep': base,
      '--sr-accent-light': light,
      '--sr-accent-rgb-deep': hexToTriplet(base),
      '--sr-accent-rgb-light': hexToTriplet(light),
      '--sr-accent-text-deep': textDeep,
      '--sr-accent-text-light': light,
      '--sr-accent-text-rgb-deep': hexToTriplet(textDeep),
      '--sr-accent-text-rgb-light': hexToTriplet(light),
      '--sr-accent-text-light-card': textLightCard,
      '--sr-accent-text-rgb-light-card': hexToTriplet(textLightCard),
    }
  })

  const contrast = computed<ISeasonalContrast>(() => {
    const vars = accentVars.value
    // 未注入（关闭态）时按全局紫回落，此处不做判定
    const deep = vars['--sr-accent-text-deep']
    const light = vars['--sr-accent-text-light-card']
    if (!deep || !light) return { deep: 0, light: 0, pass: false }
    const d = contrastRatio(deep, BG_DEEP)
    const l = contrastRatio(light, CARD_BG_LIGHT)
    return { deep: d, light: l, pass: d >= CONTRAST_TARGET && l >= CONTRAST_TARGET }
  })

  const paletteLabel = computed<string>(() => PALETTE_LABEL[palette.value])

  const setTraditional = (v: boolean): void => {
    tradOn.value = v
    try {
      setKV(SEASONAL_TRAD_ON_KEY, v)
    } catch {
      // 落盘失败时保持内存态生效，不阻断 UI
    }
  }

  const setPalette = (v: TSeasonalPalette): void => {
    palette.value = v
    // 选包即视为启用中式氛围（与既有交互一致）
    if (!tradOn.value) setTraditional(true)
    try {
      setKV(SEASONAL_PALETTE_KEY, v)
    } catch {
      // 同上
    }
  }

  /** 主色 RGB 通道串（由同一基准色推导，杜绝第二处色值来源） */
  const accentRgb = computed<string>(() => hexToTriplet(baseHex.value))

  return {
    tradOn,
    palette,
    accentHex: baseHex,
    accentRgb,
    paletteLabel,
    accentVars,
    contrast,
    setTraditional,
    setPalette,
  }
}
