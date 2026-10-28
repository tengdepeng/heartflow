// ============================================================
// P3-1 · 存储用量 UTF-8 字节口径（容量投影不再低估中文内容）
// ------------------------------------------------------------
// 靶心：photoDiaryUsage 原只算 JS 字符数（.length / UTF-16 码元），
//       但 AES-GCM 加密按 UTF-8 字节计密文；中文等内容 1 字符 = 3 字节，
//       导致密文投影低估 ⇒ 进度条虚低、与 canWrite 拒写点矛盾。
//       修复：新增 totalBytes/imagesBytes/thumbsBytes/metaBytes 字节镜像，
//       调用方（PhotoStorageView / canWrite）改传 UTF-8 字节。
//
// 攻击面：
//  A  ASCII 内容下 bytes === chars（零行为变化）
//  B  中文 caption/tag 使 totalBytes > totalChars，且差额全部落在 meta（字节守恒）
//  C  utf8Len 与 TextEncoder 口径一致
// ============================================================
import { describe, it, expect } from 'vitest'
import { photoDiaryUsage, utf8Len } from '../photo-diary-analytics'

const asciiEntry = (images: string[], thumbs: string[] = []) => ({ images, thumbs }) as any

describe('photoDiaryUsage UTF-8 字节口径（P3-1）', () => {
  it('A ASCII 内容：totalBytes === totalChars，分项字节镜像等值', () => {
    const entries = [asciiEntry(['AAAA', 'BB'], ['t0', 't1']), asciiEntry(['CC'], ['t2'])]
    const u = photoDiaryUsage(entries)
    const json = JSON.stringify(entries)
    expect(u.totalChars).toBe(json.length)
    expect(u.totalBytes).toBe(utf8Len(json))
    expect(u.totalBytes).toBe(u.totalChars) // ASCII ⇒ 字节 = 字符
    expect(u.imagesBytes).toBe(u.imagesChars)
    expect(u.thumbsBytes).toBe(u.thumbsChars)
    expect(u.metaBytes).toBe(u.metaChars)
  })

  it('B 中文 caption 使字节>字符：差额全部落在 meta，字节守恒', () => {
    const caption = '今日山间晨雾，松风阵阵，心流涌动' // 中文 ⇒ 3 字节/字符
    const entries = [
      asciiEntry(['AAAA', 'BB'], ['t0']),
      { images: ['CC'], thumbs: ['t2'], caption } as any,
    ]
    const u = photoDiaryUsage(entries)
    // 整体：字节 > 字符（中文被 UTF-8 放大）
    expect(u.totalBytes).toBeGreaterThan(u.totalChars)
    // 图片/缩略图是 base64 ASCII ⇒ 字节镜像仍等于字符
    expect(u.imagesBytes).toBe(u.imagesChars)
    expect(u.thumbsBytes).toBe(u.thumbsChars)
    // 多出来的字节全部落在 meta（JSON 结构 + 中文说明/标签）
    expect(u.metaBytes).toBeGreaterThan(u.metaChars)
    // 字节守恒：totalBytes - imagesBytes - thumbsBytes === metaBytes
    expect(u.metaBytes).toBe(u.totalBytes - u.imagesBytes - u.thumbsBytes)
    // 与独立推导一致
    expect(u.totalBytes).toBe(utf8Len(JSON.stringify(entries)))
  })

  it('C utf8Len 与 TextEncoder 口径一致，且中文 1 字符 = 3 字节', () => {
    expect(utf8Len('hello')).toBe(5)
    expect(utf8Len('你好')).toBe(6) // 2 字符 × 3 字节
    expect(utf8Len('a你b')).toBe(5) // 1+3+1
  })
})
