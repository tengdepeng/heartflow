import { ref, watch } from 'vue'

/** F7 呼吸跟随引导：纯 CSS 动画，可关闭，尊重减弱动效 */
export function useBgGuide(storage: { getKV<T>(k: string, d: T): T; setKV(k: string, v: unknown): void }) {
  const breathGuideVisible = ref(storage.getKV<boolean>('hf:greenhouse_guide', true))
  watch(breathGuideVisible, (v) => storage.setKV('hf:greenhouse_guide', v))
  return { breathGuideVisible }
}
