import { describe, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ASTEROID_POC, asteroidRaDec } from '../src/modules/civilization/asteroid-data'

describe('DEBUG asteroid RA/Dec snapshot', () => {
  it('writes current RA/Dec for the 4 PoC asteroids', () => {
    const now = Date.now() / 86400000 + 2440587.5
    const lines = ['CURRENT_JD=' + now.toFixed(3)]
    for (const o of ASTEROID_POC) {
      const { raHours, decDeg } = asteroidRaDec(o)
      lines.push(`id=${o.id} ${o.en} RA=${raHours.toFixed(3)}h Dec=${decDeg.toFixed(3)}deg`)
    }
    const out = resolve('.apk-probe/_dbg_snapshot.txt')
    writeFileSync(out, lines.join('\n') + '\n')
    // also try absolute fallback
    writeFileSync('E:/Heartflow/heartflow/project/frontend/.apk-probe/_dbg_snapshot.txt', lines.join('\n') + '\n')
  })
})
