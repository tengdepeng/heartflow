import { computed, onMounted, ref, watch, type Ref } from 'vue'
import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_FLOWERS } from './index'
import { navigateToRoom } from '../../composables/useRoomNavigation'

type TAmbientMood = 'normal' | 'warm' | 'dim' | 'bright'

interface IAmbienceDeps {
  getRecords: () => EmotionRecord[]
  getAmbientMood: () => TAmbientMood
  selectedType: () => EmotionType
  /** 宪法 emotion:neutral 门控：启用时强制中性辉光 */
  neutralActive: Ref<boolean>
}

/** 花房氛围：连续负面关怀提示 + 灵犀到访 + 安全岛光路 + 概览卡。
 *  只读聚合记录，不评判、不推送、不弹窗。 */
export function useEmotionAmbience(deps: IAmbienceDeps) {
  const { getRecords, getAmbientMood, selectedType, neutralActive } = deps

  // ---- 温和情感反馈：连续负面情绪检测 + 关怀提示 ----
  const showCare = ref(false)
  const consecutiveNegative = computed(() => {
    const recent = getRecords().slice(-3)
    if (recent.length < 3) return false
    return recent.every(r => ['sad', 'anxious', 'angry'].includes(r.type))
  })
  const careMessages = [
    '最近似乎有些低落，让花房陪你待一会儿吧',
    '连续几天心情不太好呢，需要一个虚拟的拥抱吗？',
    '负面情绪像乌云，总会散去的，花房的光还亮着',
    '这里没有催促，也没有评判，只是陪着你',
    '每一朵暗色的花，也会被花房温柔地收下',
  ]
  const careMessage = computed(() => {
    if (!consecutiveNegative.value) return ''
    const idx = Math.floor(Math.random() * careMessages.length)
    return careMessages[idx]
  })
  // 连续负面时自动弹出关怀提示
  watch(consecutiveNegative, (val) => {
    if (val) showCare.value = true
  })

  // 花房氛围自动回应
  const lingxiVisited = ref(false)
  const ambientMood = ref<TAmbientMood>(getAmbientMood())
  // 任务② 情绪中性呈现：emotion:neutral 启用时强制 ambient-neutral（均匀中性，
  // 去除 warm/bright/dim 倾向性辉光），落实第4条「只呈现不评判」。
  const ambientClass = computed(() =>
    neutralActive.value ? 'ambient-neutral' : `ambient-${ambientMood.value}`,
  )

  // 蓝图心理安全机制（蓝图13:1233）：持续低落（ambientMood='dim'）时，
  // 以温和的"安全岛光路"内嵌卡片引向圣所——不弹窗、不推送、不报警、不泄露。
  const showSafetyPath = computed(() => ambientMood.value === 'dim')
  function goSanctuary() { navigateToRoom('sanctuary') }
  const previewHints: Record<EmotionType, string> = {
    happy: '轻快先留在这里，不需要额外证明什么。',
    calm: '平静就这样放着，也是一种此刻状态。',
    sad: '低落先放在这里，暂时不用把它解释清楚。',
    anxious: '紧绷先被看见，不急着把它立刻处理掉。',
    angry: '烦躁也可以被安放，它只是此刻的一种感受。',
  }
  const previewNote = computed(() => previewHints[selectedType()])

  const latestRecord = computed(() => getRecords()[0])
  const overviewCards = computed(() => [
    {
      label: '花房总数',
      value: `${getRecords().length} 朵`,
      note: getRecords().length > 0 ? '它们都在，不会催你解释' : '还没有第一朵花落地',
    },
    {
      label: '最近一朵',
      value: latestRecord.value ? EMOTION_FLOWERS[latestRecord.value.type].label : '未记录',
      note: latestRecord.value?.note || '最近还没有留下新的心情',
    },
    {
      label: '花房气候',
      value: ambientMood.value === 'normal' ? '安静' : ambientMood.value === 'warm' ? '偏暖' : ambientMood.value === 'bright' ? '微亮' : '收暗',
      note: lingxiVisited.value ? '灵犀来过，悄悄浇过一次水' : '这里目前由你自己照看',
    },
  ])

  watch(() => getRecords().length, (next, prev) => {
    if (next > prev) {
      ambientMood.value = getAmbientMood()
      if (ambientMood.value === 'warm') lingxiVisited.value = true
      window.setTimeout(() => { ambientMood.value = getAmbientMood() }, 8000)
    }
  })

  onMounted(() => {
    const sad = getRecords().filter(r => r.type === 'sad').slice(-3).length
    if (sad >= 2) lingxiVisited.value = true
    ambientMood.value = getAmbientMood()
  })

  return {
    showCare, careMessage, lingxiVisited, ambientMood, ambientClass,
    showSafetyPath, goSanctuary, previewNote, latestRecord, overviewCards,
  }
}
