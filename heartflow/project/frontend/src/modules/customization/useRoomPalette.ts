// ============================================================
// 房间主题分区（全局冷紫为主 + 传统房间默认暖琥珀）
// ------------------------------------------------------------
// 用户拍板「两套并存但分区」：全局默认保持冷紫科技风，传统房间（岁时阁等）
// 默认走暖琥珀包，两套并存。宪法第二条「超级自定义」：
// - 默认开（DESIRED_DEFAULT），用户可关、可自定（手动房间覆盖优先）、持久化。
// - 关闭 = 零行为变化（返回空变量集，房间完全跟随全局主题）。
//
// 落地点：App.vue 的 .main-content :style（随路由切换、零 revert）。
// 与 useRoomStyle 单房间手动覆盖的关系：
// - 手动覆盖（enabled）优先级最高，直接短路分区；
// - 否则分区变量命中传统房间时注入暖琥珀派生变量。
//
// ⚠️ 变量派生复用 stores/style.ts 的 deriveVars + 内置 warm-amber 包，
//    不在此另写一套，避免两套派生漂移（与 useRoomStyle.deriveRoomVars 的
//    简化版不同，这里需要完整变量集覆盖 :root 的冷紫派生值）。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import { STYLE_PACKS, deriveVars, paperLightVars } from '../../stores/style'

const PARTITION_KEY = 'hf:style:room-partition'
const DEFAULT_ON = true

/** 默认走暖琥珀的传统房间 id 集合（可枚举扩展；与 .ac-traditional 消费房间对齐） */
const TRADITIONAL_ROOMS: ReadonlySet<string> = new Set(['seasonal'])

/** 暖琥珀包（内置，找不到时 fail-soft 返回 null） */
const warmPack = STYLE_PACKS.find((p) => p.id === 'warm-amber') ?? null

function readPartitionOn(): boolean {
  const v = storage.getKV<boolean | undefined>(PARTITION_KEY, undefined)
  return typeof v === 'boolean' ? v : DEFAULT_ON
}

// 模块级单例 ref（与 useRoomStyle / useSeasonalAccent 同源模式）
const partitionOn = ref<boolean>(readPartitionOn())

/** 跨标签页同步：其它标签改了开关就跟随 */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.includes(PARTITION_KEY)) {
      partitionOn.value = readPartitionOn()
    }
  })
}

export function useRoomPalette() {
  const enabled = computed(() => partitionOn.value)

  function setPartition(on: boolean): void {
    partitionOn.value = on
    storage.setKV(PARTITION_KEY, on)
  }

  function isTraditionalRoom(roomId: string): boolean {
    return TRADITIONAL_ROOMS.has(roomId)
  }

  /**
   * 返回绑定到内容容器的分区变量集。
   * - 开关关 / 房间非传统 / 暖琥珀包缺失 ⇒ 空对象（跟随全局，零行为变化）
   * - 命中 ⇒ 完整暖琥珀派生变量（覆盖 :root 的冷紫派生值）
   */
  function paletteVars(roomId: string): Record<string, string> {
    if (!partitionOn.value || !TRADITIONAL_ROOMS.has(roomId) || !warmPack) return {}
    // 全局默认纸白：传统房间的暖琥珀同样落到纸白档（深色派生 + 纸白覆盖层）
    return { ...deriveVars(warmPack.theme.colors), ...paperLightVars(warmPack.theme.colors) }
  }

  return { enabled, setPartition, isTraditionalRoom, paletteVars }
}
