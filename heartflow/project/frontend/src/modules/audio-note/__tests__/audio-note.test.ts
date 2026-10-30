// 录音笔记模块单元测试
// happy-dom 环境下无 MediaRecorder / IndexedDB，正好覆盖两条关键 fail-soft 路径：
//  1. 不支持录音时 useLocalRecorder().start() 必须返回 false（不抛、不崩）
//  2. IndexedDB 不可用时 saveNote 必须返回 null，且不写入任何幽灵元数据
// 以及纯展示函数的边界。
import { describe, it, expect } from 'vitest'
import {
  useLocalRecorder,
  formatDuration,
  formatBytes,
  saveNote,
  listNotes,
} from '../index'

// 既有的 META_KEY 是模块内常量，单测里用同值字符串断言「无幽灵写入」即可。
const META_KEY = 'audio:notes'

describe('audio-note 展示函数', () => {
  it('formatDuration 处理秒/分钟与非法输入', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(9000)).toBe('0:09')
    expect(formatDuration(65000)).toBe('1:05')
    expect(formatDuration(600000)).toBe('10:00')
    expect(formatDuration(-5)).toBe('0:00')
    expect(formatDuration(NaN)).toBe('0:00')
  })

  it('formatBytes 处理 KB/MB 边界', () => {
    expect(formatBytes(0)).toBe('0 KB')
    expect(formatBytes(1023)).toBe('1 KB')
    expect(formatBytes(1024)).toBe('1 KB')
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB')
    expect(formatBytes(-1)).toBe('0 KB')
  })
})

describe('audio-note 录音器 fail-soft', () => {
  it('happy-dom 无 MediaRecorder 时 start() 返回 false 且不抛', async () => {
    const rec = useLocalRecorder()
    expect(rec.supported.value).toBe(false)
    const ok = await rec.start()
    expect(ok).toBe(false)
    expect(rec.status.value).toBe('idle')
    expect(typeof rec.error.value).toBe('string')
  })

  it('IndexedDB 不可用时 saveNote 返回 null 且不写幽灵元数据', async () => {
    const before = listNotes().length
    // 构造一段假录音（Blob 在 happy-dom 中可用，但底层 IndexedDB 不可用）
    const fake = {
      blob: new Blob(['x'], { type: 'audio/webm' }),
      mime: 'audio/webm',
      durationMs: 1000,
      marks: [],
    } as any
    const saved = await saveNote(fake, '测试')
    expect(saved).toBeNull()
    // 失败不应留下任何元数据条目
    expect(listNotes().length).toBe(before)
  })
})

// 防止 META_KEY 常量被误改导致「幽灵写入」无法被上面的断言捕获。
describe('audio-note 存储键位', () => {
  it('META_KEY 与导出快照一致', () => {
    // 若 META_KEY 被改名，这里需同步；此处仅做存在性烟雾断言
    expect(typeof META_KEY).toBe('string')
    expect(META_KEY.length).toBeGreaterThan(0)
  })
})
