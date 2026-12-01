import { computed, ref } from 'vue'
import type { usePhotoDiary, PhotoEntry } from './photo-diary'
import { photoRecordId, linksOf, type IRecordRef } from './record-links'
import { buildPhotoImageKey } from './photo-diary-ref'
import { parseDataUrlMeta } from './photo-diary-analytics'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface IViewerDetailDeps {
  diary: TDiaryApi
  viewer: { open: boolean; date: string; index: number }
  getViewerEntry: () => PhotoEntry | undefined
}

/**
 * 照片日记面板「查看器详情 / 关联 / 标签编辑 / 每日一瞬」簇。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryViewerDetail({ diary, viewer, getViewerEntry }: IViewerDetailDeps) {
  /** T06-4 查看器内详情抽屉开关 */
  const viewerDetailOpen = ref(false)
  /** T5-5 关联选择弹层 + 手动刷新计数（KV 非响应式，加版本 ref 触发重算） */
  const linkPickerOpen = ref(false)
  const linkVersion = ref(0)

  // ---- T5-5 照片关联（显式按钮，非自动呈现）----
  const viewerLinkRef = computed<IRecordRef | null>(() => {
    const e = getViewerEntry()
    const img = e?.images[viewer.index]
    if (!e || !img) return null
    return { kind: 'photo', id: photoRecordId(e.date, buildPhotoImageKey(img)) }
  })
  const viewerLinkCount = computed(() => {
    linkVersion.value
    return viewerLinkRef.value ? linksOf(viewerLinkRef.value).length : 0
  })
  function openLinkPicker() {
    if (viewerLinkRef.value) linkPickerOpen.value = true
  }
  function onLinked() {
    linkVersion.value += 1
    linkPickerOpen.value = false
  }

  // A1 按图收藏：查看器当前这张的收藏态（diary.toggleFavorite 切换后 entries 响应式刷新）
  const viewerFavorite = computed(() => getViewerEntry()?.favorites?.[viewer.index] === true)

  // T06-4 照片详情：当前图的格式/体积（dataURL 静态解析）+ 所属相册名
  // ⚠️ 勿与相册簇的 currentAlbumName（当前选中相册）混淆：这里是「这张图所属的相册」
  const viewerImageMeta = computed(() => parseDataUrlMeta(getViewerEntry()?.images[viewer.index] ?? ''))
  const viewerAlbumName = computed(() => {
    const e = getViewerEntry()
    if (!e || !e.albumId) return null
    return diary.albums.value.find(a => a.id === e.albumId)?.name ?? null
  })

  // ---- T05 标签编辑（查看器内按图打标签；复用 store setImageTags / toggleImageTag）----
  const tagDraft = ref('')
  const viewerTags = computed<string[]>(() => getViewerEntry()?.tags[viewer.index] ?? [])
  function addTagToViewer() {
    const t = tagDraft.value.trim()
    if (!t) return
    diary.setImageTags(viewer.date, viewer.index, [...viewerTags.value, t])
    tagDraft.value = ''
  }
  function removeTagFromViewer(tag: string) {
    diary.setImageTags(viewer.date, viewer.index, viewerTags.value.filter(t => t !== tag))
  }

  // ---- T05 每日一瞬：把某一天的一张设为「今日一瞬」----
  function setDailyPickAt(d: string, i: number) {
    diary.setDailyPick(d, i)
  }

  return {
    viewerDetailOpen, linkPickerOpen, linkVersion,
    viewerLinkRef, viewerLinkCount, openLinkPicker, onLinked,
    viewerFavorite, viewerImageMeta, viewerAlbumName,
    tagDraft, viewerTags, addTagToViewer, removeTagFromViewer, setDailyPickAt,
  }
}
