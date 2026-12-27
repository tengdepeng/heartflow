<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance capsule-room">
    <RoomLayout
      :headless="shellProps.embedded"
      title="时光胶囊"
      kicker="把此刻的心流封存，留给未来的自己开启"
      data-enter
    >

    <!-- 档案陈列 -->
    <CapsuleArchivePanel :capsules="capsule.capsules.value" />
    <!-- 胶囊库档案 · 状态分布/下一封/逾末催启/即将开启/最近开启回看（capsule/capsule-vault 引擎，INCR-218） -->
    <CapsuleVaultPanel :capsules="capsule.capsules.value" />

    <!-- 新建胶囊 -->
    <section data-enter class="capsule-create">
      <button class="hf-btn cap-btn-new" @click="showForm = !showForm">
        {{ showForm ? '收起' : '+ 封存新胶囊' }}
      </button>

      <div v-if="showForm" class="cap-form">
        <input
          v-model="form.title"
          class="cap-input"
          placeholder="胶囊标题，如「给明年今日的我」"
        aria-label="胶囊标题，如「给明年今日的我」" />
        <label class="cap-field">
          <span class="cap-label">开启日</span>
          <input v-model="form.openDate" type="date" class="cap-input" />
        </label>
        <textarea
          v-model="form.note"
          class="cap-textarea"
          rows="2"
          placeholder="封存寄语（可选）"
        aria-label="封存寄语" />
        <div class="cap-field">
          <span class="cap-label">封存笔记（可选）</span>
          <div class="cap-note-picker">
            <label
              v-for="n in recentNotes"
              :key="n.id"
              class="cap-note-opt"
            >
              <input
                type="checkbox"
                :value="n.id"
                v-model="selectedNoteIds"
              />
              <span class="cap-note-title">{{ n.title || '未命名笔记' }}</span>
            </label>
            <EmptyState v-if="recentNotes.length === 0" icon="📝" title="还没有笔记可封存" :glow="false" cta-label="" />
          </div>
        </div>
        <div class="cap-field">
          <span class="cap-label">连链封藏（可选 · 由起点笔记聚合出链/反链）</span>
          <select v-model="chainRootId" class="cap-input" data-test="cap-chain-root" aria-label="连链封藏方式" >
            <option value="">选择起点笔记…</option>
            <option v-for="n in recentNotes" :key="n.id" :value="n.id">
              {{ n.title || '未命名笔记' }}
            </option>
          </select>
          <LinkedItemsPanel
            v-if="chainRootId"
            :note-id="chainRootId"
            :notes="allNotesList"
            :selected-ids="selectedNoteIds"
            @toggle="toggleNote"
            @select-all="selectChain"
          />
        </div>
        <div class="cap-field">
          <span class="cap-label">封存照片（可选）</span>
          <EmptyState v-if="photoGroups.length === 0" icon="📷" title="还没有照片日记可封存" :glow="false" cta-label="" />
          <div v-else class="cap-photo-picker">
            <div v-for="g in photoGroups" :key="g.date" class="cap-photo-day">
              <span class="cap-photo-day-label">{{ g.date }}</span>
              <div class="cap-photo-grid">
                <button
                  v-for="p in g.photos"
                  :key="p.key"
                  type="button"
                  class="cap-photo-chip"
                  :class="{ selected: selectedPhotoKeys.includes(p.key) }"
                  :data-test="`cap-photo-pick-${p.key}`"
                  @click="togglePhoto(p.key)"
                >
                  <PhotoTile v-if="p.thumb" :src="p.thumb" class="cap-photo-thumb" :alt="`${g.date} 第 ${p.index + 1} 张`" />
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="cap-form-actions">
          <button class="hf-btn cap-btn-cancel" @click="resetForm">清空</button>
          <button class="hf-btn cap-btn-save" :disabled="!canCreate" @click="create">封存</button>
        </div>
      </div>
    </section>

    <!-- 封存中 -->
    <section data-enter class="capsule-section">
      <h3 class="cap-section-title">封存中 · {{ sealed.length }}</h3>
      <EmptyState v-if="sealed.length === 0" icon="" title="暂无封存中的胶囊" :glow="false" cta-label="" />
      <div v-for="c in sealed" :key="c.id" class="cap-card sealed">
        <div class="cap-card-head">
          <span class="cap-card-title">{{ c.title }}</span>
          <button class="hf-btn cap-btn-remove" @click="remove(c.id)" title="删除"><UiIcon name="close" /></button>
        </div>
        <p v-if="c.note" class="cap-card-note">{{ c.note }}</p>
        <div class="cap-card-meta">
          <span class="cap-countdown" :class="{ ready: capsule.isOpenable(c) }">
            {{ capsule.isOpenable(c) ? '今日可开启' : `还有 ${capsule.daysUntilOpen(c.openDate)} 天开启` }}
          </span>
          <span class="cap-open-date">开启日 {{ c.openDate }}</span>
        </div>
        <button
          class="hf-btn cap-btn-open"
          :disabled="!capsule.isOpenable(c)"
          @click="open(c.id)"
        >{{ capsule.isOpenable(c) ? '开启胶囊' : '未到开启日' }}</button>
      </div>
    </section>

    <!-- 已开启 -->
    <section data-enter class="capsule-section">
      <h3 class="cap-section-title">已开启 · {{ opened.length }}</h3>
      <EmptyState v-if="opened.length === 0" icon="" title="还没有开启过的胶囊" :glow="false" cta-label="" />
      <div v-for="c in opened" :key="c.id" class="cap-card opened">
        <div class="cap-card-head">
          <span class="cap-card-title">{{ c.title }}</span>
          <div class="cap-card-head-actions">
            <button class="hf-btn cap-btn-reseal" @click="reseal(c.id)" title="重新封存">封存</button>
            <button class="hf-btn cap-btn-remove" @click="remove(c.id)" title="删除"><UiIcon name="close" /></button>
          </div>
        </div>
        <p v-if="c.note" class="cap-card-note">{{ c.note }}</p>
        <div class="cap-items">
          <span class="cap-items-label">封存内容（{{ c.items?.length ?? 0 }}）</span>
          <ul class="cap-item-list">
            <li v-for="it in c.items" :key="it.type + it.id" class="cap-item" :data-test="`cap-item-row-${it.type}`">
              <template v-if="it.type === 'photo'">
                <PhotoTile v-if="photoThumbOf(it)" :src="photoThumbOf(it)" class="cap-item-photo" :alt="it.title" role="button" tabindex="0" :aria-label="`查看照片 ${it.title || ''}`" data-test="cap-item-photo" @click="openPhoto(photoFullOf(it))" @keydown.enter.prevent="openPhoto(photoFullOf(it))" @keydown.space.prevent="openPhoto(photoFullOf(it))" />
                <span v-else class="cap-item-type">📷</span>
                <span class="cap-item-title">{{ it.title || '（无标题）' }}</span>
                <button
                  class="cap-item-remove"
                  @click="removeItem(c.id, it.type, it.id)"
                  title="移除"
                >×</button>
              </template>
              <template v-else>
                <span class="cap-item-type">{{ it.type === 'note' ? '📝' : '💎' }}</span>
                <span class="cap-item-title">{{ it.title || '（无标题）' }}</span>
                <button
                  class="cap-item-remove"
                  @click="removeItem(c.id, it.type, it.id)"
                  title="移除"
                >×</button>
              </template>
            </li>
            <li v-if="(c.items?.length ?? 0) === 0"><EmptyState icon="" title="空胶囊" :glow="false" cta-label="" /></li>
          </ul>
        </div>
        <div class="cap-card-meta">
          <span class="cap-opened-at">开启于 {{ formatDate(c.openedAt) }}</span>
        </div>
      </div>
    </section>

    <Teleport to="body">
      <div v-if="photoViewer.open" class="cap-photo-viewer" role="dialog" aria-modal="true" aria-label="照片预览" @click="closePhoto">
        <img :src="photoViewer.src" class="cap-photo-viewer-img" alt="照片胶囊" @click.stop />
      </div>
    </Teleport>
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
const shellProps = defineProps<{ embedded?: boolean }>()
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { ref, computed, reactive } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useTimeCapsule, type CapsuleItemRef, type CapsuleItemType } from '../modules/capsule'
import { getNoteStore } from '../modules/note'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import { resolvePhotoRef } from '../modules/anchor/photo-diary-ref'
import CapsuleArchivePanel from '../components/CapsuleArchivePanel.vue'
import CapsuleVaultPanel from '../components/CapsuleVaultPanel.vue'
import LinkedItemsPanel from '../components/LinkedItemsPanel.vue'
import PhotoTile from '../components/PhotoTile.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const capsule = useTimeCapsule()
const noteStore = getNoteStore()
const diary = usePhotoDiary()
diary.load()

