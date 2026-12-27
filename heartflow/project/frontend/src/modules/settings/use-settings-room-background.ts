// ============================================================
// 设置页 · 房间背景（从 Settings.vue 抽出的内聚逻辑）
// 宪法第二条超级自定义：每房间可单独设背景 / 跟随全局 / 多房间选同一项即天然分组。
// rooms getter + roomStyle 三方法 + 上传上限注入，逐字迁移零行为变化。
// ============================================================

import { computed, ref, watch } from 'vue'
import type { RoomNode } from '../../engine/room-graph'
import type { BackgroundMediaConfig, GradientConfig, PresetScene } from '../../types'
import { DEFAULT_GRADIENT } from './use-settings-background'
import { putMediaBlob } from './media-blob-store'

export interface IRoomStyleBridge {
  roomBackground: (roomId: string) => BackgroundMediaConfig | null
  setRoomBackground: (roomId: string, config: BackgroundMediaConfig) => void
  clearRoomBackground: (roomId: string) => void
}

// 仅隐藏「设置页房间自定义列表」的房间；与 engine/room-graph.ts 的 DEDUPED_ROOM_IDS 两套装
// （后者管侧栏导航可见性）。两者分工独立，新增需双处隐藏的房间时两处都要改。
const EXCLUDED_ROOM_IDS = ['home', 'home-space', 'settings']

const ROOM_BG_MODE_OPTIONS = [
  { value: 'global', label: '跟随全局', icon: '◎' },
  { value: 'preset', label: '场景', icon: '◈' },
  { value: 'gradient', label: '渐变', icon: '◐' },
  { value: 'image', label: '图片', icon: '▣' },
] as const

export type RoomBgMode = typeof ROOM_BG_MODE_OPTIONS[number]['value']
export type RoomBgState = 'global' | 'preset' | 'gradient' | 'image' | 'video'

const ROOM_BG_STATE_LABELS: Record<RoomBgState, string> = {
  global: '跟随全局',
  preset: '场景',
  gradient: '渐变',
  image: '图片',
  video: '视频',
}

