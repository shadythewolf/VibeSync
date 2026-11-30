import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOOK,
  LOOK_FILE_MAX_BYTES,
  cloneLook,
  looksEqual,
  parseLookFile,
  serializeLookFile,
  validateLook
} from '../../src/shared/look'

describe('validateLook', () => {
  it('returns DEFAULT_LOOK for garbage', () => {
    for (const junk of [null, 42, 'x', []]) {
      const l = validateLook(junk)
      expect(l).toEqual(DEFAULT_LOOK)
      expect(l).not.toBe(DEFAULT_LOOK)
      expect(l.colors.customStops).not.toBe(DEFAULT_LOOK.colors.customStops)
    }
  })

  it('clamps new fields', () => {
    const l = validateLook({
      bars: { height: 2 },
      effects: { beatZoom: -1 },
      overlay: { uiScale: 9 },
      motion: { peakFallSpeed: 0 }
    })
    expect(l.bars.height).toBe(0.85)
    expect(l.effects.beatZoom).toBe(0)
    expect(l.overlay.uiScale).toBe(1.4)
    expect(l.motion.peakFallSpeed).toBe(0.2)
  })

  it('customStops keeps 2-5 valid colours', () => {
    expect(validateLook({ colors: { customStops: ['#fff', 'nope', '#000000'] } }).colors.customStops).toEqual(['#FFFFFF', '#000000'])
    expect(validateLook({ colors: { customStops: ['#123456'] } }).colors.customStops).toEqual([
      '#123456',
      DEFAULT_LOOK.colors.customStops[1]
    ])
    const seven = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777']
    expect(validateLook({ colors: { customStops: seven } }).colors.customStops).toEqual(seven.slice(0, 5))
  })

  it('unknown enum values fall back', () => {
    const l = validateLook({ overlay: { trackInfoPosition: 'top', font: 'comic' } })
    expect(l.overlay.trackInfoPosition).toBe('left')
    expect(l.overlay.font).toBe('default')
  })

  it('looksEqual compares deeply', () => {
    const a = cloneLook(DEFAULT_LOOK)
    expect(looksEqual(a, DEFAULT_LOOK)).toBe(true)
    a.colors.customStops[1] = '#000000'
    expect(looksEqual(a, DEFAULT_LOOK)).toBe(false)
  })
})

describe('look files', () => {
  it('round-trips', () => {
    const look = validateLook({ bars: { barCount: 99 } })
    expect(parseLookFile(serializeLookFile('Night', look))).toEqual({ name: 'Night', look })
  })

  it('rejects files that are not looks', () => {
    expect(parseLookFile('not json')).toBeNull()
    expect(parseLookFile(JSON.stringify({ type: 'other', version: 1, name: 'x', look: {} }))).toBeNull()
    expect(parseLookFile(JSON.stringify({ type: 'vibesync-look', version: 2, name: 'x', look: {} }))).toBeNull()
    expect(parseLookFile(JSON.stringify({ type: 'vibesync-look', version: 1, name: 'x' }))).toBeNull()
    expect(parseLookFile('[]')).toBeNull()
    const huge = serializeLookFile('x', DEFAULT_LOOK) + ' '.repeat(LOOK_FILE_MAX_BYTES)
    expect(parseLookFile(huge)).toBeNull()
  })

  it('clamps values and fixes names', () => {
    const parsed = parseLookFile(JSON.stringify({ type: 'vibesync-look', version: 1, name: '  ', look: { bars: { barCount: 9999 } } }))
    expect(parsed?.name).toBe('Imported look')
    expect(parsed?.look.bars.barCount).toBe(160)
    const long = parseLookFile(JSON.stringify({ type: 'vibesync-look', version: 1, name: 'a'.repeat(60), look: {} }))
    expect(long?.name).toHaveLength(40)
  })
})
