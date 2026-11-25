import { loadSchema, saveSchema, snapshotList } from './core'
import type { Anchor } from '../../modules/anchor/types'
export function getAnchors(): Anchor[] { return snapshotList(loadSchema().anchors) }
export function setAnchors(anchors: Anchor[]): void { const s = loadSchema(); s.anchors = anchors; saveSchema(s) }