// ============================================================
// 留光阁 · 类型定义
// 冥想、反思、释怀、澄明
// ============================================================

/** 冥想类型 */
export type MeditationType = 'breath' | 'body_scan' | 'loving_kindness' | 'open_monitoring' | 'mindful_eating' | 'walking' | 'guided' | 'silent' | 'visualization' | 'mantra'

/** 冥想记录 */
export interface MeditationRecord {
  id: string
  type: MeditationType
  /** 时长（分钟） */
  duration: number
  /** 冥想前状态 */
  stateBefore: string
  /** 冥想后状态 */
  stateAfter: string
  /** 洞见/感悟 */
  insight?: string
  /** 日期 */
  date: string
  /** 时间戳 */
  timestamp: string
  /** 是否已归档（兼容第34条：允许遗忘，归档而非删除） */
  archived?: boolean
}

/** 释怀条目 */
export interface ReleaseEntry {
  id: string
  /** 需要释怀的内容 */
  content: string
  /** 释怀方式 */
  method: 'write' | 'burn' | 'float' | 'bury' | 'transform'
  /** 释怀后的感受 */
  feelingAfter?: string
  /** 是否完全释怀 */
  released: boolean
  date: string
  /** 是否已归档（兼容第34条：允许遗忘，归档而非删除） */
  archived?: boolean
}

/** 澄明状态 */
export type ClarityLevel = 'clouded' | 'unclear' | 'neutral' | 'clear' | 'crystal'

/** 留光阁状态 */
export interface LightState {
  /** 当前澄明度 */
  clarity: ClarityLevel
  /** 冥想总时长（分钟） */
  totalMeditationMinutes: number
  /** 释怀条目数 */
  releaseCount: number
  /** 连续冥想天数 */
  meditationStreak: number
  /** 阁内光点亮度 */
  lightIntensity: number
}

