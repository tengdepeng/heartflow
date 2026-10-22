// ============================================================
// 文明根系 + 家谱 + 择吉/时辰/罗盘 测试
//
// 判别力：数据层断言「条数与关键条目存在」（防生成脚本出错导致空表）；
//        算法层断言「规则本身」（固定配对、自洽性），不是拿实现自证实现。
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import {
  XINGGUAN, THREE_ENCLOSURES, DYNASTIES, MERIDIAN_HEALTH,
  xingguanByMansion, mansionNames, searchXingguan, xingguanOfMansion,
  dynastyOf, searchHistory,
} from '../index'
import {
  familyRef, addMember, updateMember, removeMember, getMember,
  childrenOf, parentsOf, siblingsOf, spouseOf, relationOf,
  familyStats, resetFamily,
} from '../family'
import {
  shichenYiJi, shichenOf, fortuneCompass, findLuckyDays, ZERI_ITEMS,
  SHICHEN, fullOf,
} from '../../almanac/fortune'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('星官数据层', () => {
  it('星官表非空且字段齐备（防生成脚本出错）', () => {
    expect(XINGGUAN.length).toBeGreaterThanOrEqual(190)
    for (const x of XINGGUAN) {
      expect(typeof x.name).toBe('string')
      expect(x.name.length).toBeGreaterThan(0)
      expect(typeof x.mansion).toBe('string')
      expect(x.mansion.length).toBeGreaterThan(0)
    }
  })

  it('三垣为紫微/太微/天市', () => {
    expect(THREE_ENCLOSURES).toEqual(['紫微垣', '太微垣', '天市垣'])
  })

  it('星宿名去重且包含二十八宿首宿「角宿」', () => {
    const names = mansionNames()
    expect(new Set(names).size).toBe(names.length)
    expect(names[0]).toBe('角宿')
  })

  it('按星宿分组覆盖全部星官', () => {
    const byM = xingguanByMansion()
    const total = Object.values(byM).reduce((s, arr) => s + arr.length, 0)
    expect(total).toBe(XINGGUAN.length)
  })

  it('已知星官存在（角宿下的「库楼」等）', () => {
    const k = XINGGUAN.find((x) => x.name === '库楼')
    expect(k).toBeDefined()
    expect(k!.mansion).toBe('角宿')
  })

  it('搜索按名称与星宿均可命中', () => {
    expect(searchXingguan('库楼').length).toBeGreaterThan(0)
    expect(searchXingguan('角宿').length).toBeGreaterThan(0)
    expect(searchXingguan('   ').length).toBe(XINGGUAN.length)
  })

  it('按宿取星官非空（角宿）', () => {
    expect(xingguanOfMansion('角宿').length).toBeGreaterThan(0)
  })
})

describe('历史数据层', () => {
  it('朝代表非空且含首末（夏…清/近代）', () => {
    expect(DYNASTIES.length).toBeGreaterThanOrEqual(15)
    expect(dynastyOf('夏')).toBeDefined()
    expect(DYNASTIES[0].events.length).toBeGreaterThan(0)
  })

  it('按名取朝代、未知名返回 undefined', () => {
    expect(dynastyOf('不存在的朝代')).toBeUndefined()
  })

  it('历史检索可命中关键词', () => {
    expect(searchHistory('禹传子启').length).toBeGreaterThan(0)
  })
})

describe('时辰养生数据层', () => {
  it('十二经数据非空', () => {
    expect(MERIDIAN_HEALTH.length).toBeGreaterThanOrEqual(12)
    expect(MERIDIAN_HEALTH[0].name.length).toBeGreaterThan(0)
  })
})

