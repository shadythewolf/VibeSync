import { describe, expect, it } from 'vitest'
import { particleLiveCap } from '../../src/renderer/src/modes/visualizer/particles'

describe('particleLiveCap', () => {
  it('keeps the original 240 particle cap up to the default amount', () => {
    expect(particleLiveCap(0.5)).toBe(240)
    expect(particleLiveCap(1)).toBe(240)
    expect(particleLiveCap(2)).toBe(480)
  })
})
