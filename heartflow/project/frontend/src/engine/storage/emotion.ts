import { loadSchema, saveSchema, snapshotList } from './core'
import type { EmotionRecord } from '../../types'
import { readEmotions } from '../../modules/entry/entry-read'
export function getEmotions(): EmotionRecord[] { return readEmotions(snapshotList(loadSchema().emotions)) }
export function setEmotions(emotions: EmotionRecord[]): void { const s = loadSchema(); s.emotions = emotions; saveSchema(s) }