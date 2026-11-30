import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, type LookBars } from '../../src/shared/look'
import { computeBarLayout } from '../../src/renderer/src/modes/visualizer/layout'

const bars = (o: Partial<LookBars> = {}): LookBars => ({ ...DEFAULT_LOOK.bars, ...o })

describe('computeBarLayout', () => {
  it('matches the original bar layout', () => {
    // Original rule: baseline 74% (90% without reflection), tallest bar min(70% of h, baseline - 5% of h).
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 480]]) {
      for (const reflection of [true, false]) {
        const l = computeBarLayout(w, h, bars({ reflection, position: reflection ? 0.74 : 0.9 }), 0.06)
        const baseY = Math.round(h * (reflection ? 0.74 : 0.9))
        expect(l.baseY).toBe(baseY)
        expect(l.maxBarH).toBe(Math.max(1, Math.min(Math.round(h * 0.7), baseY - Math.round(h * 0.05))))
      }
    }
  })

  it('height changes the bar height', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080]]) {
      expect(computeBarLayout(w, h, bars({ height: 0.6 }), 0.06).maxBarH).toBeGreaterThan(
        computeBarLayout(w, h, bars({ height: 0.4 }), 0.06).maxBarH
      )
    }
  })

  it('Classic uses the original position (baseline 74% with reflection)', () => {
    const l = computeBarLayout(1920, 1080, DEFAULT_LOOK.bars, 0.06)
    expect(l.baseY).toBe(799)
    expect(l.maxBarH).toBe(745)
  })

  it('position moves the baseline', () => {
    expect(computeBarLayout(1920, 1080, bars({ position: 0.8 }), 0.06).baseY).toBe(864)
    expect(computeBarLayout(1920, 1080, bars({ position: 0.9, reflection: false }), 0.06).baseY).toBe(972)
  })
})
