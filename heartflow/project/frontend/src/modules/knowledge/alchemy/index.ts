// ============================================================
// 知识炼金 · 统一导出
// ============================================================
// 任意内容 → 思维导图 / 知识图谱 / 知识卡 / 书架
// 默认零行为变化：所有写入由 ArtifactTargets 显式勾选驱动。
// ============================================================

export type {
  SourceKind,
  SourceDoc,
  AlchemyOutlineItem,
  AlchemyEntity,
  AlchemyRelation,
  AlchemyCard,
  AlchemyArtifacts,
  ExtractOptions,
  ArtifactTargets,
  AlchemyResult,
} from './types'

export {
  alchemize,
  extractOutline,
  extractEntities,
  extractRelations,
  extractCards,
  normalizeDoc,
  markdownToPlainText,
  splitParagraphs,
  stableId,
} from './extract'

export {
  detectUrlKind,
  isLocalTextFile,
  imagePathsFromMarkdown,
  ingestText,
  ingestUrl,
  ingestFile,
  ingestFileContent,
  ingest,
  ingestOcrText,
} from './ingest'
export type { IngestResult, AlchemyIngestOptions } from './ingest'

export {
  isOcrEnabled,
  setOcrEnabled,
  getOcrLang,
  setOcrLang,
  recognizeImage,
  recognizeImages,
  terminateOcrWorker,
  OCR_LANG_LABELS,
} from './ocr'
export type { OcrLang, OcrInput, OcrResult } from './ocr'

export {
  EMPTY_TARGETS,
  outlineToText,
  commitMindMap,
  commitKnowledgeGraph,
  commitCards,
  commitShelf,
  commitArtifacts,
  mapToOutline,
} from './artifacts'
