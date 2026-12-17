import { computed, ref, type Ref } from 'vue'
import { askConfirm } from '../../composables/useConfirm'
import type { usePhotoDiary, PhotoEntry } from './photo-diary'
import { sortAlbums } from './photo-diary-analytics'
import { useAlbumCustomOrder } from './anchor-feature-flags'
import { getLocalMonthKey } from '../../utils/time'

type TDiaryApi = ReturnType<typeof usePhotoDiary>
type TViewMode = 'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'

export interface IAlbumsDeps {
  diary: TDiaryApi
  /** 视图模式由视图持有（多个簇共用），以 getter 注入 */
  getViewMode: () => TViewMode
  /** 查看器当前位置（reactive 对象引用） */
  viewer: { open: boolean; date: string; index: number }
  /** 后置声明的排序/筛选条目，以 getter 注入避免 TDZ */
  getSortedEntries: () => PhotoEntry[]
  getFilteredEntries: () => PhotoEntry[]
}

interface IMonthGroup { key: string; label: string; entries: PhotoEntry[] }

/** 按月份分组（续13）：按月模式与选中相册共用 */
function groupByMonth(list: PhotoEntry[]): IMonthGroup[] {
  const byMonth = new Map<string, PhotoEntry[]>()
  for (const e of list) {
    const ym = getLocalMonthKey(new Date(e.date))
    if (!byMonth.has(ym)) byMonth.set(ym, [])
    byMonth.get(ym)!.push(e)
  }
  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, entries]) => ({ key, label: formatMonthLabel(key), entries }))
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-')
  return `${y} 年 ${Number(m)} 月`
}

/**
 * 照片日记面板「收藏册（相册）管理」逻辑。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * 覆盖自定义排序/隐藏、封面、新建/改名/删除、归入相册与按月分组。
 */
export function usePhotoDiaryAlbums(deps: IAlbumsDeps) {
  const { diary, getViewMode, viewer, getSortedEntries, getFilteredEntries } = deps

  const selectedAlbumId = ref<string | null>(null)
  const newAlbumName = ref('')
  const renameAlbumName = ref('')
  const albums = diary.albums
  /** T5-4 收藏册自定义排序开关：关 ⇒ 原顺序逐字节不变；开 ⇒ 置顶/排序/隐藏生效 */
  const albumOrderEnabled: Ref<boolean> = useAlbumCustomOrder().enabled
  /**
   * 相册的「可见集合」单一真相源：卡片列表、筛选下拉、归入下拉共用同一序列。
   * 关时 sortAlbums 直接返回原顺序拷贝（零行为变化），隐藏项照常出现。
   */
  const visibleAlbums = computed(() => sortAlbums(albums.value, albumOrderEnabled.value))
  /** 已隐藏相册：仅在开关开且有隐藏项时给出「取消隐藏」入口，避免隐藏后无法恢复 */
  const hiddenAlbums = computed(() => (albumOrderEnabled.value ? albums.value.filter(a => a.hidden === true) : []))

  // 选中相册时的月份分组（否则用全量按月）
  const visibleGroups = computed(() =>
    getViewMode() === 'album' && selectedAlbumId.value
      ? groupByMonth(getFilteredEntries().filter(e => e.albumId === selectedAlbumId.value))
      : groupByMonth(getFilteredEntries()),
  )

  // 相册卡片列表（封面优先取自定义封面，否则首张缩略图 + 数量）
  // T5-4：走 visibleAlbums（开关开时已排序、已过滤隐藏），与两处下拉同一序列
  const albumList = computed(() =>
    visibleAlbums.value.map(a => {
      const ents = getSortedEntries().filter(e => e.albumId === a.id)
      const count = ents.reduce((s, e) => s + e.images.length, 0)
      let cover = ''
      // 自定义封面：coverDate + coverIndex 同时有效
      if (a.coverDate && typeof a.coverIndex === 'number') {
        const target = diary.getByDate(a.coverDate)
        const img = target?.images[a.coverIndex]
        if (img) cover = target!.thumbs[a.coverIndex] || img
      }
      // 回退：该相册首张照片
      if (!cover) {
        const first = ents[0]
        if (first) cover = first.thumbs[0] || first.images[0]
      }
      return { ...a, count, cover }
    }),
  )

  // 当前全屏查看的照片是否为所选相册的封面（用于切换按钮文案）
  const isCurrentCover = computed(() => {
    if (getViewMode() !== 'album' || !selectedAlbumId.value) return false
    const a = albums.value.find(x => x.id === selectedAlbumId.value)
    return !!a && !!a.coverDate && typeof a.coverIndex === 'number' && a.coverDate === viewer.date && a.coverIndex === viewer.index
  })
  function setCurrentAsCover() {
    if (getViewMode() !== 'album' || !selectedAlbumId.value) return
    diary.setAlbumCover(selectedAlbumId.value, viewer.date, viewer.index)
  }
  function clearAlbumCover() {
    if (selectedAlbumId.value) diary.setAlbumCover(selectedAlbumId.value, null, null)
  }
  const currentAlbumName = computed(() => albums.value.find(a => a.id === selectedAlbumId.value)?.name ?? '')

  function openAlbum(id: string) {
    selectedAlbumId.value = id
    renameAlbumName.value = currentAlbumName.value
  }
  /** T5-4 置顶开关：按钮已传当前状态，这里取反后写回（仅相册元数据） */
  function toggleAlbumPin(id: string, current: boolean) {
    diary.setAlbumPinned(id, !current)
  }
  function createAlbum() {
    const a = diary.addAlbum(newAlbumName.value)
    if (a) {
      newAlbumName.value = ''
      selectedAlbumId.value = a.id
      renameAlbumName.value = a.name
    }
  }
  function renameCurrentAlbum() {
    if (selectedAlbumId.value) diary.renameAlbum(selectedAlbumId.value, renameAlbumName.value)
  }
  async function deleteCurrentAlbum() {
    if (!selectedAlbumId.value) return
    if (!(await askConfirm('删除相册会将其下照片归为「未分类」，确定？', { danger: true }))) return
    diary.removeAlbum(selectedAlbumId.value)
    selectedAlbumId.value = null
    renameAlbumName.value = ''
  }
  function onAssignAlbum(entry: PhotoEntry, e: Event) {
    const val = (e.target as HTMLSelectElement).value
    diary.setEntryAlbum(entry.date, val || null)
  }

  return {
    selectedAlbumId,
    newAlbumName,
    renameAlbumName,
    albums,
    albumOrderEnabled,
    visibleAlbums,
    hiddenAlbums,
    visibleGroups,
    albumList,
    isCurrentCover,
    setCurrentAsCover,
    clearAlbumCover,
    currentAlbumName,
    openAlbum,
    toggleAlbumPin,
    createAlbum,
    renameCurrentAlbum,
    deleteCurrentAlbum,
    onAssignAlbum,
  }
}
