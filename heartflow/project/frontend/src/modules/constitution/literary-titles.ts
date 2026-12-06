// ============================================================
// v21.3 语义层 · 弹性条款文学名双轨映射
// 只增 literaryTitle，不改 title；不改任何开关与效果目标。
// 文学名是叙事唯一真源（蓝图 v21.3 §二·补），运行时名保持不变。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const LITERARY_TITLES_KEY = 'ui:constitution-literary-titles'

export const LITERARY_TITLES: Readonly<Record<string, string>> = Object.freeze({
  'elastic-flow-first': '心流第一',
  'elastic-data-driven': '数据驱动自我探索',
  'elastic-exploration': '主动式探索引擎',
  'elastic-beginning': '无需理由',
  'elastic-belonging': '渐进式归属感',
  'elastic-faceless': '无脸人陪伴',
  'elastic-silence': '称呼的自由',
  'elastic-safety': '安全与永续',
  'elastic-rhythm': '不比昨天',
  'elastic-visualization': '时间/精力/情绪可视化',
  'elastic-self-care': '自我关怀种子',
  'elastic-boundary': '就近的灯',
  'elastic-relation': '关系纽带',
  'elastic-sanctuary': '安全岛',
  'elastic-patience': '暗处的门',
  'elastic-eternal': '永续与不灭',
  'elastic-breath': '庭院有自己的时间',
  'elastic-wholeness': '迟到的回应',
  'elastic-unfinished': '未完成的栖息地',
  'elastic-light-shadow': '允许弄乱',
  'elastic-daily-trace': '不必结果的权利',
  'elastic-stillness': '不必完全懂得',
  'elastic-scar': '伤痕也是纹理',
  'elastic-flowing': '可以喊疼',
  'elastic-tiny-weight': '愈合的时差',
  'elastic-accompany': '不替代的陪伴',
  'elastic-distance': '并肩的位置',
  'elastic-ritual': '不替你说完',
  'elastic-acceptance': '远近都自然',
  'elastic-inner-peace': '不问第二遍',
  'elastic-light-memory': '无重量的记忆',
  'elastic-forget': '允许遗忘',
  'elastic-response': '确认与回应',
  'elastic-glimmer': '细声也听得见',
  'elastic-return': '应答不必成篇',
  'elastic-slack': '不求解的话',
  'elastic-unclear': '允许不清楚',
  'elastic-convergence': '存在即资格',
  'elastic-rooting': '可见的出口',
  'elastic-container': '容器的存在方式',
  'elastic-perception-boundary': '感知的边界',
  'elastic-advisor-restraint': '幕僚的克制',
  'elastic-forget-right': '遗忘的权利',
  'elastic-seed-inherit': '记录的遗传',
  'elastic-seed-scope': '遗传的范围',
  'elastic-seed-revoke': '遗传的停止',
  'elastic-share-local': '分享的本地边界',
  'elastic-no-disturb': '禁打扰红线',
  'elastic-no-comparison': '禁攀比红线',
  'elastic-silent-default': '沉默的默认',
  'elastic-night-dim': '夜静调暗',
  'elastic-digital-sabbath': '数字安息日',
  'elastic-long-dormancy': '长眠守护',
})

export function literaryTitleOf(ruleId: string): string | undefined {
  return LITERARY_TITLES[ruleId]
}

/** 文学名展示开关：默认关，关闭时编辑器零额外 DOM */
export function areLiteraryTitlesVisible(): boolean {
  return getKV<boolean>(LITERARY_TITLES_KEY, false) === true
}

export function setLiteraryTitlesVisible(visible: boolean): void {
  setKV(LITERARY_TITLES_KEY, visible === true)
}
