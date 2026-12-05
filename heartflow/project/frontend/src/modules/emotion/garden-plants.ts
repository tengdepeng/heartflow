/**
 * 专注花园 · 植物品种与五档形态映射
 *
 * 设计依据：generated-images 下 12 品种 × 5 档水墨图谱（设计真源）。
 * 运行时不用位图——GardenFlower 是纯 SVG，按本文件的 path/色板参数化绘制，
 * 这样画风换色才是变量级操作（位图做不到）。
 *
 * 宪法第二条：全部可自定义、默认关、持久化、零强制。
 * 语义层（stage = floor(progress/25)）锁定，主题与画风切换都不改形态。
 */

/** 12 种可自定义品种 */
export type TPlantVariety =
  | 'lotus' | 'orchid' | 'bamboo' | 'plum' | 'chrysanthemum' | 'pine'
  | 'peach' | 'osmanthus' | 'ginkgo' | 'waterlily' | 'dandelion' | 'vine'

/** 四包画风 + 跟随全局主题 */
export type TGardenPalette = 'theme' | 'vermilion' | 'jade' | 'gold' | 'moon'

/** 五档生长阶段（语义锁定） */
export type TPlantStage = 'sprout' | 'bud' | 'half' | 'bloom' | 'seed'

export interface IPlantVarietyConfig {
  label: string
  /** 花瓣/叶片 SVG path（viewBox 0 0 120 120，从中心 60,60 向外） */
  petalPath: string
  /** 盛放时花瓣数 */
  petals: number
  /** 花心半径基准 */
  coreRadius: number
  /** 是否为木本/散叶型（影响茎与粒子分布） */
  form: 'flower' | 'grass' | 'tree' | 'vine'
}

/**
 * 12 种花型 path。差异在轮廓与瓣数，不在颜色——
 * 颜色由 palette 注入，两者正交，故 12 × 4 = 48 种外观只需 12 套 path。
 */
export const PLANT_VARIETIES: Record<TPlantVariety, IPlantVarietyConfig> = {
  lotus: {
    label: '荷', form: 'flower', petals: 8, coreRadius: 9,
    petalPath: 'M60,60 C44,46 46,22 60,14 C74,22 76,46 60,60',
  },
  orchid: {
    label: '兰', form: 'grass', petals: 5, coreRadius: 5,
    // 细长弧叶（非放射花瓣）：与 grass 骨架叠加才像兰
    petalPath: 'M60,64 C54,46 50,26 60,8 C68,26 66,46 60,64',
  },
  bamboo: {
    label: '竹', form: 'grass', petals: 6, coreRadius: 3,
    // 披针形竹叶：细长尖，与竹节骨架叠加
    petalPath: 'M60,62 C55,44 56,24 60,8 C64,24 65,44 60,62',
  },
  plum: {
    label: '梅', form: 'tree', petals: 5, coreRadius: 7,
    petalPath: 'M60,60 C48,48 50,30 60,24 C70,30 72,48 60,60',
  },
  chrysanthemum: {
    label: '菊', form: 'flower', petals: 12, coreRadius: 8,
    petalPath: 'M60,60 C52,38 56,18 60,10 C64,18 68,38 60,60',
  },
  pine: {
    label: '松', form: 'tree', petals: 9, coreRadius: 5,
    petalPath: 'M60,60 C50,44 54,26 60,16 C64,28 68,46 60,60',
  },
  peach: {
    label: '桃', form: 'tree', petals: 5, coreRadius: 7,
    petalPath: 'M60,60 C46,44 48,24 60,16 C72,24 74,44 60,60',
  },
  osmanthus: {
    label: '桂', form: 'tree', petals: 4, coreRadius: 5,
    petalPath: 'M60,60 C50,50 52,34 60,28 C68,34 70,50 60,60',
  },
  ginkgo: {
    label: '银杏', form: 'tree', petals: 7, coreRadius: 6,
    petalPath: 'M60,60 C42,50 40,26 60,18 C80,26 78,50 60,60',
  },
  waterlily: {
    label: '睡莲', form: 'flower', petals: 10, coreRadius: 8,
    petalPath: 'M60,60 C40,48 42,24 60,16 C78,24 80,48 60,60',
  },
  dandelion: {
    label: '蒲公英', form: 'grass', petals: 14, coreRadius: 6,
    petalPath: 'M60,60 C56,36 58,16 60,8 C62,16 64,36 60,60',
  },
  vine: {
    label: '藤蔓', form: 'vine', petals: 6, coreRadius: 6,
    petalPath: 'M60,60 C46,48 46,28 60,20 C74,28 74,48 60,60',
  },
}

export const PLANT_VARIETY_IDS = Object.keys(PLANT_VARIETIES) as TPlantVariety[]

/**
 * form 辨识骨架：主花瓣是通用放射形，单靠它竹/兰画不出辨识度。
 * 按 form 追加的描边结构 path（stroke 不 fill），让竹有竹节斜叶、兰有细长弧叶、
 * 松有针叶簇、藤有缠绕曲线；花类保持简洁萼片。
 * 每条 path 放在 viewBox 0 0 120 120 内，颜色走 palette 注入（与画风正交）。
 */
