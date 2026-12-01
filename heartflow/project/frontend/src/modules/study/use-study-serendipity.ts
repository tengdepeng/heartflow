// Study.vue 每日偶遇逻辑簇：从视图抽出，功能守恒（日期种子 + 排除今天 + 手动换一批）
import { computed, ref, type Ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import type { Note } from '../../types'

/** 由日期串生成稳定种子（同一天同一组偶遇） */
export function dailySeed(dateStr: string): number {
  let hash = 0
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash + dateStr.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

/** 线性同余伪随机：同种子序列完全一致 */
export function seededRandom(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}

/** 以种子做 Fisher-Yates 洗牌，取前 count 条 */
function shuffledBySeed(notes: Note[], seed: number, count: number): Note[] {
  const rng = seededRandom(seed)
  const result = [...notes]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result.slice(0, Math.min(count, result.length))
}

/** 每日偶遇：排除今天，按本地日历日的种子稳定挑 count 条历史笔记 */
export function pickDailySerendipity(notes: Note[], count: number = 3): Note[] {
  if (notes.length === 0) return []
  // 「今天」按本地日历日：createdAt 是 UTC ISO 串，两侧都不可切前 10 位取 UTC 日。
  const today = getLocalDateKey()
  const pool = [...notes].filter(n => {
    const d = getLocalDateKey(new Date(n.createdAt))
    return d !== today
  })
  if (pool.length === 0) return []
  return shuffledBySeed(pool, dailySeed(today), count)
}

/** 偶遇逻辑簇：默认来自全部笔记；可选 showArchived 时按归档态过滤（供未来复用，视图保持原行为不传） */
export function useStudySerendipity(notes: Ref<Note[]>, showArchived?: Ref<boolean>) {
  const serendipityRefreshCounter = ref(0)

  // 手动刷新：使用随机种子（非日期种子），让用户可换一批
  function refreshSerendipity() {
    serendipityRefreshCounter.value++
  }

  const dailySerendipity = computed(() => {
    const scope = showArchived
      ? notes.value.filter(n => !!n.archived === showArchived.value)
      : notes.value
    if (serendipityRefreshCounter.value > 0) {
      const seed = dailySeed(`refresh-${serendipityRefreshCounter.value}`)
      const today = getLocalDateKey()
      const pool = [...scope].filter(n => {
        const d = getLocalDateKey(new Date(n.createdAt))
        return d !== today
      })
      if (pool.length === 0) return []
      return shuffledBySeed(pool, seed, 3)
    }
    return pickDailySerendipity(scope)
  })

  return { dailySerendipity, refreshSerendipity }
}
