// ============================================================
// useDeferredSceneInit · 重量级 WebGL 场景的延迟初始化
//
// 背景：3D 房间（家复刻 / 3D 地球）在 onMounted 同步 new WebGLRenderer()
// + 着色器编译，实测 0.6~1s 的原子主线程长任务，会阻塞首帧绘制 ⇒
// 用户进入房间时看到的是「整页卡住」，而非渐进加载。
//
// 策略：WebGL 上下文创建 / 着色器编译是原子的、无法真正分帧，
// 故用「双 rAF 延后 + 骨架占位」：让浏览器先绘制一帧含骨架的页面框架，
// 第二帧回调里才执行重活。长任务总量不变，但首帧可见 ⇒ 主观卡顿消除。
//
// 骨架最短展示时长（minSkeletonMs，超级自定义）：
//   着色器缓存命中时 init 可能仅 ~60ms 就完成 ⇒ 骨架一闪而过、形同闪烁。
//   传 minSkeletonMs（或返回它的 getter）后，init 完成仍会补足到骨架至少
//   展示该时长才置 sceneReady=true，让加载反馈有始有终。默认 0 ⇒ 零行为变化。
//
// 不自动 onMounted：由调用方在自己的 onMounted 里按依赖顺序调用 schedule()
// （例如先 load() 拿 manifest 再初始化），避免 setup 注册顺序导致读到旧数据。
//
// 测试环境降级：happy-dom 的 rAF 是 ~16ms 定时器，flushPromises 等不到，
// 故改用 microtask，保持「初始化最终会执行」语义，功能断言仍有效。
// ============================================================

import { onBeforeUnmount, ref, type Ref } from 'vue'

type DeferredInit = () => void | Promise<void>

export interface DeferredSceneInitOptions {
  /**
   * 骨架最短展示时长（ms）。init 完成后若展示不足此时长，补足后才置 sceneReady。
   * 可传 getter 以动态读取持久化开关。默认 0（零行为变化，init 完成即就绪）。
   */
  minSkeletonMs?: number | (() => number)
}

export interface DeferredSceneInit {
  /** 场景是否已初始化完成（false 期间应显示骨架） */
  sceneReady: Ref<boolean>
  /** 调度初始化（可重复调用以重新挂载，会重置 sceneReady） */
  schedule: () => void
}

export function useDeferredSceneInit(
  init: DeferredInit,
  options: DeferredSceneInitOptions = {},
): DeferredSceneInit {
  const sceneReady = ref(false)
  let rafA = 0
  let rafB = 0
  let holdTimer: ReturnType<typeof setTimeout> | null = null
  let startedAt = 0
  let cancelled = false
  let running = false
  let disposed = false

  function resolveHoldMs(): number {
    const raw = typeof options.minSkeletonMs === 'function'
      ? options.minSkeletonMs()
      : (options.minSkeletonMs ?? 0)
    return Number.isFinite(raw) && raw > 0 ? raw : 0
  }

  /** init 已结束：补足骨架最短展示时长后，才置 sceneReady=true。 */
  function markReady(): void {
    if (cancelled || disposed) return
    const remain = resolveHoldMs() - (Date.now() - startedAt)
    // ≤4ms 不留定时器（避免 1~4ms 抖动多一次宏任务），语义上等价于立即就绪。
    if (remain > 4) {
      holdTimer = setTimeout(() => {
        holdTimer = null
        if (!cancelled && !disposed) sceneReady.value = true
      }, remain)
    } else {
      sceneReady.value = true
    }
  }

  function runInit(): void {
    if (cancelled || disposed) return
    try {
      const result = init()
      if (result && typeof (result as Promise<void>).then === 'function') {
        Promise.resolve(result)
          .catch(() => undefined) // init 内部的兜底已负责告警，这里只防未处理拒绝
          .finally(() => { markReady() })
      } else {
        markReady()
      }
    } catch {
      markReady()
    } finally {
      running = false
    }
  }

  function schedule(): void {
    // 卸载后永久拒绝调度：避免向已销毁的 canvas 初始化（真实场景会抛 WebGL 错误）
    if (disposed || running) return
    running = true
    cancelled = false
    sceneReady.value = false
    startedAt = Date.now()
    // 重新调度：清掉上一轮尚未到期的骨架保持定时器，避免旧定时器提前置就绪。
    if (holdTimer !== null) { clearTimeout(holdTimer); holdTimer = null }

    const isTest =
      typeof import.meta !== 'undefined' &&
      !!import.meta.env &&
      import.meta.env.MODE === 'test'
    if (isTest) {
      queueMicrotask(runInit)
      return
    }

    // 双 rAF：第一帧回调时浏览器即将绘制骨架帧，第二帧回调里做重活，
    // 保证用户先看到页面框架再见到 WebGL 场景。
    rafA = requestAnimationFrame(() => {
      rafB = requestAnimationFrame(runInit)
    })
  }

  onBeforeUnmount(() => {
    disposed = true
    cancelled = true
    if (rafA) cancelAnimationFrame(rafA)
    if (rafB) cancelAnimationFrame(rafB)
    if (holdTimer !== null) { clearTimeout(holdTimer); holdTimer = null }
  })

  return { sceneReady, schedule }
}
