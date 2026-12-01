import { reactive } from 'vue'
import type { usePhotoDiary } from './photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

/**
 * 照片日记面板「按月视图拖拽排序」簇。桌面拖拽，移动端用全屏浮层的「前移 / 后移」。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryDrag(diary: TDiaryApi) {
  const drag = reactive({ date: '', from: -1, over: -1 })

  function onDragStart(d: string, i: number) {
    drag.date = d
    drag.from = i
  }
  function onDragOver(d: string, i: number) {
    if (drag.date === d) drag.over = i
  }
  function onDrop(d: string, i: number) {
    if (drag.date === d && drag.from >= 0 && drag.from !== i) diary.moveImage(d, drag.from, i)
    onDragEnd()
  }
  function onDragEnd() {
    drag.date = ''
    drag.from = -1
    drag.over = -1
  }

  return { drag, onDragStart, onDragOver, onDrop, onDragEnd }
}
