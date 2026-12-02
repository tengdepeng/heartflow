// ============================================================
// 共鸣协议层 · 注册表 & 统一导出
// 第二层架构：管理所有模块的注册、发现、通信
// 不实现具体功能，只提供注册表机制
// ============================================================


// ---- 重新导出所有接口类型 ----

export * from './types'
export * from './interaction'
export * from './capability'
export * from './ai'
export * from './knowledge'
export * from './data-transfer'
export * from './automation'
export * from './thread'
export * from './extension'

// ---- 共鸣协议注册表（单例实现） ----

export { useResonance, defineModule, success, failure } from './resonance-store'

// ---- 健康监控与版本管理 ----
export { useResonanceEnhanced, CURRENT_PROTOCOL_VERSION, DEFAULT_RECOVERY_STRATEGY } from './health-monitor'
export type {
  ProtocolVersion,
  VersionMigration,
  BridgeHealth,
  RecoveryStrategy,
  ErrorEvent,
  HealthReport,
} from './health-monitor'