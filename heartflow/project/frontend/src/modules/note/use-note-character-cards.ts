// 笔记编辑器 · G10 角色/场景卡（默认关，本地持久化 hf:note:character-cards:on）
// 从 NoteEditor.vue 抽出；notes / 当前笔记 id getter 注入。卡片数组单独 KV，不共用开关键。
import { ref, watch, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import type { Note } from '../../types'
import { askPrompt } from '../../composables/usePrompt'

const CARDS_ON_KEY = 'hf:note:character-cards:on'
const CARDS_KEY = 'hf:note:character-cards'

interface ICharacterCard {
  id: string
  name: string
  kind: 'character' | 'scene' | 'other'
  role?: string
  desc?: string
  relatedNoteIds: string[]
  createdAt: string
}

export interface INoteCardsCtx {
  notes: Ref<Note[]>
  getNoteId: () => string | undefined
}

export function useNoteCharacterCards(ctx: INoteCardsCtx) {
  const { notes, getNoteId } = ctx
  const characterCardsOn = ref<boolean>(storage.getKV(CARDS_ON_KEY, false))
  watch(characterCardsOn, (v) => storage.setKV(CARDS_ON_KEY, v))
  const characterCards = ref<ICharacterCard[]>(storage.getKV(CARDS_KEY, []))
  watch(characterCards, (v) => storage.setKV(CARDS_KEY, v), { deep: true })

  /** 新增卡片（名称经站内输入框获取，默认 kind=character） */
  async function addCharacterCard(): Promise<void> {
    const raw = await askPrompt('卡片名称（角色 / 场景名）', { title: '新建卡片', defaultValue: '' })
    if (raw === null) return
    const name = raw.trim()
    if (!name) return
    const card: ICharacterCard = {
      id: 'cc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name,
      kind: 'character',
      relatedNoteIds: [],
      createdAt: new Date().toISOString(),
    }
    characterCards.value = [...characterCards.value, card]
  }

  function deleteCharacterCard(id: string): void {
    characterCards.value = characterCards.value.filter(c => c.id !== id)
  }

  /** 关联当前笔记（去重） */
  function linkCurrentNote(card: ICharacterCard): void {
    const noteId = getNoteId()
    if (!noteId) return
    if (card.relatedNoteIds.includes(noteId)) return
    const updated: ICharacterCard = { ...card, relatedNoteIds: [...card.relatedNoteIds, noteId] }
    characterCards.value = characterCards.value.map(c => c.id === card.id ? updated : c)
  }

  function unlinkNote(card: ICharacterCard, noteId: string): void {
    const updated: ICharacterCard = { ...card, relatedNoteIds: card.relatedNoteIds.filter(id => id !== noteId) }
    characterCards.value = characterCards.value.map(c => c.id === card.id ? updated : c)
  }

  function noteTitleById(id: string): string {
    const n = notes.value.find(x => x.id === id)
    return n ? (n.title || '未命名笔记') : '（已删除）'
  }

  return {
    characterCardsOn, characterCards,
    addCharacterCard, deleteCharacterCard, linkCurrentNote, unlinkNote, noteTitleById,
  }
}
