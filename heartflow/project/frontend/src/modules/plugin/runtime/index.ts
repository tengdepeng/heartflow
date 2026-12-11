// ============================================================
// 插件运行时 · barrel（只 re-export 叶子模块，禁止反向 import bridge）
// ============================================================

export { createIframeHost } from './iframe-host'
export { createApiBroker, pluginKeyPrefix, scopedKey } from './api-broker'
export { parsePluginFile, validateImportedPlugin, savePluginCode, loadPluginCode, deletePluginCode } from './local-import'
export {
  startPlugin,
  stopPlugin,
  stopAllPlugins,
  isRunning,
  emitToPlugin,
  setPermissionResolver,
  setRuntimeErrorReporter,
  __resetRuntimeManager,
} from './plugin-runtime-manager'
export type {
  IframeHost,
  PluginApiMethod,
  PluginInboundMessage,
  PluginOutboundMessage,
  PluginRequestHandler,
} from './types'
