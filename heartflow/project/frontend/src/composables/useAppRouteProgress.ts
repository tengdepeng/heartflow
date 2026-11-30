import { ref, type Ref } from 'vue'
import type { Router } from 'vue-router'

type TSkeletonVariant = 'home' | 'card-list' | 'list' | 'detail' | 'stats' | 'default'

interface IRouteProgress {
  start: () => void
  finish: () => void
}

/** 路由路径到骨架屏变体的映射（从 App.vue 逐字迁移） */
const SKELETON_VARIANT_MAP: Record<string, TSkeletonVariant> = {
  '/': 'home',
  '/home-space': 'card-list',
  '/timeline': 'list',
  '/anchor': 'card-list',
  '/garden': 'card-list',
  '/sanctuary': 'stats',
  '/guard': 'stats',
  '/knowledge': 'card-list',
  '/workhub': 'card-list',
  '/worklog': 'card-list',
  '/study': 'card-list',
  '/dream-nook': 'card-list',
  '/growth-garden': 'card-list',
  '/constitution': 'detail',
  '/material-workshop': 'card-list',
  '/advisors': 'card-list',
  '/bag': 'list',
  '/craft': 'card-list',
  '/reward': 'card-list',
  '/self-reward': 'card-list',
  '/career': 'list',
  '/rest': 'stats',
}

/**
 * 路由加载状态：beforeEach 选骨架屏变体并启动顶部进度条，afterEach 收束进度条。
 * 从 App.vue 逐字迁移，注册时序与调用点保持一致。
 */
export function useAppRouteProgress(router: Router, routeProgressRef: Ref<unknown>) {
  const currentSkeletonVariant = ref<TSkeletonVariant>('default')

  router.beforeEach((to) => {
    currentSkeletonVariant.value = SKELETON_VARIANT_MAP[to.path] || 'default'
    const progress = routeProgressRef.value as IRouteProgress | null
    progress?.start()
    return true
  })

  router.afterEach(() => {
    const progress = routeProgressRef.value as IRouteProgress | null
    progress?.finish()
  })

  return { currentSkeletonVariant }
}
