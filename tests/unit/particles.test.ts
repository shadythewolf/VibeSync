import { describe, expect, it } from 'vitest'
import { particleBudget, particleLiveCap } from '../../src/renderer/src/modes/visualizer/particles'

describe('particleLiveCap', () => {
  it('keeps the original 240 particle cap up to the default amount', () => {
    expect(particleLiveCap(0.5)).toBe(240)
    expect(particleLiveCap(1)).toBe(240)
    expect(particleLiveCap(2)).toBe(480)
  })
})

describe('particleBudget', () => {
  const simulate = (amount: number): number => {
    let acc = 0
    let total = 0
    for (let f = 0; f < 600; f++) {
      const burst = f % 30 === 0 ? 16 : 0
      const r = particleBudget(acc, burst, 11, 1 / 60, amount)
      acc = r.acc
      total += r.count
    }
    return total
  }

  it('at 1x spawns exactly what the original code did', () => {
    // 20 bursts of 16 plus a trickle of 11/s for 10 s.
    expect(simulate(1)).toBe(20 * 16 + 110)
  })

  it('scales smoothly with the amount instead of in steps', () => {
    const full = simulate(1)
    expect(simulate(0.5)).toBeGreaterThan(full * 0.45)
    expect(simulate(0.5)).toBeLessThan(full * 0.55)
    expect(simulate(0.75)).toBeGreaterThan(simulate(0.5))
    expect(simulate(0.25)).toBeGreaterThan(0)
    expect(simulate(0)).toBe(0)
  })
})
