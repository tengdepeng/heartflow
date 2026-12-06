import { onUnmounted, readonly, ref } from 'vue'
import type { Ref } from 'vue'

type TClock = () => Date

/**
 * 响应式「当前小时」。
 * setup 期立即取样，每 60s 对齐刷新；卸载时清理 timer。
 * 可注入时钟，便于跨整点测试；不写 KV、不触网。
 */
export function useCurrentHour(getNow: TClock = () => new Date()): Readonly<Ref<number>> {
  const hour = ref(getNow().getHours())
  let timer: ReturnType<typeof setInterval> | null = null

  const tick = (): void => {
    hour.value = getNow().getHours()
  }
  timer = setInterval(tick, 60_000)

  onUnmounted(() => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  })

  return readonly(hour)
}
