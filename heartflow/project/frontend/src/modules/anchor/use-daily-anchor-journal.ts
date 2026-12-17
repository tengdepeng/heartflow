import { ref, computed } from 'vue'
import type { useAnchor } from './index'
import type { Anchor } from './types'
import { useAnchorJournals, type AnchorJournal as LegacyJournal } from './anchor-journals'
import { useAnchorJournal } from './anchor-journal'

type TAnchorApi = ReturnType<typeof useAnchor>
type TJournalStore = ReturnType<typeof useAnchorJournals>

/**
 * 每日锚点页「手札日记」交互状态机。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * anchor 为模块级单例由视图注入；relatedAnchorId / scopedAnchors 传 getter，
 * 避开视图后置声明带来的 TDZ，并保留原 computed 的惰性求值语义。
 */
export function useDailyAnchorJournal(
  anchor: TAnchorApi,
  relatedAnchorId: () => string | null,
  scopedAnchors: () => Anchor[],
  journalStore: TJournalStore = useAnchorJournals(),
) {
  const journals = journalStore.items
  journalStore.load()
  // 「手札回溯」需同时看到两套手札数据：旧版精简手札（anchor_journals）
  // 与 AnchorJournalPanel 使用的完整手札（hf:anchor_journals），否则新写的手札永远不出现在回溯里。
  const modernJournalApi = useAnchorJournal()
  const retroJournals = computed<LegacyJournal[]>(() => {
    const modern: LegacyJournal[] = modernJournalApi.getAll().map(j => ({
      anchorId: j.anchorId,
      content: j.content,
      createdAt: j.createdAt,
      updatedAt: j.updatedAt,
      ...(j.title ? { title: j.title } : {}),
      ...(j.mood ? { mood: j.mood } : {}),
    }))
    const seen = new Set(modern.map(j => `${j.anchorId}|${j.createdAt}`))
    const legacy = journals.value.filter(j => !seen.has(`${j.anchorId}|${j.createdAt}`))
    return [...modern, ...legacy]
  })
  const selectedJournalAnchorId = ref<string | null>(null)
  const journalDraft = ref('')
  const journalSavedHint = ref('')
  /** G1：手札关联地点 id（地图室地点），空串代表不关联；默认关零行为变化 */
  const journalLocationId = ref('')

  const activeJournalAnchorText = computed(() => {
    if (!selectedJournalAnchorId.value) return ''
    const a = scopedAnchors().find(an => an.id === selectedJournalAnchorId.value)
    return a ? a.text : ''
  })

  const relatedAnchorText = computed(() => {
    if (!relatedAnchorId()) return ''
    const a = anchor.allAnchors.value.find(an => an.id === relatedAnchorId())
    return a ? a.text : ''
  })

  function toggleJournal(anchorId: string) {
    if (selectedJournalAnchorId.value === anchorId) {
      selectedJournalAnchorId.value = null
      return
    }
    selectedJournalAnchorId.value = anchorId
    const existing = journals.value.find(j => j.anchorId === anchorId)
    journalDraft.value = existing ? existing.content : ''
    journalLocationId.value = existing?.locationId ?? ''
    journalSavedHint.value = ''
  }

  function saveJournal() {
    if (!selectedJournalAnchorId.value) return
    const idx = journals.value.findIndex(j => j.anchorId === selectedJournalAnchorId.value)
    const locationId = journalLocationId.value.trim()
    if (idx >= 0) {
      journals.value[idx]!.content = journalDraft.value
      journals.value[idx]!.updatedAt = new Date().toISOString()
      if (locationId) journals.value[idx]!.locationId = locationId
      else delete journals.value[idx]!.locationId
    } else {
      journals.value.push({
        anchorId: selectedJournalAnchorId.value,
        content: journalDraft.value,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(locationId ? { locationId } : {}),
      })
    }
    journalStore.save()
    journalSavedHint.value = '已保存'
    setTimeout(() => { journalSavedHint.value = '' }, 2000)
  }

  // 照片日记 → 手札回流：写入该日锚点手札，附照片引用
  function onSendPhotoToJournal(payload: { date: string; index: number }) {
    const { date, index } = payload
    const anchorId = anchor.allAnchors.value.find(a => a.targetDate === date)?.id
    if (!anchorId) return // 该日尚无锚点，不强行写入
    const now = new Date().toISOString()
    journals.value.push({
      anchorId,
      content: `📷 照片手札 · ${date} · 第 ${index + 1} 张`,
      photoRef: [{ date, index }],
      createdAt: now,
      updatedAt: now,
    })
    journalStore.save()
  }

  return {
    journals,
    retroJournals,
    selectedJournalAnchorId,
    journalDraft,
    journalSavedHint,
    journalLocationId,
    activeJournalAnchorText,
    relatedAnchorText,
    toggleJournal,
    saveJournal,
    onSendPhotoToJournal,
  }
}
