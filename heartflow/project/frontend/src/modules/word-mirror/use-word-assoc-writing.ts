import { ref, type Ref } from 'vue'
import type { WordItem } from './word-mirror-store'

export interface TWordAssocWritingDeps {
  words: Ref<WordItem[]>
  wordAssoc: ReturnType<typeof import('./word-association')['useWordAssociation']>
  writingEnhance: ReturnType<typeof import('./writing-enhance')['useWritingEnhance']>
}

/** 联想网络 + 写作增强 */
export function useWordAssocWriting(deps: TWordAssocWritingDeps) {
  const { words, wordAssoc, writingEnhance } = deps
  const assocSeed = ref('')
  const assocGraph = ref<any>(null)
  const assocClusters = ref<any[]>([])
  const writingText = ref('')
  const selectedTemplate = ref<any>(null)
  const writingResult = ref<any>(null)

  function toEntries() {
    return words.value.map(w => ({
      id: w.id, word: w.word, definition: w.definition,
      proficiency: Math.min(Math.max(w.proficiency, 1), 5) as 1 | 2 | 3 | 4 | 5,
      createdAt: w.createdAt, tags: [] as string[], favorite: w.favorite, reviewCount: 0,
    }))
  }
  function buildAssocGraph() {
    const seed = assocSeed.value.trim()
    if (!seed) return
    const graph = wordAssoc.buildGraph(seed, toEntries())
    assocGraph.value = graph
    assocClusters.value = wordAssoc.getClusters(graph)
  }
  function getRelationColor(relation: string): string {
    const meta = (wordAssoc as any).ASSOCIATION_RELATION_META?.[relation]
    return meta?.color ?? 'rgba(255,255,255,0.5)'
  }
  function analyzeWriting() {
    const text = writingText.value.trim()
    if (!text) return
    const session = writingEnhance.createSession(
      '即时分析', text, selectedTemplate.value?.category ?? 'daily', selectedTemplate.value?.id,
    )
    const analysis = writingEnhance.analyzeWriting(session, toEntries())
    const score = writingEnhance.scoreWriting(analysis)
    writingResult.value = { analysis, score }
  }

  return {
    assocSeed, assocGraph, assocClusters, writingText, selectedTemplate, writingResult,
    buildAssocGraph, getRelationColor, analyzeWriting,
  }
}
