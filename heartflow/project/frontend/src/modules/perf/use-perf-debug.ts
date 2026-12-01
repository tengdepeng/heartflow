// ============================================================
// 性能调试面板逻辑（超级自定义 · 默认关闭 = 零行为变化）
// ------------------------------------------------------------
// 关闭时完全不启动 rAF、不读 performance.memory、不查存储，零开销。
// 开启后采样 FPS（EMA）与画质档、存储用量，供设置页面板展示。
// ============================================================

import { computed, ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { listMediaBlobs, formatBytes } from '../settings/media-blob-store'

const ENABLE_KEY = 'ui:perf-debug-enabled'

/** 帧率采样器：EMA 平滑，忽略 >1000ms 的假帧（切后台/断点恢复）。 */
export class FpsSampler {
  readonly fps: Ref<number> = ref(60)
  private ema = 60
  private last = 0

  sample(timestamp: number): void {
    if (this.last > 0) {
      const dt = timestamp - this.last
      if (dt > 0 && dt < 1000) {
        this.ema = this.ema * 0.9 + (1000 / dt) * 0.1
        this.fps.value = Math.round(this.ema)
      }
    }
    this.last = timestamp
  }

  reset(): void {
    this.ema = 60
    this.fps.value = 60
    this.last = 0
  }
}

export function usePerfDebug() {
  const enabled = ref<boolean>(storage.getKV<boolean>(ENABLE_KEY, false))
  const sampler = new FpsSampler()
  let rafId = 0

  function setEnabled(v: boolean): void {
    enabled.value = v
    storage.setKV(ENABLE_KEY, v)
    if (v) start()
    else stop()
  }

  function loop(ts: number): void {
    sampler.sample(ts)
    if (enabled.value) rafId = requestAnimationFrame(loop)
  }

  function start(): void {
    if (rafId || typeof requestAnimationFrame === 'undefined') return
    sampler.reset()
    rafId = requestAnimationFrame(loop)
  }

  function stop(): void {
    if (rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafId)
    rafId = 0
  }

  const fps = computed(() => sampler.fps.value)

  // 内存：Chrome/Edge 暴露非标准 performance.memory；其它环境返回 null，不伪造数据。
  const memoryMB = computed<number | null>(() => {
    const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    return m ? Math.round(m.usedJSHeapSize / 1024 / 1024) : null
  })

  async function mediaBytes(): Promise<number> {
    const rows = await listMediaBlobs()
    return rows.reduce((s, r) => s + r.size, 0)
  }

  async function mediaSummary(): Promise<string> {
    return formatBytes(await mediaBytes())
  }

  /** 面板卸载时调用；关闭状态下调用也安全（幂等）。 */
  function dispose(): void { stop() }

  // 模块级单例 【已开启时】恢复采样：延迟到首次读取，避免模块加载即起 rAF。
  if (enabled.value) {
    // 不在此处 start()：由设置页 onMounted 调用 startIfEnabled()，确保有消费者才采样。
  }

  function startIfEnabled(): void { if (enabled.value) start() }

  return {
    enabled, setEnabled, fps, memoryMB, mediaBytes, mediaSummary,
    startIfEnabled, stop, dispose, sampler,
  }
}
