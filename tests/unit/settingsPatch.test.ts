import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, validateLook } from '../../src/shared/look'
import { mergePatch } from '../../src/renderer/src/store/settingsStore'

describe('mergePatch', () => {
  it('merges nested look sections', () => {
    expect(mergePatch({ look: { bars: { barCount: 10 } } }, { look: { bars: { mirror: true } } })).toEqual({
      look: { bars: { barCount: 10, mirror: true } }
    })
  })

  it('replaces arrays instead of merging them', () => {
    const merged = mergePatch(
      { look: { colors: { customStops: ['#111111', '#222222', '#333333'] } } },
      { look: { colors: { customStops: ['#444444', '#555555'] } } }
    )
    expect(merged.look?.colors?.customStops).toEqual(['#444444', '#555555'])
  })

  it('lets null replace a value', () => {
    expect(mergePatch({ presets: { activeId: 'a' } }, { presets: { activeId: null } }).presets?.activeId).toBeNull()
  })

  it('a full look from a preset select overrides an older in-flight slider edit', () => {
    const full = validateLook({ ...DEFAULT_LOOK, bars: { ...DEFAULT_LOOK.bars, barCount: 99 } })
    expect(mergePatch({ look: { bars: { barCount: 10 } } }, { look: full }).look?.bars?.barCount).toBe(99)
  })

  it('does not mutate its inputs', () => {
    const a = { look: { bars: { barCount: 10 } } }
    mergePatch(a, { look: { bars: { mirror: true } } })
    expect(a).toEqual({ look: { bars: { barCount: 10 } } })
  })
})
