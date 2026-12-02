import { computed, watch, type Ref } from 'vue'
import type { EmotionRecord } from './types'
import { useRoomResonance } from '../room-resonance'

type TAmbientMood = 'normal' | 'warm' | 'dim' | 'bright'

interface IResonanceDeps {
  getRecords: () => EmotionRecord[]
  mostFrequentLabel: Ref<string>
  ambientMood: Ref<TAmbientMood>
}

/** 跨房间共鸣：花房发射 mood 信号（守本地私有，零外发）。
 *  信号文案依赖氛围与统计标签，二者由宿主注入，不另建 store。 */
export function useEmotionResonance(deps: IResonanceDeps) {
  const { getRecords, mostFrequentLabel, ambientMood } = deps
  const { emitRoomSignal } = useRoomResonance()

  function gardenMoodLabel(): string {
    const count = getRecords().length
    if (count === 0) return '花房待第一朵花'
    const top = mostFrequentLabel.value !== '—' ? mostFrequentLabel.value : '情绪'
    const moodText =
      ambientMood.value === 'normal' ? '安静'
      : ambientMood.value === 'warm' ? '偏暖'
      : ambientMood.value === 'bright' ? '微亮'
      : '收暗'
    return `${top} · ${moodText} · ${count}朵`
  }

  function emitGardenSignal() {
    emitRoomSignal({
      room: 'emotion-garden',
      kind: 'mood',
      label: gardenMoodLabel(),
      detail: '本地私有情绪记录',
      ts: Date.now(),
    })
  }

  // 种下 / 删除花朵后，花房气候随之变化，重新发射信号
  watch(() => getRecords().length, emitGardenSignal)

  return { emitGardenSignal, gardenMoodLabel, moodSignalLabel: computed(() => gardenMoodLabel()) }
}
