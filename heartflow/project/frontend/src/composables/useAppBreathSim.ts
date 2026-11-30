import { ref, watch, type Ref } from 'vue'

/** 呼吸层通过 defineExpose 暴露的相位载体（仅消费 styleVars，不触碰其他内部状态） */
interface IBreathExposed {
  br: { phase: { value: { styleVars: Record<string, string> } } }
}

/**
 * 安全岛专用呼吸相位模拟：复用全局呼吸层的 --br-cycle-ms（已含速度缩放），
 * 仅在安全岛激活时跑 RAF，避免常驻重渲染。逻辑从 App.vue 逐字迁移，行为零变化。
 */
export function useAppBreathSim(breathingRef: Ref<unknown>, isSanctuaryActive: Ref<boolean>) {
  const sanctuaryBreathProgress = ref(0)
  let breathRaf: number | null = null
  let breathStart = 0

  function breathCycleMs(): number {
    const engine = breathingRef.value as IBreathExposed | null
    const raw = engine?.br.phase.value.styleVars['--br-cycle-ms']
    const ms = raw ? parseInt(raw, 10) : 0
    return ms > 0 ? ms : 8000
  }

  function breathFrame(now: number) {
    if (!breathStart) breathStart = now
    const cycle = breathCycleMs()
    const t = (now - breathStart) % cycle
    // 0→1→0 平滑呼吸（与呼吸层 ease-in-out 关键帧同构：calm→peak→calm）
    sanctuaryBreathProgress.value = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / cycle)
    breathRaf = requestAnimationFrame(breathFrame)
  }

  function startBreathSim() {
    if (breathRaf != null) return
    breathStart = 0
    breathRaf = requestAnimationFrame(breathFrame)
  }

  function stopBreathSim() {
    if (breathRaf != null) {
      cancelAnimationFrame(breathRaf)
      breathRaf = null
    }
    breathStart = 0
    sanctuaryBreathProgress.value = 0
  }

  /** 卸载清理：只撤销 RAF、不动进度（与原 onUnmounted 逐字一致） */
  function disposeBreathSim() {
    if (breathRaf != null) {
      cancelAnimationFrame(breathRaf)
      breathRaf = null
    }
  }

  watch(isSanctuaryActive, (active) => {
    if (active) startBreathSim()
    else stopBreathSim()
  })

  return { sanctuaryBreathProgress, startBreathSim, stopBreathSim, disposeBreathSim }
}
