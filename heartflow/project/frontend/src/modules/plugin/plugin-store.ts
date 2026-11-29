// ============================================================
// 插件管理器 · 运行时状态适配层
// ⚠️ 本文件由 index.ts 拆出：真实定义下沉到此处，index.ts 只做 re-export。
//    原因：bridge 从 barrel 取符号、barrel 又 re-export bridge，
//    构成 index ↔ bridge 循环依赖。新增符号请在此定义并由 index.ts 转发。
//
// 2026-11-29 统一：本层不再持有独立状态源，全部转发到 Pinia usePluginStore，
//    消除与 stores/plugin.ts 的双写割裂（装插件生态面板看不到 / 核心保护被绕过）。
//    对外 API 签名与返回形态保持不变（getAll 数组、enabledPlugins computed ref），
//    bridge / UI / 既有测试零改动。
// ============================================================

import { computed } from 'vue'
import { getActivePinia, setActivePinia, createPinia } from 'pinia'
import type { PluginRuntime, PluginPermission } from './types'
import { usePluginStore } from '../../stores/plugin'
import { initPluginAPIs } from './api'
import { registerCorePluginCapabilities } from './capability-impls'

// 惰性获取 store：模块顶层执行时 Pinia 尚未 install（main.ts:84），
// 不能在顶层直接 usePluginStore()。所有入口在调用时才取，取到的是同一 Pinia 单例。
// 无组件环境（纯逻辑单测）没有 active Pinia 时，临时建一个并缓存复用——
// 否则 index.test.ts 这类直接 usePluginManager() 的测试会抛 "no active Pinia"。
let fallbackPinia: ReturnType<typeof createPinia> | null = null
function store() {
  if (!getActivePinia()) {
    if (!fallbackPinia) fallbackPinia = createPinia()
    setActivePinia(fallbackPinia)
  }
  const s = usePluginStore()
  s.init()
  return s
}

/** 初始化插件系统（转发到 Pinia store，幂等保护由 store 提供） */
function init() {
  store()
}

/** 获取所有运行时（返回响应式数组，与 store.plugins 同一份） */
function getAll(): PluginRuntime[] {
  return store().plugins
}

/** 已启用插件（computed ref 形态保持不变，供测试 .value 访问） */
const enabledPlugins = computed(() =>
  store().plugins.filter(r => r.enabled),
)

/**
 * 启用/禁用插件（转发到 Pinia store，含核心插件保护）。
 * 返回新状态；核心插件禁用被拒时返回当前 enabled（保持 true）。
 */
function toggle(id: string): boolean {
  const s = store()
  const before = s.plugins.find(r => r.manifest.meta.id === id)?.enabled
  const result = s.toggle(id)
  // store.toggle 返回 void；禁用被拒时状态不变
  void result
  return s.plugins.find(r => r.manifest.meta.id === id)?.enabled ?? before ?? false
}

/**
 * 检查插件是否有所需权限（运行时门控唯一真相）。
 * 转发到 store 已授予子集 + enabled，与 UI 逐项开关实时一致，
 * 不再各自直读 localStorage（消除第三处状态读取分叉）。
 */
function checkPermission(id: string, permission: PluginPermission): boolean {
  const rt = store().plugins.find(r => r.manifest.meta.id === id)
  if (!rt) return false
  if (!rt.enabled) return false
  const granted = rt.granted ?? rt.manifest.permissions
  return granted.includes(permission)
}

/** 按分类获取插件 */
function getByCategory(category: string): PluginRuntime[] {
  return store().plugins.filter(r => r.manifest.meta.category === category)
}

export function usePluginManager() {
  return {
    runtimes: getAll(),
    enabledPlugins,
    init,
    getAll,
    get(id: string): PluginRuntime | undefined {
      return store().plugins.find(r => r.manifest.meta.id === id)
    },
    toggle,
    /** 模拟沙箱加载：只切换内存 loaded 标记，与 store 共享同一运行时对象 */
    load(id: string): boolean {
      const rt = store().plugins.find(r => r.manifest.meta.id === id)
      if (!rt || !rt.enabled) return false
      if (rt.loaded) return true
      rt.loaded = true
      rt.loadError = undefined
      return true
    },
    unload(id: string) {
      const rt = store().plugins.find(r => r.manifest.meta.id === id)
      if (rt) rt.loaded = false
    },
    /** 更新配置（无 UI 调用方，保留薄实现；权限走 store 以复用 persist） */
    update(id: string, data: { enabled?: boolean; permissions?: PluginPermission[] }): boolean {
      const s = store()
      const rt = s.plugins.find(r => r.manifest.meta.id === id)
      if (!rt) return false
      if (data.enabled !== undefined) {
        if (data.enabled) s.enable(id)
        else s.disable(id)
      }
      if (data.permissions) {
        for (const perm of data.permissions) s.setPermission(id, perm, true)
      }
      return true
    },
    /** 移除插件（转发到 store.uninstallPlugin，含核心插件保护） */
    remove(id: string): boolean {
      return store().uninstallPlugin(id)
    },
    hasPermission: checkPermission,
    getByCategory,
  }
}

// 初始化插件 API（能力注册，与状态源无关，保留顶层副作用）
initPluginAPIs()

// 注册内置核心插件的能力实现（能力声明见 types.CORE_PLUGINS）
registerCorePluginCapabilities()

// 注意：原顶层 init() 已移除——状态初始化改由 store() 惰性触发，
// 避免模块加载时 Pinia 尚未 install（main.ts:84）导致 usePluginStore() 抛错。
