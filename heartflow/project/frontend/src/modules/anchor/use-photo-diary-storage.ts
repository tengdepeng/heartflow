import { computed, ref, watch } from 'vue'
import { askConfirm } from '../../composables/useConfirm'
import {
  getTrashRetentionDays,
  setTrashRetentionDays,
  type usePhotoDiary,
  type PhotoTrashItem,
} from './photo-diary'
import { photoDiaryUsage, type IPhotoDuplicateGroup, type IPhotoUsageBreakdown } from './photo-diary-analytics'
import type { IPhotoStorageDetail } from './photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>
type TViewMode = 'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'

export interface IStorageDeps {
  diary: TDiaryApi
  /** 视图模式由视图持有（多个簇共用），以 getter 注入 */
  getViewMode: () => TViewMode
}

/**
 * 照片日记面板「回收站 / 查重清理 / 存储用量」逻辑。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryStorage(deps: IStorageDeps) {
  const { diary, getViewMode } = deps

  // ---- 回收站（软删除）----
  const trash = diary.trash
  const trashList = computed<PhotoTrashItem[]>(() => trash.value)
  const trashCount = computed(() => trash.value.length)
  const retentionDays = ref(getTrashRetentionDays())
  function onRetentionChange(days: number) {
    retentionDays.value = setTrashRetentionDays(days)
  }
  function restoreTrash(id: string) {
    diary.restoreTrashItem(id)
  }
  function purgeTrash(id: string) {
    diary.purgeTrashItem(id)
  }
  async function emptyTrashAll() {
    if (!(await askConfirm('清空回收站将永久删除其中的照片，确定？', { danger: true }))) return
    diary.emptyTrash()
  }

  // ---- T06-2 重复照片清理：保留每组 keep，其余批量软删进回收站 ----
  function onPurgeDuplicates(groups: IPhotoDuplicateGroup[]) {
    diary.purgeDuplicates(groups)
  }

  // ---- T06-3 存储用量管理：用量分项（纯函数）+ 实测快照（store action）----
  const photoUsage = computed<IPhotoUsageBreakdown>(() => photoDiaryUsage(diary.entries.value))
  const storageDetail = ref<IPhotoStorageDetail>(diary.photoStorageDetail())
  function refreshStorageDetail() {
    storageDetail.value = diary.photoStorageDetail()
  }
  // 进入 storage 模式 / entries 变化（在 storage 模式下）时自动刷新实测值。
  // ⚠️ trash 一并监听：清空回收站只改 trash 不改 entries，不监听则「回收站占用」
  //    在用户点完清理后仍是旧值（本视图自己引导的操作，不能不刷新）。
  watch(getViewMode, (m) => {
    if (m === 'storage') refreshStorageDetail()
  })
  watch(
    () => diary.entries.value,
    () => {
      if (getViewMode() === 'storage') refreshStorageDetail()
    },
  )
  watch(
    () => diary.trash.value,
    () => {
      if (getViewMode() === 'storage') refreshStorageDetail()
    },
  )

  return {
    trash,
    trashList,
    trashCount,
    retentionDays,
    onRetentionChange,
    restoreTrash,
    purgeTrash,
    emptyTrashAll,
    onPurgeDuplicates,
    photoUsage,
    storageDetail,
    refreshStorageDetail,
  }
}
