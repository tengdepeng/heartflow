// ============================================================
// E2 · 回忆故事页 HTML（纯函数 + 模板，零 DOM / 零 IO / 零网络）
// ------------------------------------------------------------
// 输出自包含单文件：内联 CSS/JS、照片 dataURL 内嵌、无外链。
// 音乐三态：none=静默；synth=故事页内用 Web Audio 实时合成（不内嵌音频文件）；
// custom=<audio src="data:audio/...">（仅在导出时由浏览器层 resolve 后注入）。
// 所有文本（title/caption/date）走 HTML 转义；图片/音频 dataURL 走严格白名单，
// 杜绝引号/尖括号注入。同输入同输出（不含时间戳/随机数），便于单测。
// ============================================================

/** 故事页单张幻灯片 */
export interface StorySlide {
  /** data:image/...;base64,...（严格校验） */
  image: string
  caption: string
  date: string
  /** 停留秒数，限幅 1~30，默认 4 */
  duration: number
}

export type StoryMusic = 'none' | 'synth' | 'custom'
export type StoryTransition = 'none' | 'fade'

export interface StoryBuildOptions {
  title: string
  music: StoryMusic
  customAudioDataUrl?: string
  transition?: StoryTransition
}

export const STORY_LIMITS = {
  maxSlides: 200,
  minDuration: 1,
  maxDuration: 30,
  defaultDuration: 4,
  maxTitleLen: 80,
  maxCaptionLen: 200,
} as const

const DATA_IMAGE_RE = /^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/
const DATA_AUDIO_RE = /^data:audio\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/

/** 音乐模式白名单 */
export function isStoryMusic(raw: unknown): raw is StoryMusic {
  return raw === 'none' || raw === 'synth' || raw === 'custom'
}
/** 转场白名单 */
export function isStoryTransition(raw: unknown): raw is StoryTransition {
  return raw === 'none' || raw === 'fade'
}
/** 图片 dataURL 白名单（fail-closed，杜绝注入） */
export function isStoryImageDataUrl(raw: unknown): raw is string {
  return typeof raw === 'string' && DATA_IMAGE_RE.test(raw)
}
/** 音频 dataURL 白名单 */
export function isStoryAudioDataUrl(raw: unknown): raw is string {
  return typeof raw === 'string' && DATA_AUDIO_RE.test(raw)
}

/** HTML 文本转义（& < > " ' 全覆盖） */
export function escapeHtml(raw: string): string {
  const s = typeof raw === 'string' ? raw : ''
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function clamp(raw: unknown, lo: number, hi: number, fallback: number): number {
  const v = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback
}

/** 单条归一化：非法图片/超长文本丢弃；时长限幅不丢条 */
export function normalizeStorySlide(raw: unknown): StorySlide | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Partial<StorySlide>
  if (!isStoryImageDataUrl(s.image)) return null
  const date = typeof s.date === 'string' ? s.date.slice(0, 32) : ''
  const caption = typeof s.caption === 'string' ? s.caption.slice(0, STORY_LIMITS.maxCaptionLen) : ''
  return {
    image: s.image,
    caption,
    date,
    duration: clamp(s.duration, STORY_LIMITS.minDuration, STORY_LIMITS.maxDuration, STORY_LIMITS.defaultDuration),
  }
}

/** 数组归一化：非数组 → []；逐条 fail-soft；超上限截断 */
export function normalizeStorySlides(raw: unknown): StorySlide[] {
  if (!Array.isArray(raw)) return []
  const out: StorySlide[] = []
  for (const item of raw) {
    if (out.length >= STORY_LIMITS.maxSlides) break
    const slide = normalizeStorySlide(item)
    if (slide) out.push(slide)
  }
  return out
}

/** custom 音乐是否真有可用音频（非法 dataURL 视为 none，fail-closed） */
export function storyNeedsCustomAudio(
  slides: readonly StorySlide[],
  options: StoryBuildOptions,
): boolean {
  if (!slides.length || options.music !== 'custom') return false
  return isStoryAudioDataUrl(options.customAudioDataUrl)
}

/** WebM 能力判定（纯函数；浏览器层传入探测结果） */
export interface WebMCapability {
  mediaRecorder: boolean
  captureStream: boolean
  webmMime: boolean
}

export interface WebMCapabilityResult {
  supported: boolean
  reason: string
}

export function checkWebMCapability(cap: WebMCapability): WebMCapabilityResult {
  if (!cap.mediaRecorder) return { supported: false, reason: '当前浏览器不支持 MediaRecorder，WebM 导出不可用。' }
  if (!cap.captureStream) return { supported: false, reason: '当前浏览器不支持 canvas.captureStream，WebM 导出不可用。' }
  if (!cap.webmMime) return { supported: false, reason: '当前浏览器不支持 WebM 编码，请改用 HTML 故事页导出。' }
  return { supported: true, reason: '' }
}

