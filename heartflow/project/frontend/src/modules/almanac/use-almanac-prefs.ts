// ============================================================
// 今日历面 · 全局偏好（超级自定义）
//
// 背景：跨房联动的「今日七曜 / 值宿」卡片在多个房间各挂一份
//   （首页 / 根脉之庭 / 时间回廊 / 藏象阁 / 岁时阁 / 镜我）。
//   若各房自行加 checkbox，会散落成 N 个开关、彼此不同步，
//   与宪法第 2 条「超级自定义：开关可自定、默认开、可关、持久化、
//   零强制」的要求形成缺口。
//
// 设计要点（组件级门控，而非各房加开关）：
//  ① 单一真源 —— 模块级 ref，所有房间读同一份状态；
//  ② 即时生效 —— 设置页切换后，已打开的房间无需刷新即响应；
//  ③ 持久化   —— 落 KV（hf:almanac:day-card），刷新/重启后保持；
//  ④ 默认开   —— 保持现状（零行为变化），用户可随时关闭；
//  ⑤ 零强制   —— 关闭只是不显示，不改动任何其他行为。
// ============================================================

import { ref, type Ref } from 'vue'
import { getKV, setKV } from '../../engine/storage/kv'

/** KV 键：今日历面（跨房七曜 + 值宿）总开关 */
export const ALMANAC_DAY_CARD_KEY = 'hf:almanac:day-card'

/** 读取持久化值；存储不可用或被写脏时回退为「开」（保持现状） */
function readEnabled(): boolean {
  try {
    const v = getKV<boolean>(ALMANAC_DAY_CARD_KEY, true)
    return typeof v === 'boolean' ? v : true
  } catch {
    return true
  }
}

/** 模块级共享状态：所有消费者共用同一 ref（跨组件即时同步） */
const dayCardEnabled = ref<boolean>(readEnabled())

/**
 * 取「今日历面」总开关状态（响应式）。
 * 组件中直接解包使用即可：const enabled = useAlmanacDayCardEnabled()
 */
export function useAlmanacDayCardEnabled(): Ref<boolean> {
  return dayCardEnabled
}

/**
 * 设置「今日历面」总开关，并持久化。
 * @param v true = 显示（默认）；false = 所有房间隐藏
 */
export function setAlmanacDayCardEnabled(v: boolean): void {
  dayCardEnabled.value = v
  try {
    setKV(ALMANAC_DAY_CARD_KEY, v)
  } catch {
    // 落盘失败（如存储配额耗尽 / 隐私模式）时保持内存态生效，不阻断 UI
  }
}

// ------------------------------------------------------------
// 岁时阁 / 黄历各显示项开关（超级自定义 · 统一入口）
//
// 背景：这些开关原本散落在各自组件里（AlmanacCalendar / AlmanacGlossaryPanel /
//   SolarTermPanel 各自 ref(getKV(键)) + watch 写回），用户想关掉得逐个房间找，
//   且彼此不同步 —— 与宪法第2条「超级自定义：可自定、默认开、可关、持久化、
//   零强制」形成缺口。
//
// 本模块沿用上面 day-card 同一套设计（单一真源 + 模块级 ref + 落 KV），且
//   **键名与消费组件既有键完全一致** ⇒ 消费组件一行都不用改即可被中央面板接管。
//
// ⚠️ 生效时机（诚实说明，非缺陷）：消费组件是「挂载时读一次 KV」，不监听外部写入，
//   故此处改动后 **下一次进入对应房间（组件重新挂载）即生效**。待各房改为消费本
//   模块的共享 ref 后即可升级为即时生效（属后续专项，不在此批扩大范围）。
// ------------------------------------------------------------

/** 各显示项开关的 KV 键（必须与消费组件既有键一致） */
export const ALMANAC_DISPLAY_KEYS = {
  mansion: 'hf:almanac:mansion',
  texture: 'hf:almanac:trad-texture',
  seal: 'hf:almanac:trad-seal',
  gold: 'hf:almanac:trad-gold',
  glossary: 'hf:almanac:gloss-on',
  solarTerm: 'hf:almanac:term-on',
} as const

export type TAlmanacDisplayKey = keyof typeof ALMANAC_DISPLAY_KEYS

function readDisplayPref(key: string): boolean {
  try {
    const v = getKV<boolean>(key, true)
    return typeof v === 'boolean' ? v : true
  } catch {
    return true
  }
}

const displayMansion = ref(readDisplayPref(ALMANAC_DISPLAY_KEYS.mansion))
const displayTexture = ref(readDisplayPref(ALMANAC_DISPLAY_KEYS.texture))
const displaySeal = ref(readDisplayPref(ALMANAC_DISPLAY_KEYS.seal))
const displayGold = ref(readDisplayPref(ALMANAC_DISPLAY_KEYS.gold))
const displayGlossary = ref(readDisplayPref(ALMANAC_DISPLAY_KEYS.glossary))
const displaySolarTerm = ref(readDisplayPref(ALMANAC_DISPLAY_KEYS.solarTerm))

const ALMANAC_DISPLAY_REFS = {
  mansion: displayMansion,
  texture: displayTexture,
  seal: displaySeal,
  gold: displayGold,
  glossary: displayGlossary,
  solarTerm: displaySolarTerm,
} satisfies Record<TAlmanacDisplayKey, Ref<boolean>>

/** 取全部显示项开关的响应式集合（面板直接解包使用） */
export function useAlmanacDisplayPrefs(): Record<TAlmanacDisplayKey, Ref<boolean>> {
  return ALMANAC_DISPLAY_REFS
}

/**
 * 设置某个显示项开关并持久化。
 * 关闭只是不显示该项，不改动任何其它行为（零强制）。
 */
export function setAlmanacDisplayPref(k: TAlmanacDisplayKey, v: boolean): void {
  ALMANAC_DISPLAY_REFS[k].value = v
  try {
    setKV(ALMANAC_DISPLAY_KEYS[k], v)
  } catch {
    // 落盘失败时保持内存态生效，不阻断 UI
  }
}
