import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  ADVISOR_MOVES,
  MOVE_PART_ORDER,
  movesForActivity,
  moveToCssVars,
} from '../figure-moves'
import type { ActivityType } from '../types'

const ACTIVITIES: ActivityType[] = [
  'reading', 'writing', 'meditating', 'cooking', 'gardening',
  'crafting', 'resting', 'wandering', 'observing', 'dreaming',
]

const vuePath = path.resolve(process.cwd(), 'src/components/advisor/AdvisorFigure.vue')
const vueSource = fs.readFileSync(vuePath, 'utf8')

describe('advisor figure moves library', () => {
  it('provides 100+ unique moves across all 10 activities (12 each)', () => {
    expect(ADVISOR_MOVES.length).toBeGreaterThanOrEqual(100)
    const ids = new Set(ADVISOR_MOVES.map((m) => m.id))
    expect(ids.size).toBe(ADVISOR_MOVES.length)
    for (const activity of ACTIVITIES) {
      const list = movesForActivity(activity)
      expect(list.length).toBe(12)
      expect(list.every((m) => m.activity === activity)).toBe(true)
      expect(new Set(list.map((m) => m.name)).size).toBe(12)
    }
  })

  it('every referenced joint animation exists as a global keyframe and CSS variable mapping', () => {
    const animations = new Set<string>()
    for (const move of ADVISOR_MOVES) {
      for (const [part, spec] of Object.entries(move.parts)) {
        expect(MOVE_PART_ORDER).toContain(part)
        expect(spec).toBeTruthy()
        expect(spec!.dur).toBeGreaterThan(0)
        animations.add(spec!.anim)
      }
    }
    expect(animations.size).toBeGreaterThan(50)
    for (const anim of animations) {
      expect(vueSource.includes(`@keyframes ${anim} {`), `missing @keyframes ${anim}`).toBe(true)
    }
    for (const part of MOVE_PART_ORDER) {
      expect(vueSource.includes(`--mv-${part}`), `missing --mv-${part} mapping`).toBe(true)
    }
    for (const extra of [
      'adp-move-shift',
      'adp-react-wave', 'adp-react-hop', 'adp-react-spin', 'adp-react-bow',
      'adp-react-nod', 'adp-react-cheer', 'adp-react-shy', 'adp-react-point',
    ]) {
      expect(vueSource.includes(`@keyframes ${extra} {`), `missing @keyframes ${extra}`).toBe(true)
    }
  })

  it('compiles independent durations and negative delays per joint', () => {
    const move = movesForActivity('wandering')[0]
    const vars = moveToCssVars(move, 7, 0.3)
    expect(vars['--mv-body']).toBe('adp-body-wander')
    expect(vars['--mv-body-d']).toBe('1.05s')
    expect(Number.parseFloat(vars['--mv-body-dl'])).toBeLessThan(0)
    expect(vars['--mv-armL']).toBeTruthy()
    expect(vars['--mv-legL']).toBeTruthy()
  })
})