const showForm = ref(false)
const form = ref({ title: '', openDate: '', note: '' })
const selectedNoteIds = ref<string[]>([])
const selectedPhotoKeys = ref<string[]>([])
/** 连链封藏起点笔记 id（空表示未启用连链封藏） */
const chainRootId = ref('')

/** 照片日记按日期分组，供「封存照片」选择器使用 */
const photoGroups = computed(() =>
  diary
    .allDates()
    .map(date => {
      const entry = diary.getByDate(date)
      if (!entry) return null
      return {
        date,
        photos: entry.thumbs.map((thumb, i) => ({
          key: `${date}__${i}`,
          thumb: thumb || entry.images[i] || '',
          index: i,
        })),
      }
    })
    .filter(
      (g): g is { date: string; photos: { key: string; thumb: string; index: number }[] } => g !== null,
    ),
)

function togglePhoto(key: string) {
  if (selectedPhotoKeys.value.includes(key)) {
    selectedPhotoKeys.value = selectedPhotoKeys.value.filter(k => k !== key)
  } else {
    selectedPhotoKeys.value = [...selectedPhotoKeys.value, key]
  }
}

const recentNotes = computed(() =>
  noteStore.allNotes.value.slice(0, 20).map(n => ({ id: n.id, title: n.title })),
)

