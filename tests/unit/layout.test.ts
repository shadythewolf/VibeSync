import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, type LookBars } from '../../src/shared/look'
import { TOP_CLEARANCE, computeBarLayout } from '../../src/renderer/src/modes/visualizer/layout'

const bars = (o: Partial<LookBars> = {}): LookBars => ({ ...DEFAULT_LOOK.bars, ...o })

describe('computeBarLayout', () => {
  it('keeps the zoomed tallest bar below the title bar', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 480]]) {
      for (const reflection of [true, false]) {
        for (const height of [0.3, 0.85]) for (const position of [0.6, 0.92]) {
          for (const beatZoom of [0, 0.15]) {
            const l = computeBarLayout(w, h, bars({ reflection, height, position }), beatZoom)
            const clearance = Math.max(TOP_CLEARANCE, Math.round(h * 0.08))
            expect(l.baseY - (l.maxBarH + l.capH) * (1 + beatZoom)).toBeGreaterThanOrEqual(clearance)
          }
        }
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

  it('Classic sits at the original position (baseline 74% with reflection)', () => {
    const l = computeBarLayout(1920, 1080, DEFAULT_LOOK.bars, 0.06)
    expect(l.baseY).toBe(799)
    expect(l.maxBarH).toBe(666)
  })

  it('position moves the baseline', () => {
    expect(computeBarLayout(1920, 1080, bars({ position: 0.8 }), 0.06).baseY).toBe(864)
    expect(computeBarLayout(1920, 1080, bars({ position: 0.9, reflection: false }), 0.06).baseY).toBe(972)
  })
})
