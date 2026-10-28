// ============================================================
// 存储用量视图 · P2-1 加密态容量口径对齐（回归）
// ------------------------------------------------------------
// 待测：src/components/PhotoStorageView.vue
// 回归点：usage.totalChars 是明文字符数，但 localStorage 后端加密用户落盘的是
//   密文信封（实测膨胀 ≈2.667×）。进度条/分档曾直接拿明文比预算，导致加密用户
//   在磁盘已 ~95% 时 UI 仍显示 ~34%，与底层 canWrite 拒写自相矛盾（QA 实测）。
//   修复后总览与分项均走密文投影口径（estimateEnvelopeLen）。
//
// 攻击面：
//  V1  加密关闭 ⇒ 显示百分比 = 明文 totalChars / 预算
//  V2  加密开启 ⇒ 显示百分比 = estimateEnvelopeLen(totalBytes) / 预算（应显著更高）
//  V3  临界复现：明文 ~36% 的区间，加密态应显示 ≥90%（矛盾消除）
//  V4  分项明细绝对字节随密文投影缩放（images/thumbs/meta 求和 ≈ 总览 usedChars）
//  V5  分档（level）随投影口径走，加密临界的「已超预算」与非加密对齐
// ============================================================
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { encryptionActive } from '../../engine/storage/unlock-state'
import {
  estimateEnvelopeLen,
  PHOTO_SOFT_LIMIT_CHARS,
} from '../../modules/anchor/photo-diary'
import { photoUsageLevel, formatPhotoBytes } from '../../modules/anchor/photo-diary-analytics'
import PhotoStorageView from '../PhotoStorageView.vue'

const MB = 1_048_576
const DEFAULT_BUDGET_MB = Math.round((PHOTO_SOFT_LIMIT_CHARS / MB) * 10000) / 10000
const budgetChars = Math.round(DEFAULT_BUDGET_MB * MB)

/** 造一份 usage：images/thumbs/meta 占比 80/10/10，便于校验分项求和。
 *  byteMult 模拟「字符数→UTF-8 字节」倍数：ASCII=1（字符=字节），纯中文=3（P3-1 中文低估回归）。 */
function usage(totalChars: number, byteMult = 1): any {
  const images = Math.round(totalChars * 0.8)
  const thumbs = Math.round(totalChars * 0.1)
  const meta = Math.max(0, totalChars - images - thumbs)
  const mk = (c: number) => Math.round(c * byteMult)
  return {
    imagesChars: images,
    thumbsChars: thumbs,
    metaChars: meta,
    totalChars,
    imagesBytes: mk(images),
    thumbsBytes: mk(thumbs),
    metaBytes: mk(meta),
    totalBytes: mk(totalChars),
  }
}

function detail(): any {
  return { diaryChars: 0, trashChars: 0, totalChars: 0, backend: 'localStorage' as const }
}

function pctText(wrapper: any): number {
  return Number(wrapper.get('[data-test="pd-storage-pct"]').text().replace('%', ''))
}

beforeEach(() => {
  encryptionActive.value = false
})
afterEach(() => {
  encryptionActive.value = false
})

