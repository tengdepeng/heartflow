// Rest.vue 四季主题 + 漫步逻辑簇：从视图抽出，功能守恒
// 漫步依赖的 practicesData 由视图以 getter 注入（原视图中该 ref 在簇后声明，避免 TDZ）。
import { computed, ref } from 'vue'
import type { RestPractice } from './types'

// ---- 12 种休息类别植被映射 ----
export const VEGETATION_MAP: Record<string, { plant: string; icon: string; color: string; season: string[] }> = {
  meditation: { plant: '莲花', icon: '🪷', color: '#e8a0c0', season: ['夏', '秋'] },
  nap: { plant: '含羞草', icon: '🌿', color: '#8aba7a', season: ['春', '夏', '秋'] },
  walk: { plant: '蒲公英', icon: '🌼', color: '#e8c060', season: ['春', '夏'] },
  reading: { plant: '橡树', icon: '🌳', color: '#6a8a5a', season: ['春', '夏', '秋', '冬'] },
  music: { plant: '风铃草', icon: '🔔', color: '#a0c0d0', season: ['春', '夏'] },
  tea: { plant: '茶树', icon: '🍵', color: '#8a9a6a', season: ['秋', '冬'] },
  stretch: { plant: '竹子', icon: '🎋', color: '#6aba7a', season: ['春', '夏', '秋'] },
  dayoff: { plant: '云朵', icon: '☁️', color: '#a0a8b0', season: ['春', '夏', '秋', '冬'] },
  breathing: { plant: '松树', icon: '🌲', color: '#6a8a7a', season: ['春', '夏', '秋', '冬'] },
  journal: { plant: '勿忘我', icon: '🌸', color: '#c0a0d0', season: ['春', '秋'] },
  garden: { plant: '向日葵', icon: '🌻', color: '#e8b040', season: ['春', '夏'] },
  social: { plant: '藤蔓', icon: '🌿', color: '#7ab89a', season: ['春', '夏', '秋', '冬'] },
}

// ---- 四季主题 ----
export const SEASON_THEMES = {
  spring: { accentColor: '#8aba7a', glowColor: 'rgba(138, 186, 122, 0.08)' },
  summer: { accentColor: '#e8a040', glowColor: 'rgba(232, 160, 64, 0.08)' },
  autumn: { accentColor: '#c08040', glowColor: 'rgba(192, 128, 64, 0.08)' },
  winter: { accentColor: '#80a0c0', glowColor: 'rgba(128, 160, 192, 0.06)' },
}

export function getCurrentSeason(): keyof typeof SEASON_THEMES {
  const month = new Date().getMonth() + 1
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

export function useRestSeasonTheme(getPractices: () => RestPractice[]) {
  const currentSeason = computed(() => getCurrentSeason())

  // ---- 漫步功能 ----
  const strolling = ref(false)
  const strollingActivity = ref<RestPractice | null>(null)

  function startStroll() {
    const practices = getPractices()
    if (practices.length === 0) return
    strolling.value = true
    const randomIdx = Math.floor(Math.random() * practices.length)
    strollingActivity.value = practices[randomIdx]
    setTimeout(() => {
      strolling.value = false
      strollingActivity.value = null
    }, 3000)
  }

  // 季节中文名
  const seasonLabel = computed(() => {
    const labels: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }
    return labels[currentSeason.value] || '春'
  })

  // ---- 四季CSS动态变量 ----
  const seasonAccentColor = computed(() => SEASON_THEMES[currentSeason.value].accentColor)
  const seasonAccentRgb = computed(() => {
    const hex = SEASON_THEMES[currentSeason.value].accentColor.replace('#', '')
    const r = parseInt(hex.substring(0, 2), 16)
    const g = parseInt(hex.substring(2, 4), 16)
    const b = parseInt(hex.substring(4, 6), 16)
    return `${r}, ${g}, ${b}`
  })
  const seasonGlowColor = computed(() => SEASON_THEMES[currentSeason.value].glowColor)
  const seasonBackground = computed(() => {
    const gradients: Record<string, string> = {
      spring: 'linear-gradient(170deg, #080a08 0%, #0a0e0a 35%, #090b09 65%, #060806 100%)',
      summer: 'linear-gradient(170deg, #0a0806 0%, #0e0a06 35%, #0b0907 65%, #080604 100%)',
      autumn: 'linear-gradient(170deg, #0a0806 0%, #0e0a06 35%, #0b0907 65%, #080604 100%)',
      winter: 'linear-gradient(170deg, #08080a 0%, #0a0a0e 35%, #09090b 65%, #060608 100%)',
    }
    return gradients[currentSeason.value] || gradients.spring
  })

  return {
    strolling, strollingActivity, startStroll,
    seasonLabel, seasonAccentColor, seasonAccentRgb, seasonGlowColor, seasonBackground,
  }
}