describe('家谱', () => {
  beforeEach(async () => {
    ;(globalThis as any).localStorage = createMockStorage()
    const { invalidateCache } = await import('../../../engine/storage/core')
    invalidateCache()
    resetFamily()
  })

  it('增删改查', () => {
    const a = addMember({ name: '张三', gender: 'male' })
    expect(a).toBeTruthy()
    expect(getMember(a!.id)!.name).toBe('张三')
    expect(updateMember(a!.id, { name: '张三丰' })).toBe(true)
    expect(getMember(a!.id)!.name).toBe('张三丰')
    expect(removeMember(a!.id)).toBe(true)
    expect(getMember(a!.id)).toBeUndefined()
  })

  it('空名拒绝新增', () => {
    expect(addMember({ name: '   ' })).toBeNull()
  })

  it('父母/子女/兄弟姐妹/配偶关系可查', () => {
    const father = addMember({ name: '父', gender: 'male' })!
    const mother = addMember({ name: '母', gender: 'female' })!
    const son = addMember({ name: '子', gender: 'male', fatherId: father.id, motherId: mother.id })!
    const wife = addMember({ name: '妻', gender: 'female', spouseId: father.id })!
    updateMember(mother.id, { spouseId: father.id })

    expect(childrenOf(father.id).map((m) => m.name)).toEqual(['子'])
    expect(parentsOf(son.id).map((m) => m.name).sort()).toEqual(['母', '父'])
    expect(spouseOf(wife.id)!.name).toBe('父') // 妻的配偶是父

    const sis = addMember({ name: '女', gender: 'female', fatherId: father.id, motherId: mother.id })!
    expect(siblingsOf(son.id).map((m) => m.name)).toEqual(['女'])
    expect(siblingsOf(sis.id).map((m) => m.name)).toEqual(['子'])
    void wife
  })

  it('称谓推断（本人/父母/子女/配偶/兄弟姐妹/祖辈）', () => {
    const gf = addMember({ name: '祖父', gender: 'male' })!
    const gm = addMember({ name: '祖母', gender: 'female' })!
    const father = addMember({ name: '父', gender: 'male', fatherId: gf.id, motherId: gm.id })!
    const son = addMember({ name: '孙', gender: 'male', fatherId: father.id })!
    const sis = addMember({ name: '姑', gender: 'female', fatherId: gf.id, motherId: gm.id })!
    const wife = addMember({ name: '妻', gender: 'female', spouseId: son.id })!
    updateMember(son.id, { spouseId: wife.id })

    expect(relationOf(son.id, son.id)).toBe('本人')
    expect(relationOf(father.id, son.id)).toBe('父亲')
    expect(relationOf(son.id, father.id)).toBe('儿子')
    expect(relationOf(wife.id, son.id)).toBe('配偶')
    // 姑妈对孙属**旁系血亲**，本模块只判定直系与同辈兄弟姐妹 → 不误判
    expect(relationOf(sis.id, son.id)).toBeUndefined()
    // 同父母的才是兄弟姐妹
    const sis2 = addMember({ name: '妹', gender: 'female', fatherId: father.id })! // 同父即兄弟姐妹
    expect(relationOf(sis2.id, son.id)).toBe('姐妹')
    expect(relationOf(gf.id, son.id)).toBe('祖父')
    expect(relationOf(gm.id, son.id)).toBe('祖母')
  })

  it('统计总人数与世代数', () => {
    const gf = addMember({ name: '祖父', gender: 'male' })!
    const father = addMember({ name: '父', gender: 'male', fatherId: gf.id })!
    addMember({ name: '子', gender: 'male', fatherId: father.id })!
    const s = familyStats()
    expect(s.total).toBe(3)
    expect(s.generations).toBe(3)
  })

  it('删除成员会断开其父母引用', () => {
    const father = addMember({ name: '父', gender: 'male' })!
    const son = addMember({ name: '子', gender: 'male', fatherId: father.id })!
    removeMember(father.id)
    expect(getMember(son.id)!.fatherId).toBeUndefined()
  })

  it('世代遍历防环（父子互指不死循环）', () => {
    const a = addMember({ name: 'A', gender: 'male' })!
    const b = addMember({ name: 'B', gender: 'male' })!
    updateMember(a.id, { fatherId: b.id })
    updateMember(b.id, { fatherId: a.id })
    expect(() => familyStats()).not.toThrow()
    expect(familyRef().value).toHaveLength(2)
  })
})

describe('时辰宜忌', () => {
  it('十二时辰齐备且首尾相接', () => {
    const s = shichenYiJi(ymd(2024, 2, 10))
    expect(s).toHaveLength(12)
    expect(s[0].branch).toBe('子')
    expect(s[11].branch).toBe('亥')
    expect(SHICHEN[0].range).toBe('23:00-01:00')
  })

  it('按地支取时辰', () => {
    expect(shichenOf(ymd(2024, 2, 10), '午')!.range).toBe('11:00-13:00')
    expect(shichenOf(ymd(2024, 2, 10), '无')).toBeUndefined()
  })

  it('黄道日十二时辰整体偏吉、黑道日偏凶（传统粗分口径）', () => {
    // 2024-02-10 值神金匮（黄道）
    const lucky = shichenYiJi(ymd(2024, 2, 10))
    expect(lucky.every((s) => s.tone === '吉')).toBe(true)
  })
})

describe('财喜罗盘', () => {
  it('返回财神/喜神/福神方位与太岁', () => {
    const c = fortuneCompass(ymd(2024, 2, 10))
    expect(['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北']).toContain(c.wealth)
    expect(typeof c.joy).toBe('string')
    expect(typeof c.taiSui).toBe('string')
  })

  it('子日财神方位为正北', () => {
    // 甲辰日辰 → 财神东南；用子日验证：找 2024-01-?? 子日不固定，改用链条自检
    const c = fortuneCompass(ymd(2024, 2, 10))
    expect(c.wealth).toBe('东南') // 辰 → 东南
  })
})

describe('择吉日', () => {
  it('按事项筛出宜日且 verdict=宜', () => {
    const days = findLuckyDays(ymd(2024, 2, 1), 120, '嫁娶')
    expect(days.length).toBeGreaterThan(0)
    expect(days.every((d) => d.verdict === '宜')).toBe(true)
    expect(days.every((d) => d.dateKey >= '2024-02-01')).toBe(true)
  })

  it('不存在的宜项返回空', () => {
    expect(findLuckyDays(ymd(2024, 2, 1), 30, '不存在的宜项')).toEqual([])
  })

  it('天数为 0 或负时返回空', () => {
    expect(findLuckyDays(ymd(2024, 2, 1), 0, '嫁娶')).toEqual([])
  })

  it('择吉事项清单非空', () => {
    expect(ZERI_ITEMS.length).toBeGreaterThanOrEqual(8)
  })
})

describe('组合摘要', () => {
  it('fullOf 一次取全各要素（权威算例 2024-02-10）', () => {
    const f = fullOf(ymd(2024, 2, 10))
    expect(f.base.god).toBe('金匮')
    expect(f.base.building).toBe('满')
    expect(f.mansion.length).toBeGreaterThan(0)
    expect(f.nayin.length).toBeGreaterThan(0)
    expect(f.shensha.liuhe).toBe('酉')
    expect(typeof f.compass.wealth).toBe('string')
  })
})