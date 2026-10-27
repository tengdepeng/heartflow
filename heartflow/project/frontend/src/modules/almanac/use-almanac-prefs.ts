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
