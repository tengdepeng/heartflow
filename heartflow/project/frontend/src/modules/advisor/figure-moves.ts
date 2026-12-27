import type { ActivityType } from './types'

export type MovePartName =
  | 'root'
  | 'shadow'
  | 'body'
  | 'torso'
  | 'head'
  | 'eyes'
  | 'armL'
  | 'forearmL'
  | 'armR'
  | 'forearmR'
  | 'legL'
  | 'shinL'
  | 'legR'
  | 'shinR'
  | 'prop'
  | 'zzz'

export interface MovePart {
  anim: string
  dur: number
}

export interface DollMove {
  id: string
  activity: ActivityType
  name: string
  /** 这个动作在调度器里停留的秒数 */
  seconds: number
  parts: Partial<Record<MovePartName, MovePart>>
}

type PartSeed = Partial<Record<MovePartName, [anim: string, dur: number]>>

export const MOVE_PART_ORDER: MovePartName[] = [
  'shadow', 'body', 'torso', 'head', 'eyes',
  'armL', 'forearmL', 'armR', 'forearmR',
  'legL', 'shinL', 'legR', 'shinR', 'prop', 'zzz',
]

const IDLE_LEGS: PartSeed = {
  legL: ['adp-leg-idle-l', 4.4],
  shinL: ['adp-shin-idle', 4.4],
  legR: ['adp-leg-idle-r', 4.4],
  shinR: ['adp-shin-idle', 4.4],
}

