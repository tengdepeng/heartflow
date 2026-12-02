// ============================================================
// 心流工坊 · AI 引擎主类
// P3: AI 引擎 — 核心编排器
// ============================================================

export { aiEngine } from './ai-engine'

// ---- 便捷导出 ----

export { makeConversationId } from './memory'
export { getAIEngineConfig, isAIEngineEnabled, hasUsableProvider } from './config'
export type { AIMessage, AIResponse, AIEngineConfig, AIMemoryConfig, AIPromptTemplate, AIStreamCallbacks } from './types'

// ---- AI 引擎增强 ----
export { ModelManager, modelManager } from './model-manager'
export type { ModelEntry, FallbackStrategy, FallbackPolicy, ModelQuota } from './model-manager'
export { StreamOptimizer, DEFAULT_STREAM_CONFIG } from './stream-optimizer'
export type { StreamConfig, StreamStats } from './stream-optimizer'

// ---- Tauri AI 提供商 ----
export { TauriAIProvider, createTauriAIProvider } from './tauri-provider'

// ---- AI 桥接层 ----
// 注意：useAIBridge 不再经本 barrel 再导出，以消除 index ↔ ai-bridge 的循环依赖。
// 需要使用时请直接从 './ai-bridge' 导入；aiEngine 等核心导出仍在此保留。