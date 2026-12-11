import { describe, expect, it } from 'vitest'
import {
  FORM_SKELETON, GARDEN_PALETTE_IDS, GARDEN_PALETTES, PLANT_VARIETIES, PLANT_VARIETY_IDS,
  geometryOf, inkOpacityOf, normalizePalette, normalizeVariety, petalCountOf, skeletonCountOf, stageOf,
} from '../garden-plants'

describe('garden-plants 资产层', () => {
  it('12 品种全部定义且 path 非空', () => {
    expect(PLANT_VARIETY_IDS).toHaveLength(12)
    for (const id of PLANT_VARIETY_IDS) {
      expect(PLANT_VARIETIES[id].petalPath.length).toBeGreaterThan(10)
      expect(PLANT_VARIETIES[id].label).toBeTruthy()
    }
  })

  it('四包画风 + 跟随主题，色值不与品种耦合', () => {
    expect(GARDEN_PALETTE_IDS).toEqual(['theme', 'vermilion', 'jade', 'gold', 'moon'])
    expect(GARDEN_PALETTES.theme.color).toBe('var(--accent)')
    expect(GARDEN_PALETTES.vermilion.color).toBe('#c5402e')
    expect(GARDEN_PALETTES.jade.color).toBe('#6e9c8e')
    expect(GARDEN_PALETTES.gold.color).toBe('#b07a3c')
    expect(GARDEN_PALETTES.moon.color).toBe('#5c84a0')
    // 叶墨色独立通道：每包都有，且比花色深（避免水墨叶发黄）
    for (const p of GARDEN_PALETTE_IDS) {
      expect(GARDEN_PALETTES[p].leafColor).toBeTruthy()
    }
    expect(GARDEN_PALETTES.gold.leafColor).toBe('#3d4a3c')
  })

  it('五档映射：原图 60/40/75 反推验证', () => {
    expect(stageOf(0)).toBe('sprout')
    expect(stageOf(24)).toBe('sprout')
    expect(stageOf(25)).toBe('bud')
    expect(stageOf(40)).toBe('bud')
    expect(stageOf(50)).toBe('half')
    expect(stageOf(60)).toBe('half')
    expect(stageOf(75)).toBe('bloom')
    expect(stageOf(99)).toBe('bloom')
    expect(stageOf(100)).toBe('seed')
    expect(stageOf(NaN)).toBe('sprout')
  })

  it('盛放花瓣数 = 品种基准，芽档至少 1 瓣不空指针', () => {
    for (const id of PLANT_VARIETY_IDS) {
      expect(petalCountOf(id, 'bloom')).toBe(PLANT_VARIETIES[id].petals)
      expect(petalCountOf(id, 'sprout')).toBeGreaterThanOrEqual(1)
    }
  })

  it('结籽档花心放大、花瓣退回', () => {
    expect(geometryOf('seed').core).toBeGreaterThan(geometryOf('bloom').core)
    expect(geometryOf('seed').petals).toBeLessThan(geometryOf('bloom').petals)
  })

  it('墨色浓淡钳制在 [0.35, 1]，脏值 fail-soft', () => {
    expect(inkOpacityOf(0)).toBe(0.35)
    expect(inkOpacityOf(0.6)).toBe(0.6)
    expect(inkOpacityOf(2)).toBe(1)
    expect(inkOpacityOf(NaN)).toBe(1)
  })

  it('脏 KV 归一化：非法品种返回 null、非法画风回落 theme', () => {
    expect(normalizeVariety('lotus')).toBe('lotus')
    expect(normalizeVariety('nope')).toBeNull()
    expect(normalizeVariety(42)).toBeNull()
    expect(normalizePalette('jade')).toBe('jade')
    expect(normalizePalette('nope')).toBe('theme')
    expect(normalizePalette(undefined)).toBe('theme')
  })

  it('form 辨识骨架：五种形态都有 path，兰/竹/木/藤多于花类', () => {
    expect(Object.keys(FORM_SKELETON).sort()).toEqual(['bamboo', 'flower', 'grass', 'tree', 'vine'])
    for (const paths of Object.values(FORM_SKELETON)) {
      expect(paths.length).toBeGreaterThan(0)
      for (const d of paths) expect(d).toMatch(/^M[0-9]/)
    }
    expect(FORM_SKELETON.grass.length).toBeGreaterThan(FORM_SKELETON.flower.length)
    expect(FORM_SKELETON.bamboo.length).toBeGreaterThan(FORM_SKELETON.flower.length)
    expect(FORM_SKELETON.tree.length).toBeGreaterThan(FORM_SKELETON.flower.length)
    expect(FORM_SKELETON.vine.length).toBeGreaterThan(FORM_SKELETON.flower.length)
  })

  it('骨架条数随档位递进，芽 1 条 → 盛放 4 条', () => {
    expect(skeletonCountOf('sprout')).toBeLessThan(skeletonCountOf('bloom'))
    expect(skeletonCountOf('bloom')).toBe(4)
    expect(skeletonCountOf('seed')).toBeLessThan(skeletonCountOf('bloom'))
  })

  it('12 品种 form 均在骨架表中有定义', () => {
    for (const id of PLANT_VARIETY_IDS) {
      expect(FORM_SKELETON[PLANT_VARIETIES[id].form]).toBeDefined()
    }
  })

})
