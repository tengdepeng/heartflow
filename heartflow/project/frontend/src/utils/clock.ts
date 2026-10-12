// ============================================================
// 全局共享响应式时钟
// ============================================================
// 解决一类静默缺陷：「computed 内 new Date() / Date.now()」在组件挂载后只求值一次，
// 之后跨午夜 / 跨月 / 跨年都不会刷新（必须重新加载页面才正确）。例如首页「今日」标签、
// 习惯面板「本月剩余天数」、日历预览格等，长开应用会显示错误的日期。
//
// 设计：整个应用只跑一个 setInterval（30s 一次），所有消费方共享同一个 now ref；
// 用引用计数在最后一个消费方卸载时停掉定时器，避免泄漏。组合式内起定时器必须
// 先判 getCurrentScope()，因为单测常脱离组件直接调用（无 active scope 时不能注册
// onScopeDispose，否则触发 Vue 告警）。

import { computed, getCurrentScope, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue'
import { getLocalDateKey, getLocalMonthKey } from './time'

const now = ref(new Date())

let timer: ReturnType<typeof setInterval> | null = null
let consumers = 0

function tick(): void {
  now.value = new Date()
}

function startTimer(): void {
  if (timer === null) timer = setInterval(tick, 30_000)
}

function stopTimer(): void {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
}

/**
 * 返回全局共享的「当前时刻」响应式引用。
 * 仅在拥有 active 作用域（setup / <script setup> 等组件上下文）时启动并注册清理，
 * 最后一个消费方卸载即停定时器；脱离组件作用域的纯调用（如单测）不派生定时器，
 * 由调用方手动驱动 now（避免测试 worker 因残留 interval 无法退出）。
 */
export function useNow(): Ref<Date> {
  consumers++
  if (getCurrentScope()) {
    startTimer()
    onScopeDispose(() => {
      consumers = Math.max(0, consumers - 1)
      if (consumers === 0) stopTimer()
    })
  }
  return now
}

/** 设备本地日历日键（YYYY-MM-DD），随共享时钟自动刷新。 */
export function useTodayKey(): ComputedRef<string> {
  return computed(() => getLocalDateKey(now.value))
}

/** 设备本地日历月键（YYYY-MM），随共享时钟自动刷新。 */
export function useMonthKey(): ComputedRef<string> {
  return computed(() => getLocalMonthKey(now.value))
}