/** 全量笔记（连链封藏聚合的死链判定与标题回填用，含归档笔记） */
const allNotesList = computed(() => noteStore.allNotes.value)

/** 勾选/取消勾选单个笔记（连链面板与笔记选择器共用同一选择集） */
function toggleNote(id: string) {
  if (selectedNoteIds.value.includes(id)) {
    selectedNoteIds.value = selectedNoteIds.value.filter(x => x !== id)
  } else {
    selectedNoteIds.value = [...selectedNoteIds.value, id]
  }
}

/** 整链加入封存（幂等合并，不重复） */
function selectChain(ids: string[]) {
  selectedNoteIds.value = [...new Set([...selectedNoteIds.value, ...ids])]
}

const canCreate = computed(
  () => form.value.title.trim().length > 0 && form.value.openDate.length > 0,
)

const sealed = capsule.sealed
const opened = capsule.opened

function resetForm() {
  form.value = { title: '', openDate: '', note: '' }
  selectedNoteIds.value = []
  selectedPhotoKeys.value = []
  chainRootId.value = ''
}

function create() {
  if (!canCreate.value) return
  const noteItems: CapsuleItemRef[] = selectedNoteIds.value.map(id => {
    const n = noteStore.getNoteById(id)
    return { type: 'note', id, title: n?.title || '未命名笔记' }
  })
  const photoItems: CapsuleItemRef[] = selectedPhotoKeys.value.map(key => {
    const [date, idxStr] = key.split('__')
    const index = Number(idxStr)
    const entry = diary.getByDate(date)
    const cap = entry?.captions[index] || ''
    return {
      type: 'photo',
      id: key,
      title: `📷 照片 · ${date} · 第 ${index + 1} 张${cap ? ' · ' + cap : ''}`,
      photoRef: { date, index },
    }
  })
  capsule.createCapsule(form.value.title, form.value.openDate, [...noteItems, ...photoItems], form.value.note)
  resetForm()
  showForm.value = false
}

function open(id: string) {
  capsule.openCapsule(id)
}

function reseal(id: string) {
  capsule.resealCapsule(id)
}

function remove(id: string) {
  capsule.removeCapsule(id)
}

function removeItem(id: string, type: CapsuleItemType, itemId: string) {
  capsule.removeItem(id, type, itemId)
}

function photoThumbOf(it: CapsuleItemRef): string {
  if (it.type !== 'photo' || !it.photoRef) return ''
  // 抗下标漂移：优先按 imageKey 精确命中，找不到才退回 index（越界钳制）
  const hit = resolvePhotoRef(diary.entries.value, it.photoRef)
  return hit ? hit.thumb || hit.image : ''
}

function photoFullOf(it: CapsuleItemRef): string {
  if (it.type !== 'photo' || !it.photoRef) return ''
  const hit = resolvePhotoRef(diary.entries.value, it.photoRef)
  return hit ? hit.image : ''
}

const photoViewer = reactive({ open: false, src: '' })
function openPhoto(src: string) {
  if (!src) return
  photoViewer.src = src
  photoViewer.open = true
}
function closePhoto() {
  photoViewer.open = false
}
useEscapeDismiss(() => photoViewer.open, closePhoto)

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
</script>

<style scoped>
.capsule-room {
  min-height: 100%;
  background: transparent;
  color: var(--bg-elevated);
}
  .capsule-room :deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
}
.orn-line {
  width: 60px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(124, 108, 240, 0.3), transparent);
}
.orn-diamond { color: rgba(124, 108, 240, 0.5); font-size: var(--hf-f-xs); }

