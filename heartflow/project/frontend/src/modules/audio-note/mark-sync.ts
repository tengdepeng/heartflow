// ============================================================
// 录音笔记 · 文字打点与回放同步（深度借鉴第二轮 P1-3）
// 借鉴 Notability「录音同步回放」/ 有道云笔记「语音速记时间轴同步」。
// 复用既有 AudioMark.label 承载用户手写文字，零 schema 变更、零联网。
// ============================================================

import type { AudioMark } from './types'
import { formatDuration } from './types'

/** 当前播放时刻落在哪个打点区间（最后一个 tMs <= currentMs 的打点；无则 -1） */
export function activeMarkIndex(marks: AudioMark[], currentMs: number): number {
  if (!marks.length || currentMs < 0) return -1
  let idx = -1
  for (let i = 0; i < marks.length; i++) {
    if (marks[i].tMs <= currentMs) idx = i
    else break
  }
  return idx
}

/** 打点展示文案：有文字显示「时间 · 文字」，否则只显示时间 */
export function markDisplayText(mark: AudioMark): string {
  const text = (mark.label || '').trim()
  const time = formatDuration(mark.tMs)
  return text ? `${time} · ${text}` : time
}

/** 把所有文字打点整理成可贴进笔记的时间轴文本（纯函数） */
export function marksToTimelineText(marks: AudioMark[]): string {
  return [...marks]
    .sort((a, b) => a.tMs - b.tMs)
    .map((m) => `- ${markDisplayText(m)}`)
    .join('\n')
}

export interface AudioMarkDraft {
  title: string
  content: string
  tags: string[]
  markCount: number
}

/**
 * 第三轮 K28：把用户手写文字打点整理为可编辑的笔记草稿（纯函数）。
 * 只搬运手写文字与本地音频时刻，不做实时转写或 AI 摘要；无文字打点返回 null。
 */
export function buildDraftFromMarks(
  marks: AudioMark[],
  options?: { title?: string },
): AudioMarkDraft | null {
  const withText = [...marks]
    .sort((a, b) => a.tMs - b.tMs)
    .filter((m) => (m.label || '').trim())
  if (!withText.length) return null
  const title = options?.title ?? '录音打点草稿'
  const content = [
    `# ${title}`,
    '',
    `> 由 ${withText.length} 条文字打点整理 · 仅搬运用户手写文字与本地时刻`,
    '',
    ...withText.map((m) => `- ${markDisplayText(m)}`),
  ].join('\n').trimEnd() + '\n'
  return { title, content, tags: ['录音打点'], markCount: withText.length }
}
