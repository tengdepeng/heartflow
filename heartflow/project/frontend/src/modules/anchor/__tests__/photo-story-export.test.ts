// E2：故事页 HTML 纯函数层——自包含零外链、XSS 转义、三音乐模式、确定性、
// 空 slides 守卫、WebM 能力判定（零 DOM / 零 IO / 零网络）
import { describe, expect, it } from 'vitest'
import {
  STORY_LIMITS,
  buildStoryHtml,
  checkWebMCapability,
  escapeHtml,
  isStoryAudioDataUrl,
  isStoryImageDataUrl,
  isStoryMusic,
  normalizeStorySlide,
  normalizeStorySlides,
  storyNeedsCustomAudio,
  type StoryBuildOptions,
  type StorySlide,
} from '../photo-story-export'

const IMG = 'data:image/jpeg;base64,AAAA'
const AUDIO = 'data:audio/mpeg;base64,AAAA'
const SLIDE: StorySlide = { image: IMG, caption: '海边的傍晚', date: '2026-12-03', duration: 4 }
const OPTS: StoryBuildOptions = { title: '我的回忆', music: 'none' }

describe('白名单与归一化 fail-soft', () => {
  it('图片/音频 dataURL 严格校验，拒绝引号与任意链接注入', () => {
    expect(isStoryImageDataUrl(IMG)).toBe(true)
    expect(isStoryAudioDataUrl(AUDIO)).toBe(true)
    for (const bad of ['http://evil/x.png', '//evil/x', 'data:image/png;base64,AA" onerror="x', 'javascript:alert(1)', 1]) {
      expect(isStoryImageDataUrl(bad)).toBe(false)
    }
  })

  it('音乐模式只认三态', () => {
    expect(isStoryMusic('none')).toBe(true)
    expect(isStoryMusic('synth')).toBe(true)
    expect(isStoryMusic('custom')).toBe(true)
    for (const bad of ['DEFAULT', 'url', '__proto__', null]) expect(isStoryMusic(bad)).toBe(false)
  })

  it('单条 fail-soft：非法图片丢弃，时长限幅，文本截断', () => {
    expect(normalizeStorySlide(null)).toBeNull()
    expect(normalizeStorySlide({ image: 'https://evil/x' })).toBeNull()
    expect(normalizeStorySlide({ ...SLIDE, duration: 999 })).toEqual({ ...SLIDE, duration: STORY_LIMITS.maxDuration })
    expect(normalizeStorySlide({ ...SLIDE, duration: -5 })).toEqual({ ...SLIDE, duration: STORY_LIMITS.minDuration })
    const long = normalizeStorySlide({ ...SLIDE, caption: '字'.repeat(STORY_LIMITS.maxCaptionLen + 10) })
    expect(long?.caption).toHaveLength(STORY_LIMITS.maxCaptionLen)
  })

  it('数组 fail-soft：非数组空、逐条丢弃、条数上限截断', () => {
    expect(normalizeStorySlides(null)).toEqual([])
    expect(normalizeStorySlides([SLIDE, { image: 'bad' }, SLIDE])).toHaveLength(2)
    const many = Array.from({ length: STORY_LIMITS.maxSlides + 5 }, () => SLIDE)
    expect(normalizeStorySlides(many)).toHaveLength(STORY_LIMITS.maxSlides)
  })
})

describe('buildStoryHtml 自包含与确定性', () => {
  it('空 slides 返回空串（守卫，调用方据此不导出）', () => {
    expect(buildStoryHtml([], OPTS)).toBe('')
    expect(buildStoryHtml([{ image: 'bad' }] as unknown as StorySlide[], OPTS)).toBe('')
  })

  it('零外链：无 http(s)、无 // 协议相对、无外链 src', () => {
    const html = buildStoryHtml([SLIDE], { ...OPTS, music: 'synth', title: '回忆' })
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('<style>')
    expect(html).toContain('src="' + IMG + '"')
    expect(html).not.toContain('http://')
    expect(html).not.toContain('https://')
    expect(html).not.toContain('src="//')
  })

  it('同输入同输出（无时间戳 / 随机数）', () => {
    const a = buildStoryHtml([SLIDE, { ...SLIDE, date: '2025-12-03' }], { ...OPTS, music: 'synth' })
    const b = buildStoryHtml([SLIDE, { ...SLIDE, date: '2025-12-03' }], { ...OPTS, music: 'synth' })
    expect(a).toBe(b)
  })

  it('caption/date/title 全部 HTML 转义，注入串不原样出现', () => {
    const evil = '</script><script>alert(1)</script>'
    const html = buildStoryHtml([{ ...SLIDE, caption: evil, date: evil }], { ...OPTS, title: evil })
    expect(html).not.toContain(evil)
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(escapeHtml(`"'<>&`)).toBe('&quot;&#39;&lt;&gt;&amp;')
  })
})

describe('三音乐模式', () => {
  it('none：无 audio 标签、无合成脚本', () => {
    const html = buildStoryHtml([SLIDE], { ...OPTS, music: 'none' })
    expect(html).not.toContain('<audio')
    expect(html).not.toContain('createOscillator')
  })

  it('synth：内联 Web Audio 合成脚本，不嵌音频文件', () => {
    const html = buildStoryHtml([SLIDE], { ...OPTS, music: 'synth' })
    expect(html).toContain('createOscillator')
    expect(html).toContain('AudioContext')
    expect(html).not.toContain('<audio')
  })

  it('custom：仅合法 data:audio 才生成 audio 标签', () => {
    expect(buildStoryHtml([SLIDE], { ...OPTS, music: 'custom', customAudioDataUrl: AUDIO }))
      .toContain('<audio id="bgm" src="' + AUDIO + '" loop></audio>')
    expect(buildStoryHtml([SLIDE], { ...OPTS, music: 'custom', customAudioDataUrl: 'https://evil/a.mp3' }))
      .not.toContain('<audio')
    expect(storyNeedsCustomAudio([SLIDE], { ...OPTS, music: 'custom', customAudioDataUrl: AUDIO })).toBe(true)
    expect(storyNeedsCustomAudio([SLIDE], { ...OPTS, music: 'custom', customAudioDataUrl: '' })).toBe(false)
    expect(storyNeedsCustomAudio([], { ...OPTS, music: 'custom', customAudioDataUrl: AUDIO })).toBe(false)
    expect(storyNeedsCustomAudio([SLIDE], { ...OPTS, music: 'synth', customAudioDataUrl: AUDIO })).toBe(false)
  })

  it('非法 music 回落 none（fail-closed）', () => {
    const html = buildStoryHtml([SLIDE], { ...OPTS, music: 'bogus' as unknown as 'none' })
    expect(html).not.toContain('<audio')
    expect(html).not.toContain('createOscillator')
  })
})

describe('WebM 能力纯判定', () => {
  const caps = { mediaRecorder: true, captureStream: true, webmMime: true }
  it('三项齐全才支持', () => {
    expect(checkWebMCapability(caps)).toEqual({ supported: true, reason: '' })
  })
  it('缺任一能力返回结构化失败原因，不抛', () => {
    expect(checkWebMCapability({ ...caps, mediaRecorder: false }).supported).toBe(false)
    expect(checkWebMCapability({ ...caps, captureStream: false }).supported).toBe(false)
    expect(checkWebMCapability({ ...caps, webmMime: false }).supported).toBe(false)
    expect(checkWebMCapability({ mediaRecorder: false, captureStream: false, webmMime: false }).reason).toContain('MediaRecorder')
  })
})
