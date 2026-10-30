// ============================================================
// useWallpaperRotator · H14 每日壁纸轮换
//
// 借鉴来源：第12类「每日更新 · 每日壁纸轮换」
//
// 实现：dialog.open({directory:true}) 选本地图片目录
//       → fs.readDir 列 .png/.jpg/.webp/.gif
//       → resolveAssetUrl 转 WebView2 可用 URL
//       → setInterval 定时轮换 → setBackground('image', url)
//
// 零新插件（dialog + fs 已就位），零联网。
//
// ⚠️ vitest 兼容：dialog + fs **函数内 dynamic import**
// ============================================================

import { ref, onMounted, onUnmounted, computed } from 'vue'
import { resolveAssetUrl, isTauriRuntime } from '../modules/launcher/spaceMedia'
import { grantFsPath } from '../utils/platform'

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']
const STORAGE_KEY = 'hf:wallpaper_rotator'

export interface WallpaperConfig {
  dirPath: string
  intervalMinutes: number
  enabled: boolean
  currentIndex: number
}

function loadConfig(): WallpaperConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* empty */ }
  return { dirPath: '', intervalMinutes: 60, enabled: false, currentIndex: 0 }
}
function saveConfig(c: WallpaperConfig) { localStorage.setItem(STORAGE_KEY, JSON.stringify(c)) }

/** 扫描目录下所有图片，返回 WebView2 可用 URL 列表 */
export async function scanImages(dirPath: string): Promise<string[]> {
  if (!isTauriRuntime()) return []
  try {
    const { readDir } = await import('@tauri-apps/plugin-fs')
    // 目录由 dialog.open({directory:true}) 选出 —— release 构建下必须先授权，
    // 否则 readDir 被 PathForbidden 拒绝（debug 构建不校验 ⇒ 开发期测不出来）
    await grantFsPath(dirPath)
    const entries = await readDir(dirPath)
    const images: string[] = []
    for (const entry of entries) {
      if (!entry.name) continue
      const lower = entry.name.toLowerCase()
      if (!IMAGE_EXTS.some(ext => lower.endsWith(ext))) continue
      const fullPath = dirPath.endsWith('/') || dirPath.endsWith('\\')
        ? dirPath + entry.name
        : dirPath + (dirPath.includes('\\') ? '\\' : '/') + entry.name
      try {
        const url = await resolveAssetUrl(fullPath)
        images.push(url)
      } catch { /* 单个图片转换失败静默 */ }
    }
    return images
  } catch {
    return []
  }
}

export function useWallpaperRotator(applyBackground?: (url: string) => void) {
  const config = ref<WallpaperConfig>(loadConfig())
  const images = ref<string[]>([])
  const scanning = ref(false)
  let intervalId: ReturnType<typeof setInterval> | null = null

  const currentUrl = computed(() => images.value[config.value.currentIndex] || '')

  async function pickDirAndScan() {
    if (!isTauriRuntime()) return
    scanning.value = true
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({ directory: true, multiple: false })
      if (!selected) return
      config.value.dirPath = selected as string
      saveConfig(config.value)
      images.value = await scanImages(selected as string)
      config.value.currentIndex = 0
      saveConfig(config.value)
    } finally {
      scanning.value = false
    }
  }

  async function rescan() {
    if (!config.value.dirPath) return
    scanning.value = true
    try {
      images.value = await scanImages(config.value.dirPath)
      config.value.currentIndex = Math.min(config.value.currentIndex, images.value.length - 1)
      saveConfig(config.value)
    } finally {
      scanning.value = false
    }
  }

  function next() {
    if (!images.value.length) return
    config.value.currentIndex = (config.value.currentIndex + 1) % images.value.length
    saveConfig(config.value)
    apply()
  }

  function apply() {
    if (!currentUrl.value || !applyBackground) return
    applyBackground(currentUrl.value)
  }

  function startRotating() {
    stopRotating()
    if (!config.value.enabled || !images.value.length || config.value.intervalMinutes <= 0) return
    intervalId = setInterval(() => {
      next()
    }, config.value.intervalMinutes * 60_000)
  }

  function stopRotating() {
    if (intervalId) { clearInterval(intervalId); intervalId = null }
  }

  function setEnabled(v: boolean) {
    config.value.enabled = v
    saveConfig(config.value)
    if (v) startRotating()
    else stopRotating()
  }

  function setIntervalMinutes(mins: number) {
    config.value.intervalMinutes = Math.max(1, mins)
    saveConfig(config.value)
    if (config.value.enabled) { stopRotating(); startRotating() }
  }

  onMounted(async () => {
    if (config.value.dirPath && !images.value.length) {
      images.value = await scanImages(config.value.dirPath)
    }
    if (config.value.enabled) { apply(); startRotating() }
  })
  onUnmounted(() => stopRotating())

  return {
    config, images, currentUrl, scanning,
    pickDirAndScan, rescan, next, apply,
    setEnabled, setIntervalMinutes,
  }
}
