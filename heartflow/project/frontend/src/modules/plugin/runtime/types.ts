// ============================================================
// 插件运行时 · iframe sandbox 消息协议类型
// 宿主 ↔ 插件只允许通过 postMessage 传递下列结构；
// 插件运行在 opaque origin，无法直接访问宿主 DOM/storage。
// ============================================================

/** 插件可调用的白名单 API 方法名 */
export type PluginApiMethod = 'getKV' | 'setKV' | 'capability' | 'log' | 'getContext'

/** 插件 → 宿主：调用请求 */
export interface PluginRequestMessage {
  __hf: true
  id: string
  method: PluginApiMethod
  args: unknown[]
}

/** 宿主 → 插件：调用响应 */
export interface PluginResponseMessage {
  __hf: true
  id: string
  ok: boolean
  value?: unknown
  error?: string
}

/** 宿主 → 插件：事件派发 */
export interface PluginEventMessage {
  __hf: true
  type: 'event'
  event: string
  payload: unknown
}

/** 插件 → 宿主：就绪 / 错误通知 */
export interface PluginSignalMessage {
  __hf: true
  type: 'ready' | 'error'
  message?: string
}

export type PluginInboundMessage = PluginRequestMessage | PluginSignalMessage
export type PluginOutboundMessage = PluginResponseMessage | PluginEventMessage

/** 宿主侧请求处理器（由 api-broker 实现） */
export type PluginRequestHandler = (
  method: PluginApiMethod,
  args: unknown[],
) => Promise<unknown> | unknown

/** iframe 容器句柄 */
export interface IframeHost {
  pluginId: string
  iframe: HTMLIFrameElement
  /** 插件初始化完成（srcdoc 引导脚本发出 ready） */
  ready: Promise<void>
  /** 宿主向插件派发事件（仅限 manifest 声明的 hooks） */
  sendEvent(event: string, payload?: unknown): void
  /** 移除 iframe、注销消息监听，插件代码随之终止 */
  destroy(): void
}
