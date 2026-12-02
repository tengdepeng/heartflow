// SeasonalRituals.vue 蜕变光茧动画簇：从视图抽出，功能守恒
// 依赖注入：lifeRituals（查目标）+ completeLifeRitual（标记完成），均来自 prCtx。
import { computed, ref, type Ref } from 'vue'

type CocoonState = 'idle' | 'cocooning' | 'hatching' | 'emerged'

export function useSrCocoon(
  ctx: {
    lifeRituals: Ref<any[]>
    completeLifeRitual: (id: string) => void
  },
) {
  const cocoonState = ref<CocoonState>('idle')
  const hatchingRitualId = ref<string | null>(null)

  // 保存 timer ID 用于卸载时清理，防止组件销毁后异步回调触发 Vue patch 到已分离 DOM
  let cocoonTimers: ReturnType<typeof setTimeout>[] = []

  function clearCocoonTimers(): void {
    for (const t of cocoonTimers) clearTimeout(t)
    cocoonTimers = []
  }

  function scheduleCocoonTransition(fn: () => void, delay: number): void {
    const id = setTimeout(() => {
      cocoonTimers = cocoonTimers.filter(t => t !== id)
      fn()
    }, delay)
    cocoonTimers.push(id)
  }

  const cocoonStateLabel = computed(() => {
    const labels: Record<string, string> = {
      cocooning: '蜕变中...',
      hatching: '破茧而出',
      emerged: '化蝶飞去',
    }
    return labels[cocoonState.value] || ''
  })

  function handleCompleteLifeRitual(id: string): void {
    const ritual = ctx.lifeRituals.value.find(r => r.id === id)
    if (!ritual) return

    // 标记为已完成
    ctx.completeLifeRitual(id)

    // 清掉上一轮未完成的动画 timer（防止连续触发时叠加）
    clearCocoonTimers()

    // 触发光茧动画序列
    hatchingRitualId.value = id
    cocoonState.value = 'cocooning'

    scheduleCocoonTransition(() => { cocoonState.value = 'hatching' }, 1000)
    scheduleCocoonTransition(() => { cocoonState.value = 'emerged' }, 2000)
    scheduleCocoonTransition(() => {
      cocoonState.value = 'idle'
      hatchingRitualId.value = null
    }, 3000)
  }

  return {
    cocoonState, hatchingRitualId, cocoonStateLabel,
    handleCompleteLifeRitual, clearCocoonTimers,
  }
}
