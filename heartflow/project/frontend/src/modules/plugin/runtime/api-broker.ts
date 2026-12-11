// ============================================================
// 插件运行时 · 白名单 API Broker
// 插件只能通过 iframe-host 的消息协议调用这里的方法。
// 每一次调用都过逐项权限门控 + 审计；数据限定在插件自己的命名空间。
// ============================================================

import type { PluginApiMethod, PluginRequestHandler } from './types'
import type { PluginPermission } from '../types'

/** 插件 API 权限映射（无声明的方法一律拒绝） */
const METHOD_PERMISSION: Partial<Record<PluginApiMethod, PluginPermission>> = {
  getKV: 'read:history',
  setKV: 'write:data',
  capability: 'read:current',
  getContext: 'read:current',
  // log 不需要权限，但受频率限制（由容器层处理）
}

/** 完整白名单：log 合法但无权限要求，不能与「未知方法」判混 */
const ALLOWED_METHODS: PluginApiMethod[] = ['getKV', 'setKV', 'capability', 'getContext', 'log']

/** 命名空间前缀：插件永远读不到主 Schema 的其他域 */
export function pluginKeyPrefix(pluginId: string): string {
  return `hf:plugin:${pluginId}:`
}

/** 把插件传入的 key 规整到自己的命名空间，拒绝跨命名空间路径 */
export function scopedKey(pluginId: string, rawKey: unknown): string {
  const prefix = pluginKeyPrefix(pluginId)
  const key = String(rawKey ?? '')
  if (!key) throw new Error('API key 不能为空')
  if (key.startsWith(prefix)) return key
  // 禁止通过 ../ 或绝对路径跳出命名空间
  if (key.includes('..') || key.includes(':')) {
    throw new Error('禁止跨命名空间访问')
  }
  return prefix + key
}

export interface ApiBrokerDeps {
  pluginId: string
  /** 唯一权限真相：store 的 granted ∩ enabled */
  hasPermission: (permission: PluginPermission) => boolean
  /** 主存储的读写（由宿主注入，插件拿不到引用） */
  getKV: <T>(key: string, fallback: T) => T
  setKV: (key: string, value: unknown) => void
  /** 能力调用由宿主决定是否放行，插件不能直接调 kernel */
  invokeCapability?: (pluginId: string, capabilityId: string, args: unknown) => unknown
  /** 审计日志（复用 sandbox/guard 的记录入口） */
  audit?: (method: PluginApiMethod, allowed: boolean, detail?: string) => void
}

/** 创建宿主侧请求处理器 */
export function createApiBroker(deps: ApiBrokerDeps): PluginRequestHandler {
  return (method, args) => {
    if (!ALLOWED_METHODS.includes(method)) {
      return Promise.reject(new Error(`未知插件 API: ${method}`))
    }
    const required = METHOD_PERMISSION[method]
    if (required && !deps.hasPermission(required)) {
      deps.audit?.(method, false, `缺少权限 ${required}`)
      return Promise.reject(new Error(`权限不足：${required}`))
    }

    try {
      let value: unknown
      switch (method) {
        case 'getKV':
          value = deps.getKV(scopedKey(deps.pluginId, args[0]), null)
          break
        case 'setKV':
          deps.setKV(scopedKey(deps.pluginId, args[0]), args[1])
          value = true
          break
        case 'capability': {
          if (!deps.invokeCapability) throw new Error('该环境不支持能力调用')
          value = deps.invokeCapability(deps.pluginId, String(args[0]), args[1] ?? {})
          break
        }
        case 'getContext':
          value = { pluginId: deps.pluginId }
          break
        case 'log':
          // 只做审计，不落地、不回显插件内容（避免日志成为任意数据通道）
          value = true
          break
        default:
          throw new Error(`未知插件 API: ${method}`)
      }
      deps.audit?.(method, true)
      return Promise.resolve(value)
    } catch (err) {
      deps.audit?.(method, false, String((err as Error)?.message ?? err))
      return Promise.reject(err)
    }
  }
}
