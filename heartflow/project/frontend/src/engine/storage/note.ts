import { loadSchema, saveSchema, snapshotList } from './core'
import type { Note } from '../../types'
import { readNotes } from '../../modules/entry/entry-read'
export function getNotes(): Note[] { return readNotes(snapshotList(loadSchema().notes)) }
export function setNotes(notes: Note[]): void { const s = loadSchema(); s.notes = notes; saveSchema(s) }