describe('PhotoStorageView · P2-1 加密态容量口径', () => {
  it('V1 加密关闭：百分比 = 明文 totalChars / 预算', () => {
    const u = usage(1_000_000)
    const wrapper = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    const expected = Math.round((u.totalChars / budgetChars) * 100)
    expect(pctText(wrapper)).toBe(expected)
    // 分项明细绝对字节 = 明文（加密关闭时 cipherFactor=1）
    expect(wrapper.text()).toContain(`${Math.round(u.imagesChars / 1024)} KB`)
  })

  it('V2 加密开启：百分比走密文投影，且显著高于明文', () => {
    encryptionActive.value = true
    const u = usage(1_000_000)
    const wrapper = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    const used = estimateEnvelopeLen(u.totalBytes)
    const expected = Math.round((used / budgetChars) * 100)
    const shown = pctText(wrapper)
    expect(shown).toBe(expected)
    // 核心修复：加密态应远高于明文口径
    const plain = Math.round((u.totalChars / budgetChars) * 100)
    expect(shown).toBeGreaterThan(plain + 30)
    // 分项明细绝对字节随密文投影缩放（images 段 = imagesBytes * cipherFactor）
    const cipherFactor = used / u.totalBytes
    const expectedImages = Math.round(u.imagesBytes * cipherFactor)
    expect(wrapper.text()).toContain(formatPhotoBytes(expectedImages))
  })

  it('V3 临界复现：明文 ~36% 区间，加密态应显示 ≥90%（消除矛盾）', () => {
    // 选 totalChars 使明文 pct ≈ 36%
    const plainTarget = 0.36
    const totalChars = Math.round(budgetChars * plainTarget)
    const u = usage(totalChars)

    encryptionActive.value = false
    const plainWrapper = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    const plainPct = pctText(plainWrapper)
    expect(plainPct).toBeLessThan(45) // 确属「看着还很空」的区间

    encryptionActive.value = true
    const encWrapper = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    const encPct = pctText(encWrapper)
    expect(encPct).toBeGreaterThanOrEqual(90) // 实际已逼近磁盘上限
  })

  it('V4 分项明细求和 ≈ 总览 usedChars（加密态）', () => {
    encryptionActive.value = true
    const u = usage(1_200_000)
    const used = estimateEnvelopeLen(u.totalBytes)
    const cipherFactor = used / u.totalBytes
    const sumParts = Math.round(u.imagesBytes * cipherFactor) + Math.round(u.thumbsBytes * cipherFactor) + Math.round(u.metaBytes * cipherFactor)
    // 因常量分摊，分项求和与 usedChars 允许 ±1 项常量级误差，但不应差出量级
    expect(Math.abs(sumParts - used)).toBeLessThan(400)
  })

  it('V5 分档随投影口径：加密态比明文更严（对齐底层拦截）', () => {
    // 明文 30% ⇒ safe；但密文投影后已逼近上限，应升档
    const totalChars = Math.round(budgetChars * 0.3)
    const u = usage(totalChars)
    encryptionActive.value = false
    const plain = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    expect(plain.get('[data-test="pd-storage-level"]').text()).toBe('安全')

    encryptionActive.value = true
    const enc = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    const used = estimateEnvelopeLen(u.totalBytes)
    const encLevel = photoUsageLevel(used, budgetChars)
    // 投影后必然比明文（safe）更严；渲染分档与纯函数一致
    expect(['notice', 'warning', 'critical']).toContain(encLevel)
    const labelMap: Record<string, string> = { safe: '安全', notice: '接近上限', warning: '即将写满', critical: '已超预算' }
    expect(enc.get('[data-test="pd-storage-level"]').text()).toBe(labelMap[encLevel])
  })

  it('V6 加密态 UTF-8 口径：中文等字节>字符的内容不再被低估（P3-1）', () => {
    // 极端场景：纯中文明文，字符数 100 万但 UTF-8 字节 300 万（3 字节/字符）。
    // 旧口径（按 .length 字符数投影）会严重低估密文体积 ⇒ 进度条虚低、与 canWrite 矛盾。
    const u = usage(1_000_000, 3)
    encryptionActive.value = true
    const encWrapper = mount(PhotoStorageView, { props: { usage: u, detail: detail(), trashCount: 0 } })
    const encPct = pctText(encWrapper)
    // 组件必须按字节投影（totalBytes），而非按字符（totalChars，旧口径）
    const expectedByBytes = Math.round((estimateEnvelopeLen(u.totalBytes) / budgetChars) * 100)
    const expectedByChars = Math.round((estimateEnvelopeLen(u.totalChars) / budgetChars) * 100)
    expect(encPct).toBe(expectedByBytes)
    expect(encPct).toBeGreaterThan(expectedByChars) // 字节口径 > 字符口径，证明不再低估
  })
})