export function useSettingsRoomBackground(
  rooms: () => RoomNode[],
  roomStyle: IRoomStyleBridge,
  _imageMaxBytes: number, // 保留参数位兼容调用点；大小上限已移除，媒体落 IndexedDB
) {
  const roomList = computed(() => rooms().filter((r) => !EXCLUDED_ROOM_IDS.includes(r.id)))
  const selectedRoomId = ref<string>(roomList.value[0]?.id ?? '')
  watch(roomList, () => {
    if (!roomList.value.some((r) => r.id === selectedRoomId.value)) {
      selectedRoomId.value = roomList.value[0]?.id ?? ''
    }
  })

  const selectedRoom = computed(() => roomList.value.find((r) => r.id === selectedRoomId.value) ?? null)

  const roomBgModeOptions = ROOM_BG_MODE_OPTIONS

  // 房间卡片查询：房间很多（50+），用关键词过滤后再横向滑动选择。
  const roomBgRoomQuery = ref('')
  const filteredRoomList = computed(() => {
    const kw = roomBgRoomQuery.value.trim().toLowerCase()
    if (!kw) return roomList.value
    return roomList.value.filter((r) => `${r.name} ${r.icon ?? ''}`.toLowerCase().includes(kw))
  })

  const roomCurrentBg = computed(() => roomStyle.roomBackground(selectedRoomId.value))
  const roomBgMode = computed<RoomBgMode>(() => {
    const bg = roomCurrentBg.value
    if (!bg) return 'global'
    if (bg.type === 'preset') return 'preset'
    if (bg.type === 'gradient') return 'gradient'
    if (bg.type === 'image' || bg.type === 'video') return 'image'
    return 'global'
  })

  // 点「图片」不再被迫立刻弹出文件选择器：先切到图片面板，由用户点“选择图片”再触发。
  const roomBgDraftImage = ref(false)
  const roomBgModeView = computed<RoomBgMode>(() => (roomBgDraftImage.value ? 'image' : roomBgMode.value))
  watch(selectedRoomId, () => { roomBgDraftImage.value = false })
  watch(roomBgMode, (mode) => { if (mode === 'image') roomBgDraftImage.value = false })

  function roomBgStateFor(roomId: string): RoomBgState {
    const bg = roomStyle.roomBackground(roomId)
    if (!bg || bg.type === 'default') return 'global'
    return bg.type
  }
  function roomBgStateLabel(roomId: string): string {
    return ROOM_BG_STATE_LABELS[roomBgStateFor(roomId)]
  }

  const roomGradient = computed<GradientConfig>(
    () => (roomBgMode.value === 'gradient' && roomCurrentBg.value?.gradient ? roomCurrentBg.value.gradient : DEFAULT_GRADIENT),
  )

  const roomBgMessage = ref('')
  const roomBgError = ref('')
  const roomBgBusy = ref(false)
  let roomBgMessageTimer: number | undefined
  function scheduleRoomBgMessageClear() {
    if (roomBgMessageTimer) window.clearTimeout(roomBgMessageTimer)
    roomBgMessageTimer = window.setTimeout(() => { roomBgMessage.value = '' }, 1600)
  }

  function setRoomBgMode(mode: RoomBgMode) {
    const id = selectedRoomId.value
    roomBgError.value = ''
    if (mode === 'image') {
      roomBgDraftImage.value = true
      roomBgMessage.value = '选择一张图片作为该房间背景。'
      scheduleRoomBgMessageClear()
      return
    }
    roomBgDraftImage.value = false
    if (mode === 'global') {
      roomStyle.clearRoomBackground(id)
      roomBgMessage.value = '该房间已设为跟随全局背景。'
    } else if (mode === 'preset') {
      roomStyle.setRoomBackground(id, {
        type: 'preset',
        presetScene: 'forest-dawn',
        dataUrl: null,
        mimeType: null,
        fileName: null,
        updatedAt: null,
      })
      roomBgMessage.value = '已为该房间指定场景背景。'
    } else if (mode === 'gradient') {
      roomStyle.setRoomBackground(id, {
        type: 'gradient',
        presetScene: 'none',
        dataUrl: null,
        mimeType: null,
        fileName: null,
        updatedAt: null,
        gradient: { angle: 160, stops: [{ color: '#1a1208', at: 0 }, { color: '#0a0a0f', at: 100 }] },
      })
      roomBgMessage.value = '已为该房间指定渐变背景。'
    }
    scheduleRoomBgMessageClear()
  }

  function setRoomPreset(scene: PresetScene) {
    roomStyle.setRoomBackground(selectedRoomId.value, {
      type: 'preset',
      presetScene: scene,
      dataUrl: null,
      mimeType: null,
      fileName: null,
      updatedAt: null,
    })
    roomBgMessage.value = '已为该房间指定场景背景。'
    scheduleRoomBgMessageClear()
  }

  function onRoomGradientEdit(g: GradientConfig) {
    roomStyle.setRoomBackground(selectedRoomId.value, {
      type: 'gradient',
      presetScene: 'none',
      dataUrl: null,
      mimeType: null,
      fileName: null,
      updatedAt: null,
      gradient: g,
    })
  }

  const roomImageInputRef = ref<HTMLInputElement | null>(null)
  function pickRoomImage() {
    roomImageInputRef.value?.click()
  }
  async function onRoomImageChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    roomBgError.value = ''
    if (!file.type.startsWith('image/')) {
      roomBgError.value = '这里只接收图片文件。'
      return
    }
    roomBgBusy.value = true
    try {
      // 大文件不再转 dataUrl 塞进 localStorage：本体存 IndexedDB，config 只留轻量引用。
      const dataUrl = await putMediaBlob(file)
      roomStyle.setRoomBackground(selectedRoomId.value, {
        type: 'image',
        presetScene: 'none',
        dataUrl,
        mimeType: file.type,
        fileName: file.name,
        updatedAt: new Date().toISOString(),
        muted: true,
      })
      roomBgDraftImage.value = false
      roomBgMessage.value = '该房间的图片背景已经落下。'
      scheduleRoomBgMessageClear()
    } catch {
      roomBgError.value = '导入没有完成，可以换个文件再试。'
    } finally {
      roomBgBusy.value = false
    }
  }

  return {
    roomList,
    selectedRoomId,
    selectedRoom,
    roomBgRoomQuery,
    filteredRoomList,
    roomBgStateFor,
    roomBgStateLabel,
    roomBgModeOptions,
    roomCurrentBg,
    roomBgMode,
    roomBgModeView,
    roomGradient,
    roomBgMessage,
    roomBgError,
    roomBgBusy,
    setRoomBgMode,
    setRoomPreset,
    onRoomGradientEdit,
    roomImageInputRef,
    pickRoomImage,
    onRoomImageChange,
  }
}
