import { describe, it, expect } from 'vitest'
import {
  devanagariToIast,
  iastToDevanagari,
} from '../morphology-sanskrit-devanagari'
import {
  SANSKRIT_VERB_SEED,
  generateSanskritVerb,
} from '../morphology-sanskrit'

describe('古典语引 梵语 IAST ↔ 天城体变体映射（波次②）', () => {
  it('IAST → 天城体：梵语引擎真实词形（√as/√bhū/√kṛ/√vid 全部代表形）', () => {
    expect(iastToDevanagari('asti')).toBe('अस्ति')
    expect(iastToDevanagari('asmi')).toBe('अस्मि')
    expect(iastToDevanagari('bhavati')).toBe('भवति')
    expect(iastToDevanagari('bhavāmi')).toBe('भवामि')
    expect(iastToDevanagari('karoti')).toBe('करोति')
    expect(iastToDevanagari('karomi')).toBe('करोमि')
    expect(iastToDevanagari('vedmi')).toBe('वेद्मि')
    expect(iastToDevanagari('vetti')).toBe('वेत्ति')
  })

  it('天城体 → IAST：逆向还原同一批词形', () => {
    expect(devanagariToIast('अस्ति')).toBe('asti')
    expect(devanagariToIast('अस्मि')).toBe('asmi')
    expect(devanagariToIast('भवति')).toBe('bhavati')
    expect(devanagariToIast('भवामि')).toBe('bhavāmi')
    expect(devanagariToIast('करोति')).toBe('karoti')
    expect(devanagariToIast('करोमि')).toBe('karomi')
    expect(devanagariToIast('वेद्मि')).toBe('vedmi')
    expect(devanagariToIast('वेत्ति')).toBe('vetti')
  })

  it('双码点单元音 ai/au：依附辅音时用元音符号，词首时用独立元音', () => {
    // 辅音 + ai/au → 元音符号（कै/नौ）
    expect(iastToDevanagari('kai')).toBe('कै')
    expect(iastToDevanagari('nau')).toBe('नौ')
    expect(devanagariToIast('कै')).toBe('kai')
    expect(devanagariToIast('नौ')).toBe('nau')
    // 词首独立 ai/au → 独立元音（ऐ/औ）
    expect(iastToDevanagari('ai')).toBe('ऐ')
    expect(iastToDevanagari('au')).toBe('औ')
    expect(devanagariToIast('ऐ')).toBe('ai')
    expect(devanagariToIast('औ')).toBe('au')
  })

  it('辅音簇（virama 连写）：IAST 连续辅音 → 天城体加 virama', () => {
    // asti 的 st 辅音簇 → स् 不发 inherent a
    expect(iastToDevanagari('asti')).toBe('अस्ति')
    expect(devanagariToIast('अस्ति')).toBe('asti')
    // क्रमेत = क्-र-मे-त → krameta（末尾 त 发 inherent a）
    expect(iastToDevanagari('krameta')).toBe('क्रमेत')
    expect(devanagariToIast('क्रमेत')).toBe('krameta')
  })

  it('inherent a 规则：无元音辅音默认发 a（词尾），辅音簇则 virama', () => {
    // vetti 中 t 结尾带元音 i；karoti 中 k/r/o 显式元音
    expect(iastToDevanagari('karoti')).toBe('करोति')
    // IAST 的 'a'（inherent）对应天城体「辅音 + 无元音符号」=裸辅音；
    // 而天城体 'का' 的 ā 是长元音符号，对应 IAST 'kā'（非 'ka'）
    expect(iastToDevanagari('ka')).toBe('क')
    expect(devanagariToIast('क')).toBe('ka')
    expect(iastToDevanagari('kā')).toBe('का')
    expect(devanagariToIast('का')).toBe('kā')
  })

  it('长元音/长 ī：ā/ī 等元音符号映射', () => {
    expect(iastToDevanagari('ā')).toBe('आ')
    expect(iastToDevanagari('bhavāmi')).toBe('भवामि')
    expect(devanagariToIast('भवामि')).toBe('bhavāmi')
    // ṛ 独立元音
    expect(iastToDevanagari('ṛ')).toBe('ऋ')
    expect(devanagariToIast('ऋ')).toBe('ṛ')
  })

  it('往返一致性：IAST → 天城体 → IAST 恒等（真实词库代表形全绿）', () => {
    const words = ['asti', 'asmi', 'vedmi', 'vetti', 'bhavati', 'karoti', 'karomi', 'bhavāmi', 'krameta']
    for (const w of words) {
      const dev = iastToDevanagari(w)
      expect(dev).not.toBeNull()
      expect(devanagariToIast(dev!)).toBe(w)
    }
  })

  it('词尾连写边界：裸辅音结尾须带 virama（否则回读多出 inherent a）', () => {
    // vidus 若输出 विदुस（无 virama）回读即成 vidusa——连写边界丢失
    expect(iastToDevanagari('vidus')).toBe('विदुस्')
    expect(devanagariToIast('विदुस्')).toBe('vidus')
    expect(iastToDevanagari('bhavan')).toBe('भवन्')
    expect(devanagariToIast('भवन्')).toBe('bhavan')
    expect(iastToDevanagari('āsīt')).toBe('आसीत्')
    expect(devanagariToIast('आसीत्')).toBe('āsīt')
    // 元音结尾的词不受影响（不加 virama）
    expect(iastToDevanagari('asti')).toBe('अस्ति')
  })

  it('全 SEED 往返恒等（iast→天城体→iast，覆盖词尾连写边界）', () => {
    const forms = SANSKRIT_VERB_SEED.flatMap((p) => generateSanskritVerb(p))
    // ⚠️ 不写死形态数（此前硬编码 58，SEED 后续连续扩充到 142 后必然假红）。
    // 改为「派生自真源 + 下限护栏」：既跟随 SEED 增长，又保证词库非空、断言有实质咬合力。
    expect(forms.length).toBeGreaterThanOrEqual(100)
    const broken: string[] = []
    for (const f of forms) {
      const dv = iastToDevanagari(f.form)
      if (!dv || devanagariToIast(dv) !== f.form) broken.push(`${f.form}->${dv}`)
    }
    // 修复前 23 形不恒等（全部以辅音结尾：smas/āsīt/bhavan/asitum…）
    expect(broken).toEqual([])
  })

  it('多词 / 复合词：空格透传，整串双向转换', () => {
    expect(iastToDevanagari('asti bhavati')).toBe('अस्ति भवति')
    expect(devanagariToIast('अस्ति भवति')).toBe('asti bhavati')
    expect(iastToDevanagari('vidus āsus')).toBe('विदुस् आसुस्')
    expect(devanagariToIast('विदुस् आसुस्')).toBe('vidus āsus')
    // 首尾多余空格归一化，不参与转写
    expect(iastToDevanagari('  asti  ')).toBe('अस्ति')
    expect(devanagariToIast(' अस्ति ')).toBe('asti')
  })

  it('合体字（virama 连写簇）：क्ष / ज्ञ / कृष्ण 往返恒等', () => {
    for (const w of ['kṛṣṇa', 'jñāna', 'saṃskṛta', 'vidyā']) {
      const dv = iastToDevanagari(w)
      expect(dv).not.toBeNull()
      expect(devanagariToIast(dv!)).toBe(w)
    }
    expect(iastToDevanagari('kṛṣṇa')).toBe('कृष्ण')
    expect(iastToDevanagari('saṃskṛta')).toBe('संस्कृत')
  })

  it('边界：空串/非目标文字/未收录字符返回 null（不臆造）', () => {
    expect(iastToDevanagari('')).toBeNull()
    expect(devanagariToIast('')).toBeNull()
    // 未收录的 IAST 字符（如 x/y 外的符号 $）
    expect(iastToDevanagari('xyz$')).toBeNull()
    // 非天城体输入（纯拉丁）→ 无法转换
    expect(devanagariToIast('abc')).toBeNull()
  })

  it('罕见辅音变体：nukta 借音 क़/ख़/ग़/ज़/ड़/ढ़ 双向恒等', () => {
    const pairs: [string, string][] = [
      ['क़', 'qa'],
      ['ख़', 'ḵa'],
      ['ग़', 'ġa'],
      ['ज़', 'ża'],
      ['ड़', 'ṛ̂a'],
      ['ढ़', 'ṛ̂ha'],
    ]
    for (const [dev, iast] of pairs) {
      expect(devanagariToIast(dev)).toBe(iast)
      expect(iastToDevanagari(devanagariToIast(dev)!)).toBe(dev)
      expect(iastToDevanagari(iast)).toBe(dev)
    }
  })

  it('罕见辅音变体：南印度语支独立辅音 ऩ/ऱ/ऴ 双向恒等（此前 ऴ 误取 ḷha 叠出双 a）', () => {
    expect(devanagariToIast('ऩ')).toBe('ṉa')
    expect(devanagariToIast('ऱ')).toBe('ṟa')
    expect(devanagariToIast('ऴ')).toBe('ḷha')
    for (const dev of ['ऩ', 'ऱ', 'ऴ']) {
      const iast = devanagariToIast(dev)!
      expect(iastToDevanagari(iast)).toBe(dev)
      expect(devanagariToIast(iastToDevanagari(iast)!)).toBe(iast)
    }
  })

  it('长元音化 ḹ 不再被辅音表抢占：ḹ ⇄ ॡ（此前 iastToDevanagari("ḹ") 误得 ऴ）', () => {
    expect(devanagariToIast('ॡ')).toBe('ḹ')
    expect(iastToDevanagari('ḹ')).toBe('ॡ')
    // 依附辅音的长元音符号同样双向恒等
    expect(devanagariToIast('कॣ')).toBe('kḹ')
    expect(iastToDevanagari('kḹ')).toBe('कॣ')
    expect(devanagariToIast('कॄ')).toBe('kṝ')
    expect(iastToDevanagari('kṝ')).toBe('कॄ')
  })

  it('candrabindu ँ ⇄ m̐ 双向恒等（此前反向缺映射，m̐ 会被拆成未收录组合符）', () => {
    expect(devanagariToIast('ँ')).toBe('m̐')
    expect(iastToDevanagari('m̐')).toBe('ँ')
    expect(devanagariToIast(iastToDevanagari('m̐')!)).toBe('m̐')
  })

  it('吠陀/重音标记：按「不臆造」剥离而非整词返 null（策略而非缺陷）', () => {
    // 含重音的文本此前整词返回 null；现已能转换，重音信息按策略丢弃（不在 IAST 侧臆造记法）
    expect(devanagariToIast('क॑')).toBe('ka')
    expect(devanagariToIast('क᳐')).toBe('ka')
    expect(devanagariToIast('क᳒')).toBe('ka')
    // 反向不还原重音
    expect(iastToDevanagari(devanagariToIast('क॑')!)).toBe('क')
    // 重音单独成输入（无其它内容）→ 转换结果为空 → null
    expect(devanagariToIast('॑')).toBeNull()
  })
})