/** 内联 Web Audio 合成脚本：柔和 C 大调三和弦循环，用户点击「播放配乐」后启动 */
const SYNTH_SCRIPT = `
(function(){
  var btn=document.getElementById('synthBtn');
  if(!btn)return;
  var ctx=null,nodes=[];
  function stop(){
    for(var i=0;i<nodes.length;i++){try{nodes[i].stop()}catch(e){}}
    nodes=[];
    if(ctx){try{ctx.close()}catch(e){}ctx=null}
  }
  function start(){
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC){btn.textContent='此浏览器不支持合成配乐';return}
    ctx=new AC();
    if(ctx.state==='suspended'&&ctx.resume)ctx.resume();
    var master=ctx.createGain();
    master.gain.value=0.05;
    master.connect(ctx.destination);
    var freqs=[261.63,329.63,392.0];
    for(var i=0;i<freqs.length;i++){
      var osc=ctx.createOscillator(),g=ctx.createGain();
      osc.type='sine';osc.frequency.value=freqs[i];
      g.gain.value=i===0?0.5:0.3;
      osc.connect(g);g.connect(master);osc.start();
      nodes.push(osc);
    }
    btn.textContent='停止配乐';
    btn.onclick=stop;
  }
  btn.onclick=function(){if(ctx)stop();else start()};
})();`

/**
 * 构建自包含故事页 HTML。空 slides 返回 ''（调用方据此不导出、不伪造成功）。
 * 输出确定性：无 Date.now / Math.random / 外部资源。
 */
export function buildStoryHtml(slides: readonly StorySlide[], options: StoryBuildOptions): string {
  const list = normalizeStorySlides(slides)
  if (!list.length) return ''

  const title = escapeHtml((options.title ?? '').slice(0, STORY_LIMITS.maxTitleLen)) || '回忆故事'
  const freq = typeof options.transition === 'string' && isStoryTransition(options.transition)
    ? options.transition : 'fade'
  const durations = list.map(s => Math.round(s.duration * 1000))
  const css =
    '*{box-sizing:border-box;margin:0;padding:0;}' +
    'body{background:#0d0b09;color:#dce4f0;font-family:-apple-system,"PingFang SC",sans-serif;overflow:hidden;}' +
    '#stage{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;}' +
    '.slide{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
    'opacity:0;transition:opacity .8s ease;}' +
    '.slide.active{opacity:1;}' +
    '.slide img{max-width:94vw;max-height:74vh;object-fit:contain;border-radius:8px;}' +
    '.meta{margin-top:18px;text-align:center;}' +
    '.date{font-size:13px;color:#8a97ad;}' +
    '.caption{font-size:18px;margin-top:6px;}' +
    '#bar{position:fixed;left:0;right:0;bottom:0;display:flex;gap:12px;align-items:center;' +
    'justify-content:center;padding:12px;background:rgba(8,10,14,.75);}' +
    '#bar button{color:#dce4f0;background:rgba(140,160,190,.18);border:1px solid rgba(140,160,190,.35);' +
    'border-radius:6px;padding:6px 14px;cursor:pointer;font-size:13px;}' +
    '#idx{font-size:12px;color:#8a97ad;}' +
    (freq === 'fade' ? '' : '.slide{transition:none;}')

  // 文本节点统一用转义后的 HTML；图片 src 已过严格 dataURL 白名单
  const slidesHtml = list.map((s, i) => {
    const date = escapeHtml(s.date)
    const caption = escapeHtml(s.caption)
    return '<div class="slide" data-i="' + i + '">' +
      '<img src="' + s.image + '" alt="' + (caption || date) + '" />' +
      '<div class="meta"><div class="date">' + date + '</div>' +
      (caption ? '<div class="caption">' + caption + '</div>' : '') +
      '</div></div>'
  }).join('')

  const music = isStoryMusic(options.music) ? options.music : 'none'
  const audioTag = music === 'custom' && isStoryAudioDataUrl(options.customAudioDataUrl)
    ? '<audio id="bgm" src="' + options.customAudioDataUrl + '" loop></audio>'
    : ''
  const synthBtn = music === 'synth' ? '<button id="synthBtn" type="button">播放配乐</button>' : ''
  const musicScript = music === 'synth' ? SYNTH_SCRIPT : ''
  const audioStart = music === 'custom' ? "var a=document.getElementById('bgm');if(a){a.play().catch(function(){})}" : ''

  const script =
    '(function(){' +
    'var ss=document.querySelectorAll(".slide"),n=ss.length,i=0,t=null,D=[' + durations.join(',') + '];' +
    'function show(k){for(var j=0;j<n;j++)ss[j].className="slide"+(j===k?" active":"");' +
    'var el=document.getElementById("idx");if(el)el.textContent=(k+1)+" / "+n}' +
    'function next(){i=(i+1)%n;show(i)}' +
    'function prev(){i=(i-1+n)%n;show(i)}' +
    'function play(){if(t)clearTimeout(t);(function tick(){show(i);' +
    't=setTimeout(function(){i=(i+1)%n;tick()},D[i]||4000)})()}' +
    'function pause(){if(t)clearTimeout(t);t=null}' +
    'var bar=document.getElementById("playBtn");if(bar)bar.onclick=function(){if(t)pause();else play()};' +
    'var nx=document.getElementById("nextBtn");if(nx)nx.onclick=next;' +
    'var pv=document.getElementById("prevBtn");if(pv)pv.onclick=prev;' +
    audioStart +
    'show(0);' +
    '})();'

  return (
    '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8" />' +
    '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
    '<title>' + title + '</title><style>' + css + '</style></head><body>' +
    '<div id="stage">' + slidesHtml + '</div>' +
    '<div id="bar">' +
    '<button id="prevBtn" type="button">上一张</button>' +
    '<button id="playBtn" type="button">播放/暂停</button>' +
    '<button id="nextBtn" type="button">下一张</button>' +
    '<span id="idx">1 / ' + String(list.length) + '</span>' + synthBtn +
    '</div>' + audioTag +
    '<script>' + script + '</script><script>' + musicScript + '</script>' +
    '</body></html>'
  )
}
