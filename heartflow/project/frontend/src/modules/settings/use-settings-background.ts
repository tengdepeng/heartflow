// ============================================================
// 设置页 · 背景设置（从 Settings.vue 抽出的内聚逻辑）
// 纯本地背景：默认/预设/图片/视频/渐变，宪法第二条超级自定义。
// config getter + bridge 三方法注入，逐字迁移零行为变化。
// ============================================================

import { computed, ref } from 'vue'
import type { AppConfig, GradientConfig, PresetScene } from '../../types'
import { putMediaBlob } from './media-blob-store'

export interface IBackgroundBridge {
  updateBackgroundMedia: (bg: AppConfig['background']) => void
  setPresetScene: (scene: PresetScene) => void
  resetBackgroundMedia: () => void
}

const PRESET_SCENE_LABELS: Record<string, string> = {
  'forest-dawn': '晨曦森林',
  'coast-starlight': '星空海岸',
  'autumn-courtyard': '秋日庭院',
  'rainy-window': '雨窗',
  'mountain-cloud': '山间云海',
  'snowy-night': '雪夜',
}

export const DEFAULT_GRADIENT: GradientConfig = { angle: 160, stops: [{ color: '#1a1208', at: 0 }, { color: '#0a0a0f', at: 100 }] }

/**
 * 是否处于「自定义背景」：除 default 外全部算（image/video/preset/gradient）。
 * 单一真源——App.vue 用它给 <html> 挂 hf-custom-bg 让首页样图透出壁纸，
 * 守「不允许深度遮挡自定义背景」红线。用 !== 而非枚举，未来新增背景类型自动纳入。
 * 纯函数、零副作用、可独立测试。
 */
export function isCustomBackground(type: AppConfig['background']['type']): boolean {
  return type !== 'default'
}

