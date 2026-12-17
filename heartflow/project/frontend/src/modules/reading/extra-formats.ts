// ============================================================
// 阅览殿 · 扩展格式（静读天下借鉴清单 P3）· 默认关
// ------------------------------------------------------------
// DOCX / FB2 / HTML / MD / ZIP 早已在 book-import.ts 实现并默认开启，
// 属既有能力，不得因本案改动其行为（零行为变化）。
// 本模块只承载真正缺失的 CBZ：
//   1) 默认关：hf:reading:extra-formats-on 缺省 false；关闭时导入 CBZ 得到
//      友好提示（不再是乱码二进制），既有格式解析路径完全不动；
//   2) 本地解析：jszip 列图片页（已有依赖，零新增包），不联网；
//   3) 诚实边界：当前阅读器无图片页渲染能力，故只生成「页数 + 页面清单」
//      文本，不伪装成可正常阅读的漫画——避免清单警告的「假功能」。
// ============================================================

import { storage } from '../../engine/storage'

export const EXTRA_FORMAT_ON_KEY = 'hf:reading:extra-formats-on'

/** 扩展格式是否开启（缺省 false，默认关） */
export function isExtraFormatsEnabled(): boolean {
  return storage.getKV<boolean>(EXTRA_FORMAT_ON_KEY, false)
}

export function setExtraFormatsEnabled(on: boolean): void {
  storage.setKV(EXTRA_FORMAT_ON_KEY, on)
}

const IMAGE_RE = /\.(jpe?g|png|gif|webp|bmp)$/i

/** 关闭态的友好提示（不伪造解析结果） */
export function cbzDisabledText(name: string): string {
  const title = name.replace(/\.cbz$/i, '') || '未命名漫画'
  return `《${title}》是 CBZ 漫画压缩包。\n当前未开启扩展格式：请到「殿堂设置 → 扩展格式（P3）」开启「漫画 CBZ 支持」（默认关闭）后重新导入。`
}

/** 纯函数：由 zip 内文件名生成 CBZ 文本摘要（页数 + 页面清单） */
export function cbzSummary(name: string, entryNames: string[]): { title: string; text: string } {
  const images = entryNames
    .filter(n => IMAGE_RE.test(n) && !/(^|\/)__MACOSX\//i.test(n))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  const title = name.replace(/\.cbz$/i, '') || '未命名漫画'
  const text = images.length
    ? [
        `《${title}》共 ${images.length} 页漫画图片。`,
        '本阅读器当前仅渲染文字；图片页以清单形式列出，可用外部看图工具浏览原包。',
        '',
        '页面清单：',
        ...images.map((n, i) => `${i + 1}. ${n}`),
      ].join('\n')
    : '此 CBZ 内未找到可识别的图片页（jpg/png/gif/webp/bmp）。'
  return { title, text }
}

/** 解析 CBZ：列图片页 → 纯文本摘要。jszip 与 EPUB 同依赖，动态 import 不进首屏。 */
export async function parseCbz(file: File): Promise<{ title: string; text: string }> {
  const mod: any = await import('jszip')
  const JSZip = mod.default ?? mod
  const zip = await JSZip.loadAsync(file)
  const names = Object.values(zip.files)
    .filter((f: any) => !f.dir)
    .map((f: any) => f.name)
  return cbzSummary(file.name || '', names)
}
