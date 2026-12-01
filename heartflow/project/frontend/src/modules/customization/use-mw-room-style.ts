// 材质工坊 · 单房间风格覆盖簇
// 房间数据 + 覆盖开关 + 颜色/场景更新；roomStyle 原样透出供模板直接消费（保持模板逐字节不动）。
import { computed } from 'vue'
import { getRoom, getAllRooms } from '../../engine/room-graph'
import type { PresetScene } from '../../types'

export function useMwRoomStyle(roomStyle: any) {
  const roomData = computed(() => getRoom('material-workshop'))

  // 列出全部「房间」（排除引力中心 home，它属于壳层而非房间）
  const allRooms = computed(() => getAllRooms().filter((r) => r.group !== 'gravity'))

  const presetSceneOptions: { value: PresetScene; label: string }[] = [
    { value: 'none', label: '无（跟随全局）' },
    { value: 'forest-dawn', label: '晨曦森林' },
    { value: 'coast-starlight', label: '星空海岸' },
    { value: 'autumn-courtyard', label: '秋日庭院' },
    { value: 'rainy-window', label: '雨窗' },
    { value: 'mountain-cloud', label: '山间云海' },
    { value: 'snowy-night', label: '雪夜' },
  ]

  function toggleRoomOverride(roomId: string) {
    if (roomStyle.isRoomOverridden(roomId)) {
      roomStyle.clearRoomOverride(roomId)
    } else {
      roomStyle.setRoomOverride(roomId, {})
    }
  }

  function updateRoomColor(roomId: string, key: 'accent' | 'bgPrimary', value: string) {
    if (!value) return
    if (key === 'accent') {
      roomStyle.setRoomOverride(roomId, { accent: value })
    } else {
      roomStyle.setRoomOverride(roomId, { bgPrimary: value })
    }
  }

  function updateRoomScene(roomId: string, value: string) {
    roomStyle.setRoomOverride(roomId, { presetScene: value as PresetScene })
  }

  return {
    roomStyle, roomData, allRooms, presetSceneOptions,
    toggleRoomOverride, updateRoomColor, updateRoomScene,
  }
}
