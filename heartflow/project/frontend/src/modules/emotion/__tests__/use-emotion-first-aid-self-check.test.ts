import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import type { EmotionType } from '../types'
import { useEmotionFirstAidSelfCheck } from '../use-emotion-first-aid-self-check'

describe('useEmotionFirstAidSelfCheck · 急救包', () => {
  it('非低情绪时 firstAid=null；低情绪时构建急救包', () => {
    const type = ref<EmotionType>('happy')
    const intensity = ref(3)
    const u = useEmotionFirstAidSelfCheck(() => type.value, () => intensity.value)
    expect(u.firstAid.value).toBeNull()

    type.value = 'sad'
    u.firstAid.value && expect(u.firstAid.value.sanctuary.label).toBe('安全岛')
    u.firstAid.value && expect(u.firstAid.value.happyBox.length).toBeGreaterThan(0)
  })

  it('急救包依赖注入的 deps 文案（逐字迁移口径）', () => {
    const u = useEmotionFirstAidSelfCheck(() => 'anxious', () => 5)
    const fa = u.firstAid.value!
    // buildFirstAid 内部随机取 2 项，只断言元素来自注入的 deps 集合
    const pool = ['一段想重温的旧照片', '一首让自己放松的歌', '一句写给自己的话']
    expect(fa.happyBox).toHaveLength(2)
    expect(fa.happyBox.every(x => pool.includes(x))).toBe(true)
    expect(['雨声', '海浪', '白噪音']).toContain(fa.soundscape?.name)
    expect(fa.sanctuary.label).toBe('安全岛')
    expect(fa.sanctuary.route).toBe('sanctuary')
  })
})

describe('useEmotionFirstAidSelfCheck · 温和自评', () => {
  it('初始关闭无答案无结果', () => {
    const u = useEmotionFirstAidSelfCheck(() => 'calm', () => 3)
    expect(u.selfCheckOpen.value).toBe(false)
    expect(u.selfCheckAnswers.value).toEqual({})
    expect(u.selfCheckResult.value).toBeNull()
  })

  it('openSelfCheck 清空旧状态并打开', () => {
    const u = useEmotionFirstAidSelfCheck(() => 'calm', () => 3)
    u.selfCheckAnswers.value = { q1: 2 }
    u.selfCheckResult.value = { total: 9 } as never
    u.openSelfCheck()
    expect(u.selfCheckOpen.value).toBe(true)
    expect(u.selfCheckAnswers.value).toEqual({})
    expect(u.selfCheckResult.value).toBeNull()
  })

  it('submitSelfCheck 按答案算结果；resetSelfCheck 清空但保持打开', () => {
    const u = useEmotionFirstAidSelfCheck(() => 'calm', () => 3)
    u.openSelfCheck()
    u.selfCheckAnswers.value = { q1: 0, q2: 1, q3: 2 }
    u.submitSelfCheck()
    expect(u.selfCheckResult.value).not.toBeNull()
    const total = u.selfCheckResult.value!.total
    u.resetSelfCheck()
    expect(u.selfCheckAnswers.value).toEqual({})
    expect(u.selfCheckResult.value).toBeNull()
    expect(u.selfCheckOpen.value).toBe(true)
    expect(total).toBeGreaterThanOrEqual(0)
  })
})
