// ============================================================
// T1-7：取景元数据 → 四诊表单草稿（只写备注，不做任何辨证判断）
// 纯函数：场景名取 photo-guide 真源，不复制标签表。
// ============================================================

import { sceneById, type CaptureRecord } from '../../photo-guide/photo-guide'

const LEVEL_LABEL: Record<CaptureRecord['level'], string> = {
  good: '良好',
  fair: '一般',
  poor: '需重拍',
}

function formatAt(at: string): string {
  const parsed = Date.parse(at)
  if (Number.isNaN(parsed)) return at
  // 用原始 ISO 截段，避免本地时区换算让「拍摄时间」与历史列表不一致
  return at.replace('T', ' ').slice(0, 16)
}

/** 生成可追加到备注的一行草稿，只陈述取景事实 */
export function captureDraftNote(capture: CaptureRecord): string {
  const scene = sceneById(capture.sceneId).label
  const level = LEVEL_LABEL[capture.level] ?? capture.level
  return `取景：${scene}；拍摄时间：${formatAt(capture.at)}；画质：${capture.score}/100（${level}）`
}

/** 追加草稿：已有备注保留在前，不覆盖用户输入 */
export function appendCaptureDraft(note: string, capture: CaptureRecord): string {
  const line = captureDraftNote(capture)
  const trimmed = note.trim()
  return trimmed ? `${trimmed}\n${line}` : line
}
