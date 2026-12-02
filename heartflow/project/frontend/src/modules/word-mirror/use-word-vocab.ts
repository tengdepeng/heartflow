import { computed, ref, type Ref } from 'vue'
import type { WordItem } from './word-mirror-store'
import type { WordEntry } from './types'
import { nextReviewState } from './spaced-repetition'

type TVocab = ReturnType<typeof import('./personal-vocabulary')['usePersonalVocabulary']>

export interface WordGroup {
  key: string
  label: string
  count: number
  items: WordItem[]
  expanded: boolean
}

export interface TWordVocabDeps {
  words: Ref<WordItem[]>
  saveWords: () => void
  vocab: TVocab
  dueWords: (words: WordItem[], now: number) => WordItem[]
}

/** 词汇管理：CRUD / 统计 / 画像 / 筛选分组 / 间隔重复 */
export function useWordVocab(deps: TWordVocabDeps) {
  const { words, saveWords, vocab, dueWords } = deps
  const newWord = ref('')
  const newDef = ref('')
  const searchQuery = ref('')
  const filterProficiency = ref('')
  const groupExpanded: Record<string, boolean> = { learning: true, memorized: false, favorites: false }

  const dueList = computed(() => dueWords(words.value, Date.now()))
  const wordEntries = computed<WordEntry[]>(() =>
    words.value.map(w => ({
      id: w.id, word: w.word, definition: w.definition,
      proficiency: w.proficiency as WordEntry['proficiency'], favorite: w.favorite,
      tags: [], createdAt: w.createdAt, lastReviewedAt: w.lastReviewedAt, reviewCount: 0,
    })),
  )
  const stats = computed(() => {
    const total = words.value.length
    const memorized = words.value.filter(w => w.proficiency >= 5 && !w.favorite).length
    const learning = words.value.filter(w => w.proficiency < 5 && !w.favorite).length
    const today = words.value.filter(w => {
      const d = new Date(w.createdAt); const now = new Date()
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    }).length
    return { total, memorized, learning, today }
  })
  const vocabProfile = computed(() => {
    if (!words.value.length) return null
    return vocab.getProfile(toEntries(words.value))
  })
  const vocabProgress = computed(() => {
    if (!words.value.length) return null
    return vocab.getProgress(toEntries(words.value))
  })
  const filteredWords = computed(() => words.value.filter(w => {
    const matchSearch = !searchQuery.value
      || w.word.toLowerCase().includes(searchQuery.value.toLowerCase())
      || w.definition.toLowerCase().includes(searchQuery.value.toLowerCase())
    if (!matchSearch) return false
    if (filterProficiency.value === 'memorized' && w.proficiency < 5) return false
    if (filterProficiency.value === 'learning' && w.proficiency >= 5) return false
    if (filterProficiency.value === 'favorites' && !w.favorite) return false
    return true
  }))
  const displayGroups = computed<WordGroup[]>(() => {
    const learning: WordItem[] = []
    const memorized: WordItem[] = []
    const favorites: WordItem[] = []
    for (const w of filteredWords.value) {
      if (w.favorite) favorites.push(w)
      else if (w.proficiency >= 5) memorized.push(w)
      else learning.push(w)
    }
    const sortByTime = (a: WordItem, b: WordItem) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    learning.sort(sortByTime); memorized.sort(sortByTime); favorites.sort(sortByTime)
    return [
      { key: 'learning', label: '学习中', count: learning.length, items: learning, expanded: groupExpanded.learning },
      { key: 'memorized', label: '熟记', count: memorized.length, items: memorized, expanded: groupExpanded.memorized },
      { key: 'favorites', label: '收藏', count: favorites.length, items: favorites, expanded: groupExpanded.favorites },
    ]
  })

  function toEntries(list: WordItem[]): WordEntry[] {
    return list.map(w => ({
      id: w.id, word: w.word, definition: w.definition,
      proficiency: Math.min(Math.max(w.proficiency, 1), 5) as 1 | 2 | 3 | 4 | 5,
      createdAt: w.createdAt, tags: [] as string[], favorite: w.favorite, reviewCount: 0,
    }))
  }
  function toggleGroup(key: string) { groupExpanded[key] = !groupExpanded[key] }
  function addWord() {
    const word = newWord.value.trim()
    if (!word) return
    words.value.push({
      id: `wm_${Date.now()}`, word, definition: newDef.value.trim(), proficiency: 1,
      favorite: false, createdAt: new Date().toISOString(), lastReviewedAt: new Date().toISOString(),
    })
    saveWords()
    newWord.value = ''; newDef.value = ''
  }
  function upgradeProficiency(id: string) {
    const item = words.value.find(w => w.id === id)
    if (!item || item.proficiency >= 5) return
    item.proficiency = Math.min(item.proficiency + 1, 5)
    item.lastReviewedAt = new Date().toISOString()
    saveWords()
  }
  function reviewWord(id: string) {
    const item = words.value.find(w => w.id === id)
    if (!item) return
    const next = nextReviewState(item, Date.now())
    item.proficiency = next.proficiency
    item.lastReviewedAt = next.lastReviewedAt
    saveWords()
  }
  function toggleFavorite(id: string) {
    const item = words.value.find(w => w.id === id)
    if (!item) return
    item.favorite = !item.favorite
    saveWords()
  }
  function deleteWord(id: string) {
    words.value = words.value.filter(w => w.id !== id)
    saveWords()
  }

  return {
    newWord, newDef, searchQuery, filterProficiency, dueList, wordEntries, stats,
    vocabProfile, vocabProgress, filteredWords, displayGroups,
    toggleGroup, addWord, upgradeProficiency, reviewWord, toggleFavorite, deleteWord,
  }
}
