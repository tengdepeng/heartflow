import { computed, ref } from 'vue'
import type { EmotionRecord, EmotionType, EmotionWeather } from './types'
import type { ThinkingTrap } from './index'
import {
  EMOTION_FLOWERS, WEATHER_OPTIONS, INTENSITY_LEVELS, DEFAULT_INTENSITY,
  DEFAULT_AXIS, moodMeterQuadrant, MOOD_QUADRANT_LABELS, mapToCoreEmotion,
  emotionBodyMatrix, suggestCoping, detectThinkingTraps, reframePrompts,
} from './index'

interface IInputDeps {
  getRecords: () => EmotionRecord[]
  add: (
    type: EmotionType, note: string, weather: EmotionWeather | undefined, intensity: number,
    activities: string[], energy: number, pleasantness: number, body: string[],
  ) => void
  onLogged: (type: EmotionType, note: string) => void
}

/** 情绪输入表单：活动/心情格/身体感受/强度/天气 + 种花与温和陷阱提示。
 *  全部写库走注入回调，宿主保持唯一的 garden/advisor 实例。 */
export function useEmotionInput(deps: IInputDeps) {
  const { getRecords, add, onLogged } = deps

  const selectedType = ref<EmotionType>('calm')
  const selectedWeather = ref<EmotionWeather | null>(null)
  // INCR-550：情绪强度（1-5，缺省 3 中性），仅描述强弱不代表好坏
  const selectedIntensity = ref<number>(DEFAULT_INTENSITY)
  const noteText = ref('')

  // INCR-551：活动多选（可叠加在情绪之上，用于活动↔情绪关联分析）
  const selectedActivities = ref<string[]>([])
  function toggleActivity(a: string) {
    selectedActivities.value = selectedActivities.value.includes(a)
      ? selectedActivities.value.filter(x => x !== a)
      : [...selectedActivities.value, a]
  }

  // INCR-552：心情格（能量 × 愉悦两轴，可选附加维度；不评分、不评判，花朵体系零破坏）
  const selectedEnergy = ref<number>(DEFAULT_AXIS)
  const selectedPleasantness = ref<number>(DEFAULT_AXIS)
  // 点细分词：把它归到对应花朵类型（细分词始终回映射 5 类，花朵体系零破坏）
  function pickFineWord(word: string) {
    const core = mapToCoreEmotion(word)
    if (core) selectedType.value = core
  }
  const moodQuadrantLabel = computed(() =>
    MOOD_QUADRANT_LABELS[moodMeterQuadrant(selectedEnergy.value, selectedPleasantness.value)],
  )

  // INCR-553：身体感受多选（可叠加在情绪之上，用于情绪×身体共现地图）
  const selectedBody = ref<string[]>([])
  function toggleBody(b: string) {
    selectedBody.value = selectedBody.value.includes(b)
      ? selectedBody.value.filter(x => x !== b)
      : [...selectedBody.value, b]
  }
  // INCR-553：情绪 × 身体共现地图（基于全部记录只读聚合）
  const bodyMatrix = computed(() => emotionBodyMatrix(getRecords()))
  const hasBodyData = computed(() => bodyMatrix.value.length > 0)
  function coreLabel(t: EmotionType): string {
    return EMOTION_FLOWERS[t].label
  }

  // INCR-554：思维陷阱温和提示（保存备注后检测，仅提供换视角，不评判）
  const showThinkingTraps = ref(false)
  const thinkingTraps = ref<ThinkingTrap[]>([])
  const thinkingReframes = ref<string[]>([])

  // INCR-555：舒缓策略卡（按当前所选情绪 + 强度）
  const copingSuggestions = computed(() => suggestCoping(selectedType.value, selectedIntensity.value))

  const weatherLabel = computed(
    () => WEATHER_OPTIONS.find(o => o.type === selectedWeather.value)?.label || '',
  )
  // INCR-550：当前强度档位文案
  const intensityLabel = computed(
    () => INTENSITY_LEVELS.find(l => l.value === selectedIntensity.value)?.label || '',
  )
  function toggleWeather(type: EmotionWeather) {
    selectedWeather.value = selectedWeather.value === type ? null : type
  }

  function plantFlower() {
    const note = noteText.value
    // INCR-551/552/553：透传活动标签、能量/愉悦轴、身体感受（第五/六/七参）
    add(selectedType.value, note, selectedWeather.value ?? undefined, selectedIntensity.value,
      selectedActivities.value, selectedEnergy.value, selectedPleasantness.value, selectedBody.value)
    onLogged(selectedType.value, note)
    // INCR-554：保存后温和检测思维陷阱（仅当备注非空），提供换视角而非评判
    const traps = note.trim() ? detectThinkingTraps(note) : []
    if (traps.length) {
      thinkingTraps.value = traps
      thinkingReframes.value = reframePrompts(traps)
      showThinkingTraps.value = true
    } else {
      showThinkingTraps.value = false
    }
    noteText.value = ''
    selectedWeather.value = null
    selectedIntensity.value = DEFAULT_INTENSITY
    selectedActivities.value = []
    // INCR-552/553：重置心情格与身体感受（仅记录时一次性取值，不累积）
    selectedEnergy.value = DEFAULT_AXIS
    selectedPleasantness.value = DEFAULT_AXIS
    selectedBody.value = []
  }

  return {
    selectedType, selectedWeather, selectedIntensity, noteText,
    selectedActivities, toggleActivity,
    selectedEnergy, selectedPleasantness, pickFineWord, moodQuadrantLabel,
    selectedBody, toggleBody, bodyMatrix, hasBodyData, coreLabel,
    showThinkingTraps, thinkingTraps, thinkingReframes, copingSuggestions,
    weatherLabel, intensityLabel, toggleWeather, plantFlower,
  }
}