.capsule-title {
  text-align: center;
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-regular);
  margin: var(--hf-s-md) 0 var(--hf-s-xs);
}
.header-kicker {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.52);
  letter-spacing: 2px;
  margin-bottom: var(--hf-s-2xl);
}

.capsule-create { max-width: 640px; margin: 0 auto var(--hf-s-3xl); }
.cap-btn-new {
  width: 100%;
  padding: var(--hf-s-md);
  border: 1px dashed rgba(var(--accent-rgb), .4);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), .06);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.8);
  cursor: pointer;
  font-size: var(--hf-f-base);
  transition: background var(--hf-motion-md);
}
.cap-btn-new:hover { background: rgba(var(--accent-rgb), .14); }

.cap-form {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.cap-input, .cap-textarea {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.25);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.9);
  font-size: var(--hf-f-base);
  box-sizing: border-box;
}
.cap-textarea { resize: vertical; }
.cap-field { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.cap-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.45); }

.cap-note-picker {
  max-height: 160px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.2);
}
.cap-note-opt {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7);
  cursor: pointer;
}
.cap-note-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cap-form-actions { display: flex; justify-content: flex-end; gap: var(--hf-s-sm); }
.cap-btn-cancel, .cap-btn-save {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: none;
  cursor: pointer;
  font-size: var(--hf-f-base);
}
.cap-btn-cancel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7); }
.cap-btn-save { background: var(--accent-purple); color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
.cap-btn-save:disabled { opacity: 0.4; cursor: not-allowed; }

.capsule-section { max-width: 640px; margin: 0 auto var(--hf-s-2xl); }
.cap-section-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
  letter-spacing: 1px;
  margin: 0 0 var(--hf-s-md);
  padding-bottom: var(--hf-s-xs);
  border-bottom: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}

.cap-card {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  margin-bottom: var(--hf-s-md);
}
.cap-card.sealed { border-color: rgba(var(--accent-rgb), .25); }
.cap-card.opened { border-color: rgba(var(--success-rgb), .25); }

.cap-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.cap-card-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.9); }
.cap-card-head-actions { display: flex; gap: var(--hf-s-sm); }
.cap-card-note { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5); margin: var(--hf-s-sm) 0 0; }

.cap-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55);
}
.cap-countdown { color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }
.cap-countdown.ready { color: var(--success); }

.cap-btn-open {
  margin-top: var(--hf-s-md);
  width: 100%;
  padding: var(--hf-s-sm);
  border: none;
  border-radius: var(--hf-r-sm);
  background: var(--accent-purple);
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  cursor: pointer;
  font-size: var(--hf-f-base);
}
.cap-btn-open:disabled { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.35); cursor: not-allowed; }

.cap-btn-reseal {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--hf-surface);
  cursor: pointer;
  font-size: var(--hf-f-xs);
}
.cap-btn-remove {
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.35);
  font-size: var(--hf-f-md);
  cursor: pointer;
}
.cap-btn-remove:hover { color: var(--danger); }

.cap-items { margin-top: var(--hf-s-sm); }
.cap-items-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }
.cap-item-list { list-style: none; margin: var(--hf-s-xs) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.cap-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--bg-surface);
}
.cap-item-title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cap-item-remove {
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
  cursor: pointer;
  font-size: var(--hf-f-base);
}
.cap-item-remove:hover { color: #f87171; }
.cap-opened-at { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.4); }

/* 封存照片选择器 */
.cap-photo-picker { display: flex; flex-direction: column; gap: var(--hf-s-sm); max-height: 220px; overflow-y: auto; padding: var(--hf-s-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); border-radius: var(--hf-r-sm); background: rgba(0, 0, 0, 0.2); }
.cap-photo-day { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.cap-photo-day-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.45); }
.cap-photo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: var(--hf-s-xs); }
.cap-photo-chip {
  padding: 0;
  border: 2px solid transparent;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  cursor: pointer;
  overflow: hidden;
  aspect-ratio: 1 / 1;
  transition: border-color var(--hf-motion-sm);
}
.cap-photo-chip.selected { border-color: var(--accent-purple); }
.cap-photo-chip:hover { border-color: rgba(160, 124, 140, 0.5); }
.cap-photo-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }

/* 已开启胶囊内的照片缩略图 */
.cap-item-photo { width: 48px; height: 48px; object-fit: cover; border-radius: var(--hf-r-xs); cursor: zoom-in; flex-shrink: 0; }

/* 照片放大查看器 */
.cap-photo-viewer {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-dialog);
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.82);
  cursor: zoom-out;
}
.cap-photo-viewer-img { max-width: 90vw; max-height: 90vh; border-radius: var(--hf-r-md); box-shadow: var(--hf-shadow-xl); }
</style>
