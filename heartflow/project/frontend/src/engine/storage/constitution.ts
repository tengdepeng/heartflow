import { loadSchema, saveSchema, snapshotRecord } from './core'
import type { Constitution } from '../../types'
/**
 * 取宪法快照（浅拷贝 ⇒ 新身份）。
 * ★ stores/constitution.ts 的 loadConstitution() 会**就地改**返回对象
 *   （`stored.immutableRules = [...]`、`stored.preamble = ...`）⇒ 必须返回副本，
 *   否则会直接改到缓存里的宪法对象（且这些改动本不该自动落盘）。
 */
export function getConstitution(): Constitution | null { return snapshotRecord(loadSchema().constitution) as Constitution | null }
export function setConstitution(constitution: Constitution): void { const s = loadSchema(); s.constitution = constitution; saveSchema(s) }