export function useSettingsBackground(config: () => AppConfig, bridge: IBackgroundBridge) {
  const imageInputRef = ref<HTMLInputElement | null>(null)
  const videoInputRef = ref<HTMLInputElement | null>(null)
  const backgroundError = ref('')
  const backgroundBusy = ref(false)
  const backgroundAppliedMessage = ref('')

  // 大小上限已移除：媒体本体落 IndexedDB，不再受 localStorage 5MB 配额约束。
  // config.display.upload*MaxBytes 保留为旧配置字段，仅供其它模块读取，此处不再校验。
  const currentBackground = computed(() => config().background)

  const presetSceneLabels = PRESET_SCENE_LABELS

  const presetScenes = computed(() => [
    { value: 'forest-dawn' as const, label: '晨曦森林', color: '#2a6b2a' },
    { value: 'coast-starlight' as const, label: '星空海岸', color: '#4a3a8a' },
    { value: 'autumn-courtyard' as const, label: '秋日庭院', color: '#8a5a20' },
    { value: 'rainy-window' as const, label: '雨窗', color: '#4a5a7a' },
    { value: 'mountain-cloud' as const, label: '山间云海', color: '#5a6a8a' },
    { value: 'snowy-night' as const, label: '雪夜', color: '#3a4a7a' },
  ])

  const backgroundSummary = computed(() => {
    const background = config().background
    if (background.type === 'default') {
      return '当前正在使用默认背景。'
    }
    if (background.type === 'preset') {
      // 无效 preset（scene 空 / none）是残余态：渲染层按无背景处理，文案不该落到
      // 下方 image 分支被误标「图片背景 · 未命名文件」。
      if (!background.presetScene || background.presetScene === 'none') {
        return '当前使用：预设场景 · 未选择'
      }
      const scene = presetSceneLabels[background.presetScene] ?? background.presetScene
      return `当前使用：预设场景 · ${scene}`
    }
    // 渐变背景没有 fileName，落到 image 分支会被误标「图片背景 · 未命名文件」。
    if (background.type === 'gradient') {
      return '当前使用：渐变背景'
    }
    const typeLabel = background.type === 'video' ? '视频背景' : '图片背景'
    return `当前使用：${typeLabel} · ${background.fileName ?? '未命名文件'}`
  })

  const backgroundTypeLabel = computed(() => {
    switch (currentBackground.value.type) {
      case 'image': return '图片'
      case 'video': return '视频'
      case 'preset': return '场景'
      case 'gradient': return '渐变'
      default: return '默认'
    }
  })

  const backgroundMeta = computed(() => {
    if (backgroundBusy.value) return '正在处理文件并写入本地配置，请稍候。'
    if (currentBackground.value.type === 'default') return '建议优先使用低体积图片或短视频，以获得更稳定的背景表现。'
    const updatedAt = currentBackground.value.updatedAt
    if (!updatedAt) return '已导入自定义背景。'
    return `最近导入：${new Date(updatedAt).toLocaleString()}`
  })

  const backgroundHasSound = computed(() => currentBackground.value.muted === false)

  function toggleBackgroundSound() {
    const bg = currentBackground.value
    if (bg.type !== 'video') return
    const willMute = bg.muted === false
    bridge.updateBackgroundMedia({ ...bg, muted: willMute })
    backgroundAppliedMessage.value = willMute ? '视频已设为静音播放。' : '视频已开启原声。'
    window.setTimeout(() => { backgroundAppliedMessage.value = '' }, 1600)
  }

  function selectPresetScene(scene: typeof presetScenes.value[number]['value']) {
    bridge.setPresetScene(scene)
    backgroundAppliedMessage.value = `已切换至「${presetSceneLabels[scene] ?? scene}」`
    window.setTimeout(() => { backgroundAppliedMessage.value = '' }, 1600)
  }

  function pickImageBackground() { imageInputRef.value?.click() }
  function pickVideoBackground() { videoInputRef.value?.click() }

  function resetBackgroundMedia() {
    bridge.resetBackgroundMedia()
    backgroundError.value = ''
    backgroundAppliedMessage.value = '已经回到默认背景。'
    window.setTimeout(() => { backgroundAppliedMessage.value = '' }, 1500)
  }

  const currentGradient = computed<GradientConfig>(
    () => currentBackground.value.gradient ?? DEFAULT_GRADIENT,
  )

  function onGradientEdit(g: GradientConfig) {
    bridge.updateBackgroundMedia({ ...currentBackground.value, type: 'gradient', gradient: g })
  }

  function setGradientBackground() {
    bridge.updateBackgroundMedia({ ...currentBackground.value, type: 'gradient', gradient: currentGradient.value })
    backgroundAppliedMessage.value = '已切换至渐变背景。'
    window.setTimeout(() => { backgroundAppliedMessage.value = '' }, 1600)
  }

  async function onBackgroundFileChange(event: Event, kind: 'image' | 'video') {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    backgroundError.value = ''
    const isValidType = kind === 'image' ? file.type.startsWith('image/') : file.type.startsWith('video/')
    if (!isValidType) {
      backgroundError.value = kind === 'image' ? '这里只接收图片文件。' : '这里只接收视频文件。'
      return
    }
    backgroundBusy.value = true
    try {
      // 大文件不再转 dataUrl 塞进 localStorage：本体存 IndexedDB，config 只留轻量引用。
      const dataUrl = await putMediaBlob(file)
      bridge.updateBackgroundMedia({
        type: kind,
        presetScene: 'none',
        dataUrl,
        mimeType: file.type,
        fileName: file.name,
        updatedAt: new Date().toISOString(),
        muted: true,
      })
      backgroundAppliedMessage.value = kind === 'image' ? '新的图片背景已经落下。' : '新的视频背景已经落下。'
      window.setTimeout(() => { backgroundAppliedMessage.value = '' }, 1600)
    } catch {
      backgroundError.value = '导入没有完成，可以换个文件再试。'
    } finally {
      backgroundBusy.value = false
    }
  }

  return {
    imageInputRef,
    videoInputRef,
    backgroundError,
    backgroundBusy,
    backgroundAppliedMessage,
    currentBackground,
    presetScenes,
    backgroundSummary,
    backgroundTypeLabel,
    backgroundMeta,
    backgroundHasSound,
    toggleBackgroundSound,
    selectPresetScene,
    pickImageBackground,
    pickVideoBackground,
    resetBackgroundMedia,
    currentGradient,
    onGradientEdit,
    setGradientBackground,
    onBackgroundFileChange,
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
        return
      }
      reject(new Error('FileReader 读取结果不是字符串'))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
