// ============================================================
// 联系人档案引擎测试（relation-profile, INCR-544）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  PROFILE_FIELDS,
  normalizeProfile,
  profileCompleteness,
  profileLines,
  profileSummary,
} from '../relation-profile'

describe('PROFILE_FIELDS', () => {
  it('覆盖 7 个结构化字段且有序', () => {
    expect(PROFILE_FIELDS.map((f) => f.key)).toEqual([
      'title',
      'company',
      'location',
      'birthday',
      'metVia',
      'contact',
      'social',
    ])
  })

  it('每个字段都带 label 与 placeholder', () => {
    for (const f of PROFILE_FIELDS) {
      expect(f.label).toBeTruthy()
      expect(f.placeholder).toBeTruthy()
    }
  })
})

describe('normalizeProfile', () => {
  it('去除首尾空白并保留非空字段', () => {
    const out = normalizeProfile({ title: '  产品经理 ', company: ' 某某科技', location: '' })
    expect(out).toEqual({ title: '产品经理', company: '某某科技' })
  })

  it('全空返回 undefined', () => {
    expect(normalizeProfile({ title: '  ', company: '', location: '   ' })).toBeUndefined()
  })

  it('null / undefined 返回 undefined', () => {
    expect(normalizeProfile(null)).toBeUndefined()
    expect(normalizeProfile(undefined)).toBeUndefined()
  })

  it('忽略非字符串值', () => {
    const out = normalizeProfile({ title: '设计师', company: 123 as unknown as string })
    expect(out).toEqual({ title: '设计师' })
  })
})

describe('profileCompleteness', () => {
  it('未填返回 0', () => {
    expect(profileCompleteness(undefined)).toBe(0)
    expect(profileCompleteness(null)).toBe(0)
    expect(profileCompleteness({})).toBe(0)
  })

  it('部分填写按比例返回', () => {
    expect(profileCompleteness({ title: 'PM', company: 'X' })).toBeCloseTo(2 / 7)
  })

  it('全填返回 1', () => {
    const full = Object.fromEntries(PROFILE_FIELDS.map((f) => [f.key, 'v'])) as Record<string, string>
    expect(profileCompleteness(full)).toBe(1)
  })

  it('空白串不计入', () => {
    expect(profileCompleteness({ title: 'PM', company: '  ' })).toBeCloseTo(1 / 7)
  })
})

describe('profileLines', () => {
  it('只输出非空字段且保持字段顺序', () => {
    const lines = profileLines({ location: '上海', title: '产品经理', social: '微信 abc' })
    expect(lines.map((l) => l.key)).toEqual(['title', 'location', 'social'])
    expect(lines[0]).toMatchObject({ label: '职位', value: '产品经理' })
  })

  it('未填返回空数组', () => {
    expect(profileLines(undefined)).toEqual([])
    expect(profileLines({})).toEqual([])
  })

  it('值被去除首尾空白', () => {
    expect(profileLines({ company: '  某某科技 ' })[0].value).toBe('某某科技')
  })
})

describe('profileSummary', () => {
  it('职位 @ 公司 · 所在地', () => {
    expect(profileSummary({ title: '产品经理', company: '某某科技', location: '上海' })).toBe(
      '产品经理 @ 某某科技 · 上海',
    )
  })

  it('缺公司时仅显示职位', () => {
    expect(profileSummary({ title: '自由职业', location: '杭州' })).toBe('自由职业 · 杭州')
  })

  it('缺职位时仅显示公司', () => {
    expect(profileSummary({ company: '某某科技' })).toBe('某某科技')
  })

  it('全空返回空串', () => {
    expect(profileSummary(undefined)).toBe('')
    expect(profileSummary({ title: '  ' })).toBe('')
  })
})