const BASE: Record<ActivityType, PartSeed> = {
  reading: {
    shadow: ['adp-shadow-idle', 4.2],
    body: ['adp-body-read', 3.4],
    head: ['adp-head-read', 3.4],
    armL: ['adp-read-arm-l', 3.4],
    forearmL: ['adp-read-forearm-l', 3.4],
    armR: ['adp-read-arm-r', 3.4],
    forearmR: ['adp-read-forearm-r', 2.3],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  writing: {
    shadow: ['adp-shadow-idle', 4.2],
    body: ['adp-body-write', 0.95],
    head: ['adp-head-write', 0.95],
    armL: ['adp-write-arm-l', 1.9],
    forearmL: ['adp-write-forearm-l', 1.9],
    armR: ['adp-write-arm-r', 0.5],
    forearmR: ['adp-write-forearm-r', 0.5],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  meditating: {
    shadow: ['adp-shadow-float', 4.6],
    body: ['adp-body-meditate', 4.6],
    head: ['adp-head-meditate', 4.6],
    armL: ['adp-meditate-arm-l', 4.6],
    forearmL: ['adp-meditate-forearm-l', 4.6],
    armR: ['adp-meditate-arm-r', 4.6],
    forearmR: ['adp-meditate-forearm-r', 4.6],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  cooking: {
    shadow: ['adp-shadow-idle', 4.2],
    body: ['adp-body-cook', 1.05],
    head: ['adp-head-cook', 1.05],
    armL: ['adp-cook-arm-l', 1.05],
    forearmL: ['adp-cook-forearm-l', 1.05],
    armR: ['adp-cook-arm-r', 1.05],
    forearmR: ['adp-cook-forearm-r', 0.85],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  gardening: {
    shadow: ['adp-shadow-idle', 4.2],
    body: ['adp-body-garden', 2.6],
    head: ['adp-head-garden', 2.6],
    armL: ['adp-garden-arm-l', 2.6],
    forearmL: ['adp-garden-forearm-l', 2.6],
    armR: ['adp-garden-arm-r', 2.6],
    forearmR: ['adp-garden-forearm-r', 2.6],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  crafting: {
    shadow: ['adp-shadow-idle', 4.2],
    body: ['adp-body-craft', 0.7],
    head: ['adp-head-craft', 0.7],
    armL: ['adp-craft-arm-l', 0.7],
    forearmL: ['adp-craft-forearm-l', 0.7],
    armR: ['adp-craft-arm-r', 0.7],
    forearmR: ['adp-craft-forearm-r', 0.7],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  resting: {
    shadow: ['adp-rest-shadow', 4.8],
    body: ['adp-body-rest', 4.8],
    head: ['adp-head-rest', 4.8],
    armL: ['adp-rest-arm-l', 4.8],
    forearmL: ['adp-rest-forearm', 4.8],
    armR: ['adp-rest-arm-r', 4.8],
    forearmR: ['adp-rest-forearm', 4.8],
    ...IDLE_LEGS,
    prop: ['adp-prop-float', 2.8],
  },
  wandering: {
    shadow: ['adp-wander-shadow', 1.05],
    body: ['adp-body-wander', 1.05],
    head: ['adp-head-wander', 2.1],
    armL: ['adp-wander-arm-l', 1.05],
    forearmL: ['adp-wander-forearm-l', 1.05],
    armR: ['adp-wander-arm-r', 1.05],
    forearmR: ['adp-wander-forearm-r', 1.05],
    legL: ['adp-wander-leg-l', 1.05],
    shinL: ['adp-wander-shin-l', 1.05],
    legR: ['adp-wander-leg-r', 1.05],
    shinR: ['adp-wander-shin-r', 1.05],
    prop: ['adp-prop-float', 2.8],
  },
  observing: {
    shadow: ['adp-shadow-idle', 4.2],
    body: ['adp-body-observe', 4.2],
    head: ['adp-head-observe', 4.2],
    armL: ['adp-observe-arm-l', 4.2],
    forearmL: ['adp-observe-forearm-l', 4.2],
    armR: ['adp-observe-arm-r', 4.2],
    forearmR: ['adp-observe-forearm-r', 4.2],
    legL: ['adp-observe-leg-l', 4.2],
    shinL: ['adp-shin-idle', 4.2],
    legR: ['adp-observe-leg-r', 4.2],
    shinR: ['adp-shin-idle', 4.2],
    prop: ['adp-prop-float', 2.8],
  },
  dreaming: {
    shadow: ['adp-dream-shadow', 5.2],
    body: ['adp-body-dream', 5.2],
    head: ['adp-head-dream', 5.2],
    armL: ['adp-dream-arm-l', 5.2],
    forearmL: ['adp-dream-forearm-l', 5.2],
    armR: ['adp-dream-arm-r', 5.2],
    forearmR: ['adp-dream-forearm-r', 5.2],
    legL: ['adp-dream-leg-l', 5.2],
    shinL: ['adp-dream-shin', 5.2],
    legR: ['adp-dream-leg-r', 5.2],
    shinR: ['adp-dream-shin-r', 5.2],
    prop: ['adp-prop-float', 2.8],
  },
}

/** 每个幕僚活动 12 个动作名（10 × 12 = 120 个动作） */
const MOVE_NAMES: Record<ActivityType, string[]> = {
  reading: ['托卷细读', '翻页小顿', '俯身入神', '歪头品味', '抬眼换气', '左右寻句', '展肩歇目', '倚左默念', '倚右默念', '颔首称是', '踮脚舒展', '合卷静神'],
  writing: ['伏案疾书', '笔尖轻顿', '侧身构思', '歪头推敲', '抬眼远望', '左右寻典', '展肩松腕', '倚左誊写', '倚右誊写', '颔首落笔', '踮脚舒腕', '搁笔静思'],
  meditating: ['盘息入定', '气沉丹田', '松肩垂息', '侧首听息', '仰息纳光', '左右观息', '云手松展', '左沉吐纳', '右沉吐纳', '颔首归息', '浮身轻定', '收念静神'],
  cooking: ['起锅轻颠', '搅勺试味', '俯身调味', '歪头闻香', '抬眼歇手', '左右找料', '展肩松腕', '倚左尝味', '倚右尝味', '颔首满意', '踮脚翻炒', '关火候汤'],
  gardening: ['蹲身培土', '轻拨新芽', '俯身细看', '歪头端详', '直腰歇息', '左右赏花', '展肩舒展', '倚左修枝', '倚右修枝', '颔首欣慰', '踮脚浇水', '静看花开'],
  crafting: ['举锤轻敲', '细磨边角', '俯身校准', '歪头打量', '停锤端详', '左右取件', '展肩松腕', '倚左打磨', '倚右打磨', '颔首点头', '踮脚够料', '收器静置'],
  resting: ['垂首小憩', '呼吸放缓', '侧头安睡', '抱臂歇神', '沉肩放松', '轻轻换气', '舒展肩颈', '微侧养神', '稳稳安眠', '浅浅点头', '浮息入静', '安宁收神'],
  wandering: ['庭院漫步', '轻快小跑', '放缓脚步', '仰头看景', '驻足张望', '左右赏花', '展臂迎风', '左转踱步', '右转踱步', '颔首致意', '踮脚步月', '慢行收步'],
  observing: ['背手巡视', '凝神细看', '探身前望', '侧耳倾听', '抬头望天', '左右扫视', '松肩换势', '左移一步', '右移一步', '颔首记下', '踮脚远眺', '静立收神'],
  dreaming: ['闭目入梦', '轻浮云端', '侧首梦游', '抱梦安眠', '缓缓呼吸', '轻摆手指', '舒展梦翼', '左飘一段', '右飘一段', '梦中点头', '浮身轻转', '沉入梦乡'],
}

interface Variant {
  mods: PartSeed
  seconds: number
}

function v(mods: PartSeed, seconds: number): Variant {
  return { mods, seconds }
}

/** 清醒活动：同一活动下的十二种体态/手势/重心/节奏 */
const ACTIVE_VARIANTS: Variant[] = [
  v({}, 5.6),
  v({ body: ['adp-gest-body-bob', 1.5], torso: ['adp-gest-torso-sway', 2.4] }, 4.8),
  v({ body: ['adp-gest-body-lean', 3.6] }, 5.4),
  v({ head: ['adp-gest-head-tilt-l', 3.8] }, 5.2),
  v({ head: ['adp-gest-head-up', 3.4], armL: ['adp-arm-idle-l', 3.4], forearmL: ['adp-forearm-idle', 3.2], armR: ['adp-arm-idle-r', 3.4], forearmR: ['adp-forearm-idle', 3.2] }, 4.6),
  v({ head: ['adp-gest-head-glance', 4.2] }, 5.4),
  v({ armL: ['adp-gest-arm-l-high', 3.6], armR: ['adp-gest-arm-r-high', 3.6], forearmL: ['adp-gest-forearm-wave-l', 2.8], forearmR: ['adp-gest-forearm-wave-r', 2.8], body: ['adp-gest-body-tiptoe', 3.6], shadow: ['adp-shadow-idle', 3.2] }, 4.4),
  v({ body: ['adp-gest-body-sway-l', 4.0], legL: ['adp-gest-leg-tap-l', 2.8], shinL: ['adp-gest-shin-bounce-l', 2.6] }, 5.2),
  v({ body: ['adp-gest-body-sway-r', 4.0], legR: ['adp-gest-leg-tap-r', 2.8], shinR: ['adp-gest-shin-bounce-r', 2.6] }, 5.2),
  v({ head: ['adp-gest-head-nod', 2.8] }, 4.4),
  v({ body: ['adp-gest-body-tiptoe', 3.2], armL: ['adp-gest-arm-l-out', 3.2], armR: ['adp-gest-arm-r-out', 3.2], forearmL: ['adp-gest-forearm-wave-l', 3.4], forearmR: ['adp-gest-forearm-wave-r', 3.4], legL: ['adp-gest-leg-tap-l', 2.4], legR: ['adp-gest-leg-tap-r', 2.4] }, 4.2),
  v({ body: ['adp-body-breathe', 5.0], head: ['adp-head-idle', 5.0], armL: ['adp-arm-idle-l', 4.8], armR: ['adp-arm-idle-r', 4.8], forearmL: ['adp-forearm-idle', 4.8], forearmR: ['adp-forearm-idle', 4.8] }, 5.8),
]

/** 安静活动：闭眼/休息/入梦时的轻柔动作，不做大伸展 */
const CALM_VARIANTS: Variant[] = [
  v({}, 7.2),
  v({ body: ['adp-body-breathe', 5.4], torso: ['adp-gest-torso-sway', 5.0] }, 6.6),
  v({ head: ['adp-gest-head-tilt-l', 5.2] }, 6.8),
  v({ head: ['adp-gest-head-tilt-r', 5.2] }, 6.8),
  v({ head: ['adp-head-idle', 5.0] }, 6.2),
  v({ shadow: ['adp-shadow-idle', 4.8], prop: ['adp-gest-prop-sway', 4.2] }, 6.2),
  v({ armL: ['adp-rest-arm-l', 5.0], armR: ['adp-rest-arm-r', 5.0], forearmL: ['adp-rest-forearm', 5.0], forearmR: ['adp-rest-forearm', 5.0] }, 6.4),
  v({ body: ['adp-gest-body-sway-l', 6.0] }, 7.0),
  v({ body: ['adp-gest-body-sway-r', 6.0] }, 7.0),
  v({ head: ['adp-gest-head-nod', 4.6], body: ['adp-body-breathe', 5.0] }, 6.0),
  v({ torso: ['adp-torso-idle', 5.4], head: ['adp-gest-head-up', 5.6] }, 6.8),
  v({ head: ['adp-gest-head-tilt-l', 6.0], shadow: ['adp-shadow-float', 5.4], body: ['adp-body-breathe', 5.6] }, 7.4),
]

function buildMove(activity: ActivityType, index: number): DollMove {
  const names = MOVE_NAMES[activity]
  const calm = activity === 'resting' || activity === 'dreaming' || activity === 'meditating'
  const variants = calm ? CALM_VARIANTS : ACTIVE_VARIANTS
  const variant = variants[index] ?? variants[0]
  const seed: PartSeed = { ...BASE[activity] }
  for (const [k, val] of Object.entries(variant.mods) as [MovePartName, [string, number]][]) {
    seed[k] = val
  }
  // 园艺、烹饪本就需要弯腰低头；伸展/换气动作仍保留身体基础韵律，避免动作叠加后失真
  if (!calm && activity === 'gardening' && index === 6) {
    seed.body = ['adp-body-breathe', 3.6]
    seed.head = ['adp-gest-head-up', 3.6]
  }
  // 散步/巡视：涉及脚步的额外动作不破坏原有步行/巡视节奏
  if (!calm && (activity === 'wandering' || activity === 'observing')) {
    if (index === 7 || index === 8 || index === 10) {
      for (const k of ['legL', 'shinL', 'legR', 'shinR'] as MovePartName[]) {
        if (BASE[activity][k]) seed[k] = BASE[activity][k]
      }
    }
  }
  // 冥想：保留原悬浮手势，只变呼吸、头向与光影
  if (activity === 'meditating') {
    for (const k of ['armL', 'forearmL', 'armR', 'forearmR'] as MovePartName[]) {
      seed[k] = BASE[activity][k]
    }
  }
  const parts: Partial<Record<MovePartName, MovePart>> = {}
  for (const [k, val] of Object.entries(seed) as [MovePartName, [string, number]][]) {
    parts[k] = { anim: val[0], dur: val[1] }
  }
  return {
    id: `${activity}-${String(index + 1).padStart(2, '0')}`,
    activity,
    name: names[index] ?? names[0],
    seconds: variant.seconds,
    parts,
  }
}

export const ADVISOR_MOVES: DollMove[] = (Object.keys(BASE) as ActivityType[])
  .flatMap((activity) => Array.from({ length: 12 }, (_, i) => buildMove(activity, i)))

const MOVES_BY_ACTIVITY: Record<ActivityType, DollMove[]> = ADVISOR_MOVES.reduce((acc, m) => {
  (acc[m.activity] ||= []).push(m)
  return acc
}, {} as Record<ActivityType, DollMove[]>)

export function movesForActivity(activity: ActivityType): DollMove[] {
  return MOVES_BY_ACTIVITY[activity] ?? MOVES_BY_ACTIVITY.resting
}

/** 把动作编译成 CSS 变量（各关节独立时长与负延迟相位，避免整齐划一） */
export function moveToCssVars(move: DollMove, seed: number, baseDelay: number): Record<string, string> {
  const vars: Record<string, string> = {}
  MOVE_PART_ORDER.forEach((part, order) => {
    const spec = move.parts[part]
    if (!spec) return
    const dur = Math.max(0.35, Number(spec.dur.toFixed(2)))
    const delay = -(((baseDelay + seed * 0.29 + order * 0.17) % dur + dur) % dur)
    vars[`--mv-${part}`] = spec.anim
    vars[`--mv-${part}-d`] = `${dur}s`
    vars[`--mv-${part}-dl`] = `${delay.toFixed(2)}s`
  })
  return vars
}