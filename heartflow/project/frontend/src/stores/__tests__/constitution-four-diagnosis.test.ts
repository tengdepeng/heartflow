// ============================================================
// 宪法第58条「四诊辨证提示」注册 + 老用户默认条款补齐迁移
// P0 阻塞点：既有用户宪法缺该 id 时 toggleRule 找不到 → 开关永远打不开。
// ============================================================

import { describe, expect, it, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { storage } from '../../engine/storage'
import { clearAll } from '../../engine/storage/core'
import { getActiveEffects } from '../../engine/constitution-effects'
import { DEFAULT_ELASTIC_RULES, useConstitutionStore } from '../constitution'
import type { Constitution } from '../../types'

const OLD_CONSTITUTION: Constitution = {
  version: '1.0.0',
  name: '心流宪法',
  preamble: '',
  immutableRules: [],
  mutableRules: [
    {
      id: 'elastic-flow-first',
      title: '心流第一',
      description: '旧宪法',
      type: 'value',
      enabled: true,
      order: 0,
      isDefault: true,
      articleNumber: 3,
    },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function seedStored(mutableRules: Constitution['mutableRules']): void {
  storage.setConstitution({ ...OLD_CONSTITUTION, mutableRules: mutableRules.map(r => ({ ...r })) })
}

describe('宪法第58条注册', () => {
  it('默认条款存在且默认关闭，articleNumber=58', () => {
    const rule = DEFAULT_ELASTIC_RULES.find(r => r.id === 'elastic-four-diagnosis-hint')
    expect(rule).toBeDefined()
    expect(rule!.enabled).toBe(false)
    expect(rule!.isDefault).toBe(true)
    expect(rule!.articleNumber).toBe(58)
  })

  it('默认关闭 ⇒ 不进入默认活跃效果集合（未初始化时 isTargetActive 亦为假）', () => {
    const targets = getActiveEffects(DEFAULT_ELASTIC_RULES).map(e => e.target)
    expect(targets).not.toContain('tcm:four-diagnosis-hint')
  })
})

describe('loadConstitution 默认条款补齐迁移', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    clearAll()
  })

  it('老宪法缺失新默认条款时补齐，且不覆盖用户已有条款', () => {
    seedStored([
      ...OLD_CONSTITUTION.mutableRules,
      {
        id: 'elastic-four-diagnosis-hint',
        title: '我的自定义标题',
        description: '用户改过的规则',
        type: 'value',
        enabled: true,
        order: 99,
        isDefault: true,
        articleNumber: 58,
      },
    ])

    const store = useConstitutionStore()
    const rule = store.mutableRules.find(r => r.id === 'elastic-four-diagnosis-hint')
    expect(rule).toBeDefined()
    expect(rule!.title).toBe('我的自定义标题')
    expect(rule!.enabled).toBe(true)
    // 其他缺失的默认条款（第56/57条）以默认态补齐
    expect(store.mutableRules.find(r => r.id === 'elastic-solar-time')?.enabled).toBe(false)
  })

  it('补齐的默认态规则可被 toggleRule 开启并持久化', () => {
    seedStored(OLD_CONSTITUTION.mutableRules)

    const store = useConstitutionStore()
    const rule = store.mutableRules.find(r => r.id === 'elastic-four-diagnosis-hint')
    expect(rule).toBeDefined()
    expect(rule!.enabled).toBe(false)

    store.toggleRule('elastic-four-diagnosis-hint')
    expect(store.mutableRules.find(r => r.id === 'elastic-four-diagnosis-hint')?.enabled).toBe(true)
    expect(storage.getConstitution()?.mutableRules.find(r => r.id === 'elastic-four-diagnosis-hint')?.enabled).toBe(true)
  })
})
