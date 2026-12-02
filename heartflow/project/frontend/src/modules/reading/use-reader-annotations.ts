// ============================================================
// 沉浸阅读器 · 段落批注簇（INCR-523 划线/想法聚合）
// 从 ImmersiveReaderPanel.vue 抽出（注入式，annotations 由 getter 注入）
// ============================================================
import { computed, ref } from 'vue'
import type { ParagraphAnnotation } from './annotation-layer'
import type { Excerpt } from './reading-content'

export function useReaderAnnotations(getAnnotations: () => Map<number, ParagraphAnnotation> | undefined) {
  const annotations = computed(() => getAnnotations() ?? new Map<number, ParagraphAnnotation>())
  const hasAnnotations = computed(() => annotations.value.size > 0)
  const openAnnot = ref<number | null>(null)

  function annotFor(idx: number): ParagraphAnnotation | undefined {
    return annotations.value.get(idx)
  }
  function hasThoughts(idx: number): boolean {
    return (annotFor(idx)?.thoughts.length ?? 0) > 0
  }
  function badgeLabel(idx: number): string {
    const ann = annotFor(idx)
    if (!ann) return ''
    const parts: string[] = []
    if (ann.highlights.length) parts.push(`${ann.highlights.length} 条划线`)
    if (ann.thoughts.length) parts.push(`${ann.thoughts.length} 条想法`)
    return parts.join(' · ')
  }
  function badgeTitle(idx: number): string {
    return `${badgeLabel(idx)}（点击查看）`
  }
  function bubbleText(idx: number): string {
    const ann = annotFor(idx)
    if (!ann || !ann.thoughts.length) return ''
    return (ann.thoughts[0].note || '').trim()
  }
  function annotHighlights(idx: number): Excerpt[] {
    return annotFor(idx)?.highlights ?? []
  }
  function toggleAnnot(idx: number): void {
    openAnnot.value = openAnnot.value === idx ? null : idx
  }

  return {
    annotations,
    hasAnnotations,
    openAnnot,
    annotFor,
    hasThoughts,
    badgeLabel,
    badgeTitle,
    bubbleText,
    annotHighlights,
    toggleAnnot,
  }
}
