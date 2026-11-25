import { loadSchema, saveSchema, snapshotList } from './core'
import type { Note } from '../../types'
export function getNotes(): Note[] { return snapshotList(loadSchema().notes) }
export function setNotes(notes: Note[]): void { const s = loadSchema(); s.notes = notes; saveSchema(s) }