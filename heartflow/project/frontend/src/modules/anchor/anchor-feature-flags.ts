// ============================================================
// 逐日心锚 · Top5 增量呈现开关（集中管理）
// ------------------------------------------------------------
// 宪法第 2 条：呈现类新增默认关（false），不破坏现状；可随时开/关。
// 三个开关与 useAppearance.ts 的 createSimple<T> 写法一致：
//   ref(storage.getKV(key, def)) + set 写回本地 KV（无 CSS 变量副作用）。
//
// 本模块是相册线 B（收藏册自定义排序 / 今日回顾卡）与线 A（每日写作提示）
// 的公共依赖，集中放置避免污染高频文件 useAppearance.ts。
// 全部默认 false：关闭时消费方零行为变化。
// ============================================================

import { ref, type Ref, type UnwrapRef } from 'vue'
import { storage } from '../../engine/storage'

interface SimpleControl<T> {
  state: Ref<UnwrapRef<T>>
  set: (value: T) => void
}

/** 与 useAppearance.ts 的同名私有 helper 等价：本地 KV 持久化 + 模块级单例 ref */
function createSimple<T>(storageKey: string, def: T): SimpleControl<T> {
  const state = ref<T>(storage.getKV<T>(storageKey, def))
  const set = (value: T): void => {
    state.value = value
    storage.setKV(storageKey, value)
  }
  return { state: state as Ref<UnwrapRef<T>>, set }
}

// ---- 每日写作提示（房间手札建议位）----
const roomDiaryDailyPromptCtrl = createSimple<boolean>('ui:room-diary-daily-prompt', false)

// ---- 收藏册自定义排序（置顶 / 隐藏 / 上移下移）----
const albumCustomOrderCtrl = createSimple<boolean>('ui:album-custom-order', false)

// ---- 今日回顾卡（抽屉顶部）----
const dailyReviewCardCtrl = createSimple<boolean>('ui:daily-review-card', false)

/** 每日写作提示开关（默认关） */
export function useRoomDiaryDailyPrompt(): { enabled: Ref<boolean>; setEnabled: (value: boolean) => void } {
  return {
    enabled: roomDiaryDailyPromptCtrl.state as Ref<boolean>,
    setEnabled: roomDiaryDailyPromptCtrl.set,
  }
}

/** 收藏册自定义排序开关（默认关） */
export function useAlbumCustomOrder(): { enabled: Ref<boolean>; setEnabled: (value: boolean) => void } {
  return {
    enabled: albumCustomOrderCtrl.state as Ref<boolean>,
    setEnabled: albumCustomOrderCtrl.set,
  }
}

/** 今日回顾卡开关（默认关） */
export function useDailyReviewCard(): { enabled: Ref<boolean>; setEnabled: (value: boolean) => void } {
  return {
    enabled: dailyReviewCardCtrl.state as Ref<boolean>,
    setEnabled: dailyReviewCardCtrl.set,
  }
}
