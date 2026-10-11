import { describe, it, expect } from 'vitest'
import {
  SA_VOWELS,
  sanskritVowelSandhiCore,
  sanskritVowelSandhi,
  sanskritVisargaSandhiCore,
  sanskritVisargaSandhi,
  sanskritConsonantSandhiCore,
  sanskritConsonantSandhi,
  sanskritExternalSandhi,
} from '../morphology-sanskrit-sandhi'

describe('古典语引 梵语连声(sandhi)子系统（波次② 首切）', () => {
  it('SA_VOWELS 含 13 个 IAST 元音（含长短/ṛ/双元音）', () => {
    expect([...SA_VOWELS].sort()).toEqual(
      ['a', 'ā', 'ai', 'au', 'e', 'ḷ', 'i', 'ī', 'o', 'ṛ', 'ṝ', 'u', 'ū'].sort(),
    )
  })

  // ---- (A) 外部元音连声：sanskritVowelSandhiCore ----
  describe('元音连声 · 同元音延长', () => {
    it('a·a → ā（rāma + aśva → rāmāśva）', () => {
      expect(sanskritVowelSandhiCore('rāma', 'aśva')).toBe('rāmāśva')
    })
    it('i·i → ī（iti + indra → itīndra）', () => {
      expect(sanskritVowelSandhiCore('iti', 'indra')).toBe('itīndra')
    })
    it('u·u → ū（guru + ūrdhva → gurūrdhva）', () => {
      expect(sanskritVowelSandhiCore('guru', 'ūrdhva')).toBe('gurūrdhva')
    })
  })

  describe('元音连声 · a/ā + 元音', () => {
    it('a + i → e（deva + indra → devendra）', () => {
      expect(sanskritVowelSandhiCore('deva', 'indra')).toBe('devendra')
    })
    it('a + u → o（deva + udaya → devodaya）', () => {
      expect(sanskritVowelSandhiCore('deva', 'udaya')).toBe('devodaya')
    })
    it('a + ṛ → ar（deva + ṛṣi → devarṣi）', () => {
      expect(sanskritVowelSandhiCore('deva', 'ṛṣi')).toBe('devarṣi')
    })
    it('a + ḷ → al（deva + ḷ → deval）', () => {
      expect(sanskritVowelSandhiCore('deva', 'ḷ')).toBe('deval')
    })
  })

  describe('元音连声 · i/u/ṛ + 元音 → 滑音', () => {
    it('i + a → ya（iti + asti → ityasti）', () => {
      expect(sanskritVowelSandhiCore('iti', 'asti')).toBe('ityasti')
    })
    it('u + a → va（guru + asti → gurvasti）', () => {
      expect(sanskritVowelSandhiCore('guru', 'asti')).toBe('gurvasti')
    })
    it('ṛ + a → ra（pṛ + asti → prasti）', () => {
      expect(sanskritVowelSandhiCore('pṛ', 'asti')).toBe('prasti')
    })
  })

  describe('元音连声 · e/ai/o/au + a', () => {
    it('e + a → aya（te + api → tayapi）', () => {
      expect(sanskritVowelSandhiCore('te', 'api')).toBe('tayapi')
    })
    it('ai + a → āya（hai + a → hāya）', () => {
      expect(sanskritVowelSandhiCore('hai', 'a')).toBe('hāya')
    })
    it('o + a → ava（go + aśva → gavaśva）', () => {
      expect(sanskritVowelSandhiCore('go', 'aśva')).toBe('gavaśva')
    })
    it('au + a → āva（nau + a → nāva）', () => {
      expect(sanskritVowelSandhiCore('nau', 'a')).toBe('nāva')
    })
  })

  describe('元音连声 · DEFER 区间与边界', () => {
    it('a + e 属 DEFER（deva + eva → core 返 null）', () => {
      expect(sanskritVowelSandhiCore('deva', 'eva')).toBeNull()
    })
    it('左词以辅音结尾（无元音边界）→ null', () => {
      expect(sanskritVowelSandhiCore('ram', 'krsna')).toBeNull()
    })
    it('右词以辅音开头（辅音连声 DEFER）→ null', () => {
      expect(sanskritVowelSandhiCore('deva', 'sthira')).toBeNull()
    })
    it('空串 → null', () => {
      expect(sanskritVowelSandhiCore('', 'a')).toBeNull()
      expect(sanskritVowelSandhiCore('a', '')).toBeNull()
    })
    it('以 ḥ 结尾的词不误判为元音结尾（留给 visarga 分支）→ null', () => {
      // 修正要点：tataḥ 的真实词末音是 visarga，不是前方的 a
      expect(sanskritVowelSandhiCore('tataḥ', 'iti')).toBeNull()
    })
  })

  // ---- (B) visarga(ḥ) 连声 ----
  describe('visarga 连声 · ḥ + 元音 → r', () => {
    it('tataḥ + iti → tatariti', () => {
      expect(sanskritVisargaSandhiCore('tataḥ', 'iti')).toBe('tatariti')
    })
    it('左词非 ḥ 结尾 → null', () => {
      expect(sanskritVisargaSandhiCore('tata', 'iti')).toBeNull()
    })
    it('右词以辅音开头（DEFER）→ null', () => {
      expect(sanskritVisargaSandhiCore('tataḥ', 'sthira')).toBeNull()
    })
  })

  // ---- 友好封装：无规则则空格分隔（hiatus） ----
  describe('友好封装 · hiatus 处理', () => {
    it('sanskritVowelSandhi DEFER 区间空格分隔（deva + eva → "deva eva"）', () => {
      expect(sanskritVowelSandhi('deva', 'eva')).toBe('deva eva')
    })
    it('sanskritVisargaSandhi 无规则空格分隔（tataḥ + sthira → "tataḥ sthira"）', () => {
      expect(sanskritVisargaSandhi('tataḥ', 'sthira')).toBe('tataḥ sthira')
    })
  })

  // ---- 外部连声总入口：先元音后 visarga，皆否则 hiatus ----
  describe('外部连声总入口 sanskritExternalSandhi', () => {
    it('元音路径优先（deva + indra → devendra）', () => {
      expect(sanskritExternalSandhi('deva', 'indra')).toBe('devendra')
    })
    it('元音不适用则走 visarga（tataḥ + iti → tatariti）', () => {
      expect(sanskritExternalSandhi('tataḥ', 'iti')).toBe('tatariti')
    })
    it('皆不适用 → hiatus 空格分隔（deva + tatra → "deva tatra"）', () => {
      expect(sanskritExternalSandhi('deva', 'tatra')).toBe('deva tatra')
    })
  })

  // ---- (C) 外部辅音连声：sanskritConsonantSandhiCore ----
  describe('辅音连声 · t/th/d/dh 同化', () => {
    it('t + 腭音 c → cc（tat + cintā → taccintā）', () => {
      expect(sanskritConsonantSandhiCore('tat', 'cintā')).toBe('taccintā')
    })
    it('d + 腭音 j → jj（tad + jana → tajjana）', () => {
      expect(sanskritConsonantSandhiCore('tad', 'jana')).toBe('tajjana')
    })
    it('t + 卷舌 ṭ → ṭṭ（tat + ṭīkā → taṭṭīkā）', () => {
      expect(sanskritConsonantSandhiCore('tat', 'ṭīkā')).toBe('taṭṭīkā')
    })
    it('t + 齿 t 保持 tt（tat + tantra → tattantra）', () => {
      expect(sanskritConsonantSandhiCore('tat', 'tantra')).toBe('tattantra')
    })
    it('t + 唇 p 保持 tp（tat + pada → tatpada）', () => {
      expect(sanskritConsonantSandhiCore('tat', 'pada')).toBe('tatpada')
    })
    it('t + 软腭 k 保持 tk（tat + kāla → tatkāla）', () => {
      expect(sanskritConsonantSandhiCore('tat', 'kāla')).toBe('tatkāla')
    })
  })

  describe('辅音连声 · n / s / m', () => {
    it('n + 腭 c → ñc（tan + citta → tañcitta）', () => {
      expect(sanskritConsonantSandhiCore('tan', 'citta')).toBe('tañcitta')
    })
    it('s + 腭 c → śc（vas + cintā → vaścintā）', () => {
      expect(sanskritConsonantSandhiCore('vas', 'cintā')).toBe('vaścintā')
    })
    it('s + 卷舌 ṭ → ṣṭ（vas + ṭīkā → vaṣṭīkā）', () => {
      expect(sanskritConsonantSandhiCore('vas', 'ṭīkā')).toBe('vaṣṭīkā')
    })
    it('m + 任意辅音 → ṃ（tam + dṛṣṭvā → taṃdṛṣṭvā）', () => {
      expect(sanskritConsonantSandhiCore('tam', 'dṛṣṭvā')).toBe('taṃdṛṣṭvā')
    })
    it('m + 软腭 k → ṃ（ram + krsna → raṃkrsna，经总入口）', () => {
      expect(sanskritExternalSandhi('ram', 'krsna')).toBe('raṃkrsna')
    })
  })

  describe('辅音连声 · 边界与 DEFER', () => {
    it('左词以元音结尾（非辅音）→ null', () => {
      expect(sanskritConsonantSandhiCore('rāma', 'tatra')).toBeNull()
    })
    it('右词以元音开头（元音/visarga 分支处理）→ null', () => {
      expect(sanskritConsonantSandhiCore('tad', 'asti')).toBeNull()
    })
    it('终辅音 k 不在建模子集（DEFER）→ null', () => {
      expect(sanskritConsonantSandhiCore('vāk', 'deva')).toBeNull()
    })
    it('友好封装 hiatus 空格分隔（rāma + tatra → "rāma tatra"）', () => {
      expect(sanskritConsonantSandhiCore('rāma', 'tatra')).toBeNull()
      expect(sanskritConsonantSandhi('rāma', 'tatra')).toBe('rāma tatra')
    })
    it('友好封装 DEFER 空格分隔（vāk + deva → "vāk deva"）', () => {
      expect(sanskritConsonantSandhi('vāk', 'deva')).toBe('vāk deva')
    })
  })

  describe('外部连声总入口 · 辅音分支', () => {
    it('总入口路由到辅音连声（tat + cintā → taccintā）', () => {
      expect(sanskritExternalSandhi('tat', 'cintā')).toBe('taccintā')
    })
    it('总入口路由到辅音连声（vas + ṭīkā → vaṣṭīkā）', () => {
      expect(sanskritExternalSandhi('vas', 'ṭīkā')).toBe('vaṣṭīkā')
    })
    it('总入口辅音不适用 → hiatus（rāma + tatra → "rāma tatra"）', () => {
      expect(sanskritExternalSandhi('rāma', 'tatra')).toBe('rāma tatra')
    })
  })
})
