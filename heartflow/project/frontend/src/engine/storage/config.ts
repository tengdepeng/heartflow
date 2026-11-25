import { loadSchema, saveSchema, snapshotRecord } from './core'
import type { AppConfig } from '../../types'
/**
 * 取配置快照（浅拷贝 ⇒ 新身份）。
 * ★ 返回新身份是必须的：stores/config.ts 用 `watch(config, ..., { deep: true })`
 *   自动落盘，而 config 是 `ref(storage.getConfig())` 初始化的。若返回缓存里的
 *   同一对象，消费方改它就会直接改到缓存（且 watch 的落盘会写回同一引用）。
 *   浅拷贝保持「改副本 → setConfig 写回」的既有语义不变。
 */
export function getConfig(): AppConfig { return snapshotRecord(loadSchema().config) as AppConfig }
export function setConfig(config: AppConfig): void { const s = loadSchema(); s.config = config; saveSchema(s) }
export function getActiveStylePack(): string | null { return loadSchema().config.activeStylePack ?? null }
export function setActiveStylePack(id: string): void { const s = loadSchema(); s.config.activeStylePack = id; saveSchema(s) }