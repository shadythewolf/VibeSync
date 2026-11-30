import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK } from '../../src/shared/look'
import { OVERLAY_FONTS, overlayCssVars, upNextSide } from '../../src/renderer/src/modes/visualizer/overlayStyle'

describe('overlay style', () => {
  it('maps font and scale to CSS variables', () => {
    expect(overlayCssVars({ ...DEFAULT_LOOK.overlay, font: 'serif', uiScale: 1.25 })).toEqual({
      '--overlay-font': OVERLAY_FONTS.serif,
      '--overlay-scale': '1.25'
    })
  })

  it('moves Up next to the left only when track info is on the right', () => {
    expect(upNextSide('right')).toBe('left')
    expect(upNextSide('center')).toBe('right')
    expect(upNextSide('left')).toBe('right')
  })
})