export const FORM_SKELETON: Record<IPlantVarietyConfig['form'], string[]> = {
  // 草叶型（兰/竹/蒲公英）：主茎 + 左右斜出的披针叶，辨识骨架共享
  grass: [
    'M60,112 L58,84 L60,56 L58,30',
    'M59,86 Q42,72 30,74 Q45,80 59,86',
    'M59,60 Q78,46 90,48 Q74,55 59,60',
    'M58,36 Q44,24 34,26 Q48,32 58,36',
  ],
  // 松：主干 + 三层针叶簇（侧枝短刺）
  tree: [
    'M60,114 L60,62',
    'M60,90 Q38,84 26,72 Q44,74 60,82',
    'M60,76 Q82,70 94,58 Q76,60 60,68',
    'M60,62 Q44,52 34,42 Q50,46 60,56',
  ],
  // 藤：S 形缠绕主藤 + 卷须
  vine: [
    'M48,114 Q78,96 50,78 Q22,60 54,42 Q82,26 62,12',
    'M50,78 Q38,70 32,60',
    'M54,42 Q68,34 76,24',
  ],
  // 花类（荷/菊/睡莲）：短萼托，不抢主花
  flower: [
    'M60,114 Q52,98 60,84 Q68,98 60,114',
  ],
}

/** 按档位取骨架条数：芽 1 条 → 盛放 4 条，结构随进度递进 */
export function skeletonCountOf(stage: TPlantStage): number {
  return Math.max(1, Math.round(4 * geometryOf(stage).petals))
}

/** 四包画风色板（与主项目 almanac PALETTE_HEX 同值，theme 不写死 hex） */
export const GARDEN_PALETTES: Record<TGardenPalette, {
  label: string
  color: string
  petalColor: string
  coreColor: string
}> = {
  theme: {
    label: '跟随主题',
    color: 'var(--accent)',
    petalColor: 'var(--accent)',
    coreColor: 'var(--accent)',
  },
  vermilion: {
    label: '朱砂',
    color: '#c5402e', petalColor: '#d96b52', coreColor: '#8f2a1d',
  },
  jade: {
    label: '青绿',
    color: '#6e9c8e', petalColor: '#96bfae', coreColor: '#416e61',
  },
  gold: {
    label: '金碧',
    color: '#b07a3c', petalColor: '#d4a35c', coreColor: '#7d4f1e',
  },
  moon: {
    label: '月白',
    color: '#5c84a0', petalColor: '#93b4c8', coreColor: '#355a75',
  },
}

export const GARDEN_PALETTE_IDS = Object.keys(GARDEN_PALETTES) as TGardenPalette[]

export const STAGE_LABELS: Record<TPlantStage, string> = {
  sprout: '芽', bud: '苞', half: '半开', bloom: '盛放', seed: '结籽',
}

/** 五档对 progress 的占比（语义锁定） */
export function stageOf(progress: number): TPlantStage {
  if (!Number.isFinite(progress)) return 'sprout'
  if (progress >= 100) return 'seed'
  if (progress >= 75) return 'bloom'
  if (progress >= 50) return 'half'
  if (progress >= 25) return 'bud'
  return 'sprout'
}

/** 每档的花瓣数系数与缩放（盛放 = 1，结籽退回但花心变大） */
const STAGE_GEOMETRY: Record<TPlantStage, { petals: number; scale: number; core: number }> = {
  sprout: { petals: 0.25, scale: 0.34, core: 0.2 },
  bud: { petals: 0.45, scale: 0.58, core: 0.45 },
  half: { petals: 0.7, scale: 0.82, core: 0.75 },
  bloom: { petals: 1, scale: 1, core: 1 },
  seed: { petals: 0.5, scale: 0.78, core: 1.25 },
}

export function geometryOf(stage: TPlantStage): { petals: number; scale: number; core: number } {
  return STAGE_GEOMETRY[stage] ?? STAGE_GEOMETRY.sprout
}

/** 按品种+档位算实际花瓣数（至少 1，避免芽档空指针） */
export function petalCountOf(variety: TPlantVariety, stage: TPlantStage): number {
  const base = PLANT_VARIETIES[variety]?.petals ?? 5
  return Math.max(1, Math.round(base * geometryOf(stage).petals))
}

/** 墨色浓淡 → 统一透明度通道（0 = 极淡，1 = 常规浓墨，不突破 1 防溢出） */
export function inkOpacityOf(inkDensity: number): number {
  if (!Number.isFinite(inkDensity)) return 1
  return Math.min(1, Math.max(0.35, inkDensity))
}

/** 输入归一化：脏 KV 不能让组件崩（fail-soft） */
export function normalizeVariety(v: unknown): TPlantVariety | null {
  return typeof v === 'string' && v in PLANT_VARIETIES ? (v as TPlantVariety) : null
}

export function normalizePalette(v: unknown): TGardenPalette {
  return typeof v === 'string' && v in GARDEN_PALETTES ? (v as TGardenPalette) : 'theme'
}
