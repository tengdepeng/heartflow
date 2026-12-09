// ============================================================
// 房间排版统一偏好层（超级自定义 · 2026-12-09）
// ============================================================
// 把两套割裂的「排版切换」收口到一处：
//   ① 全局层：8 个空间布局模板的 activeLayout（决定房间块怎么排）
//   ② 房间层：9 处房间内视图模式 viewMode（决定房间内怎么显示）
// 设计要点：
//   - 单一 KV 对象 hf:room-layout:prefs，getKV(key, null) 读（避免 [] 吞 JSON 字符串的坑）
//   - 模块级单例 + ref，任何组件/视图读同一份，切换即时全局生效
//   - 不重造布局数据：activeLayoutId 仍由 layouts.ts 的 useLayoutTemplates 持有，
//     本层只做「是否真正应用到主界面」的开关 + 各房间 viewMode 的持久化代理
//   - 零行为变化：未设置过的房间返回调用方传入的 fallback（保持原组件默认值）
// ============================================================

import { ref, computed, watch, type Ref } from 'vue'
import { storage } from '../../engine/storage'

export const ROOM_LAYOUT_PREFS_KEY = 'hf:room-layout:prefs'

/** 已知房间内视图模式切换点（用于统一面板展示与兜底持久化） */
export interface RoomViewPrefs {
  bookmarks: 'drawer' | 'list' | 'tagcloud'
  dictionary: 'list' | 'shelf'
  emotionGarden: 'grid' | 'layout'
  homeSpace: '2d' | '3d'
  studyRoom: 'tag' | 'room'
  cognitionHall: 'word' | 'plain'
  launcher: 'space' | 'list'
  photoDiary: string
}

/** 统一面板展示用的房间视图登记项（key / 名称 / 各模式的人话标签 / 组件默认值） */
export const ROOM_VIEW_REGISTRY: { key: string; name: string; fallback: string; labels: Record<string, string> }[] = [
  { key: 'bookmarks', name: '书签', fallback: 'drawer', labels: { drawer: '抽屉柜', list: '入口册', tagcloud: '标签云' } },
  { key: 'dictionary', name: '字镜阁', fallback: 'list', labels: { list: '列表', shelf: '书架' } },
  { key: 'emotionGarden', name: '情绪花房', fallback: 'grid', labels: { grid: '网格', layout: '布局' } },
  { key: 'homeSpace', name: '家空间', fallback: '2d', labels: { '2d': '2D 房间', '3d': '3D 房间' } },
  { key: 'studyRoom', name: '书房书架', fallback: 'tag', labels: { tag: '按标签', room: '按房间' } },
  { key: 'cognitionHall', name: '认知厅', fallback: 'word', labels: { word: '文字', plain: '白描' } },
  { key: 'launcher', name: '启动台', fallback: 'space', labels: { space: '3D 空间', list: '平面列表' } },
]

export interface RoomLayoutPrefsState {
  /** 全局布局模板是否真正驱动主界面房间排布（默认关 = 零行为变化，保持旧的「只预览」） */
  applyGlobalLayout: boolean
  /** 各房间视图模式（键为稳定房间标识，值为该房间自定义的模式串） */
  roomViews: Record<string, string>
}

const DEFAULT_STATE: RoomLayoutPrefsState = {
  applyGlobalLayout: false,
  roomViews: {},
}

function loadState(): RoomLayoutPrefsState {
  const raw = storage.getKV<RoomLayoutPrefsState | null>(ROOM_LAYOUT_PREFS_KEY, null)
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STATE, roomViews: {} }
  return {
    applyGlobalLayout: typeof raw.applyGlobalLayout === 'boolean' ? raw.applyGlobalLayout : false,
    roomViews:
      raw.roomViews && typeof raw.roomViews === 'object' && !Array.isArray(raw.roomViews)
        ? { ...raw.roomViews }
        : {},
  }
}

// 模块级单例：所有消费方读同一份响应式状态
const state: Ref<RoomLayoutPrefsState> = ref<RoomLayoutPrefsState>(loadState())

function persist(): void {
  storage.setKV(ROOM_LAYOUT_PREFS_KEY, {
    applyGlobalLayout: state.value.applyGlobalLayout,
    roomViews: { ...state.value.roomViews },
  })
}

export function useRoomLayoutPrefs() {
  /** 全局布局是否真正应用（只读） */
  const applyGlobalLayout = computed(() => state.value.applyGlobalLayout)

  /** 打开/关闭全局布局真正应用 */
  function setApplyGlobalLayout(enabled: boolean): void {
    state.value.applyGlobalLayout = !!enabled
    persist()
  }

  /**
   * 读取某房间的视图模式。
   * @param roomKey 稳定房间标识（如 'bookmarks' / 'homeSpace'）
   * @param fallback 该组件原有默认值——未设置过偏好时原样返回，零行为变化
   */
  function getRoomView(roomKey: string, fallback: string): string {
    const v = state.value.roomViews[roomKey]
    return typeof v === 'string' && v.length > 0 ? v : fallback
  }

  /** 写入某房间的视图模式（持久化） */
  function setRoomView(roomKey: string, view: string): void {
    state.value.roomViews = { ...state.value.roomViews, [roomKey]: view }
    persist()
  }

  /** 清除某房间偏好，回退到组件默认值 */
  function resetRoomView(roomKey: string): void {
    const next = { ...state.value.roomViews }
    delete next[roomKey]
    state.value.roomViews = next
    persist()
  }

  /** 只读快照（供统一面板展示/测试） */
  const snapshot = computed(() => ({
    applyGlobalLayout: state.value.applyGlobalLayout,
    roomViews: { ...state.value.roomViews },
  }))

  return {
    applyGlobalLayout,
    setApplyGlobalLayout,
    getRoomView,
    setRoomView,
    resetRoomView,
    snapshot,
  }
}

/**
 * 为房间内视图切换创建「自持久化 ref」——消费方零改动迁移的桥梁。
 * 返回普通 ref，初值取偏好层（无偏好则用组件默认值），此后每次赋值自动写回 KV。
 * 这样各房间组件只需把 `ref<T>('默认值')` 换成本函数，模板与类型注解全不动。
 */
export function usePersistedView<T extends string>(roomKey: string, fallback: T): Ref<T> {
  const prefs = useRoomLayoutPrefs()
  const view = ref(prefs.getRoomView(roomKey, fallback) as T) as Ref<T>
  watch(view, (next) => prefs.setRoomView(roomKey, next))
  return view
}