/** 冥想类型元数据（INCR-650 扩展：每种加预设引导 prompt 数组 + 建议时长） */
export const MEDITATION_TYPE_META: Record<MeditationType, {
  label: string; icon: string; description: string;
  /** INCR-650：预设引导语（温和、不命令式，每条 3-5 句） */
  prompts: string[];
  /** INCR-650：建议时长（分钟） */
  durationSuggestion: number;
}> = {
  breath: {
    label: '呼吸冥想', icon: '🌬️', description: '专注于呼吸的节奏，让思绪随气息流动',
    durationSuggestion: 5,
    prompts: [
      '找一个安静的地方坐下，让身体自然放松。',
      '闭上眼睛，把注意力轻轻放在鼻尖，感受空气的进与出。',
      '不必刻意改变呼吸的节奏——只是去观察它，像看云飘过天空。',
      '当思绪飘走时，温柔地把它带回到呼吸上。',
      '你在这里，此刻就是足够的。',
    ],
  },
  body_scan: {
    label: '身体扫描', icon: '🧘', description: '从头顶到脚尖，逐一感知身体各部位',
    durationSuggestion: 8,
    prompts: [
      '躺下来，让身体完全支撑在地面上。',
      '从头顶开始，慢慢移动觉察到额头、眉毛、眼睛周围。',
      '每到一个部位，只是去感知它的感受——紧、松、温、凉都好。',
      '继续往下到脸颊、下颌、颈部、肩膀……像一束光慢慢扫过。',
      '最后到脚趾，轻轻放松，让整个身体呼吸。',
    ],
  },
  loving_kindness: {
    label: '慈心冥想', icon: '💗', description: '向自己与他人发送善意与祝福',
    durationSuggestion: 6,
    prompts: [
      '先把慈心送给自己：「愿我平安，愿我健康，愿我被温柔对待。」',
      '想象一个你自然而然感到温暖的人，把同样的慈心送给他们。',
      '再送给一个你不太熟悉但心存善意的人。',
      '再送给一个让你有些摩擦的人——不必强求喜欢，只是送出去一份祝福。',
      '最后把这份慈心扩展到所有生命：「愿大家都平安喜乐。」',
    ],
  },
  open_monitoring: {
    label: '开放监控', icon: '👁️', description: '对当下体验保持不评判的觉察，开放接受一切所是',
    durationSuggestion: 15,
    prompts: [
      '找一个安静的地方坐下，让身体自然放松，不用刻意调整什么。',
      '把意识像一束光一样打开——允许一切感官体验自然而然地到来：声音、温度、气味、身体的触感。',
      '念头来了就来了，情绪起了就起了——不用抓住，也不用推开，让它们像云一样飘过。',
      '当你发现自己在评判时，温柔地注意到这个评判，然后轻轻回到开放的觉察上。',
      '在这份开放里，没有什么需要被修正，没有什么需要被达成——你只需要在这里，就够了。',
    ],
  },
  mindful_eating: {
    label: '正念进食', icon: '🍃', description: '在吃东西的每一刻，全然觉察食物的色、香、味与触感',
    durationSuggestion: 10,
    prompts: [
      '拿起食物，先观察它的样子——颜色、形状、纹理，像第一次见到它。',
      '放到鼻子下面轻轻闻一闻，感受它的香气如何唤起身体的反应。',
      '慢慢放进嘴里，先不咀嚼——让舌头去感受它的质地、温度、味道。',
      '开始咀嚼时，觉察每一下咀嚼带来的滋味变化——甜、酸、苦、咸，都去细细品味。',
      '吞咽之后，停顿一下，感受食物从喉咙滑到胃里的感觉，以及那份微妙的满足。',
    ],
  },
  walking: {
    label: '行走冥想', icon: '🚶', description: '在行走中觉察每一步的触感与节奏',
    durationSuggestion: 10,
    prompts: [
      '找一段平坦的小路，赤脚或穿薄袜都好。',
      '起步时慢慢走——觉察脚跟如何接触地面，然后是脚心、脚趾。',
      '感受重力如何支撑你的每一步，风如何轻轻抚过皮肤。',
      '每一次吸气时走一步，每一次呼气时走一步，让呼吸与步伐同频。',
      '你在走，路在延伸，一切都刚刚好。',
    ],
  },
  guided: {
    label: '引导冥想', icon: '🎧', description: '跟随引导语，进入深度放松状态',
    durationSuggestion: 10,
    prompts: [
      '让身体舒服地坐着或躺着，双手放在一个让你放松的位置。',
      '深呼吸三次——吸气时感受胸腔展开，呼气时让肩膀自然下沉。',
      '现在把注意力带到胸口的位置，感受心跳的节奏，不必评判，只是觉察。',
      '让念头像溪流一样流过，你是岸边的观察者，不介入，不追逐。',
      '当你准备好时，轻轻动一动手指和脚趾，慢慢回到这里。',
    ],
  },
  silent: {
    label: '静坐冥想', icon: '🧎', description: '在完全的静默中与自己相处',
    durationSuggestion: 15,
    prompts: [
      '选一个不会被打扰的时段，让自己安静地坐下。',
      '不必刻意控制什么——只是坐着，让静默包围你。',
      '听到声音就听到，想到念头就想到，不必推开任何东西。',
      '有时候什么都没有，有时候什么都有——都好。',
      '你已经在这里了，这就是全部。',
    ],
  },
  visualization: {
    label: '观想冥想', icon: '🌅', description: '在心中构建画面，引导内在体验',
    durationSuggestion: 7,
    prompts: [
      '闭上眼睛，想象一个让你感到安全的地方——可以是真实的，也可以是想象的。',
      '让这个画面慢慢清晰：色彩、温度、声音……每一个细节都鲜活起来。',
      '走进这个画面，让它的宁静慢慢充满你的身体。',
      '当你感到足够时，轻轻告别这个地方，知道你随时可以回来。',
      '现在睁开眼睛，把这份宁静带到接下来的时光里。',
    ],
  },
  mantra: {
    label: '持咒冥想', icon: '🔔', description: '重复一个词或短句，让心念归于一处',
    durationSuggestion: 8,
    prompts: [
      '选一个让你感到亲近的词或短句——可以是「平静」「平安」，或任何让你放松的声音。',
      '轻声念出来，让声音自然地从呼吸里流出。',
      '每一次念诵都让呼吸更深一点，心念更轻一点。',
      '当思绪飘走时，轻轻回到这个词上——就像把灯重新拧亮。',
      '慢慢停下来，只是呼吸，感受这个词留在你身上的温度。',
    ],
  },
}

/** 释怀方式元数据 */
export const RELEASE_METHOD_META: Record<string, { label: string; icon: string; ritual: string }> = {
  write: { label: '书写', icon: '✍️', ritual: '将心事写在纸上，然后轻轻折叠收起' },
  burn: { label: '焚化', icon: '🔥', ritual: '将写下的文字放入光中，看着它化为灰烬' },
  float: { label: '漂流', icon: '🍃', ritual: '将心事写在叶子上，放入溪流任其漂远' },
  bury: { label: '掩埋', icon: '🌱', ritual: '将心事埋入土中，让它化为养分' },
  transform: { label: '转化', icon: '🦋', ritual: '将负面情绪重新诠释，转化为成长的力量' },
}

/** 澄明等级元数据 */
export const CLARITY_LEVEL_META: Record<ClarityLevel, { label: string; icon: string; color: string }> = {
  clouded: { label: '阴翳', icon: '🌫️', color: '#95a5a6' },
  unclear: { label: '微朦', icon: '🌥️', color: '#bdc3c7' },
  neutral: { label: '平和', icon: '🌤️', color: '#3498db' },
  clear: { label: '晴朗', icon: '☀️', color: '#f1c40f' },
  crystal: { label: '澄澈', icon: '💎', color: '#e8f4fd' },
}

export const LIGHT_STORAGE_KEYS = {
  meditations: 'hf:light:meditations',
  releases: 'hf:light:releases',
  state: 'hf:light:state',
} as const