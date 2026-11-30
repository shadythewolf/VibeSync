import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, cloneLook, validateLook } from '../../src/shared/look'
import {
  BUILTIN_PRESETS,
  CLASSIC_PRESET_ID,
  MAX_USER_PRESETS,
  allPresets,
  deletePreset,
  duplicatePreset,
  isLookModified,
  nextPresetId,
  renamePreset,
  revertLook,
  saveActivePreset,
  saveAsPreset,
  selectPreset,
  uniquePresetName,
  validatePresetState,
  importPreset,
  type PresetState,
  type UserPreset
} from '../../src/shared/presets'

const user = (id: string, name: string, barCount = 64): UserPreset => ({
  id,
  name,
  look: validateLook({ bars: { barCount } })
})
const state = (activeId: string | null, users: UserPreset[] = []): PresetState => ({ activeId, user: users })

describe('built-in presets', () => {
  it('Classic equals DEFAULT_LOOK and every built-in is valid', () => {
    expect(BUILTIN_PRESETS[0].id).toBe(CLASSIC_PRESET_ID)
    expect(BUILTIN_PRESETS[0].look).toEqual(DEFAULT_LOOK)
    expect(BUILTIN_PRESETS.map((p) => p.id)).toEqual([
      'builtin:classic',
      'builtin:minimal',
      'builtin:ember',
      'builtin:tide',
      'builtin:cover'
    ])
    for (const p of BUILTIN_PRESETS) {
      expect(p.builtin).toBe(true)
      expect(p.look).toEqual(validateLook(p.look))
    }
  })
})

describe('preset operations', () => {
  it('selectPreset returns a clone and the new active id', () => {
    const patch = selectPreset(state(CLASSIC_PRESET_ID), 'builtin:ember')
    expect(patch?.presets.activeId).toBe('builtin:ember')
    patch!.look!.bars.barCount = 13
    expect(BUILTIN_PRESETS.find((p) => p.id === 'builtin:ember')!.look.bars.barCount).not.toBe(13)
    expect(selectPreset(state(null), 'user:none')).toBeNull()
  })

  it('isLookModified', () => {
    const s = state(CLASSIC_PRESET_ID)
    const look = selectPreset(s, CLASSIC_PRESET_ID)!.look!
    expect(isLookModified(look, s)).toBe(false)
    look.bars.barCount = 30
    expect(isLookModified(look, s)).toBe(true)
    expect(isLookModified(DEFAULT_LOOK, state(null))).toBe(true)
  })

  it('saveActivePreset only saves user presets', () => {
    expect(saveActivePreset(DEFAULT_LOOK, state(CLASSIC_PRESET_ID))).toBeNull()
    expect(saveActivePreset(DEFAULT_LOOK, state(null))).toBeNull()
    const s = state('user:b', [user('user:a', 'A'), user('user:b', 'B')])
    const look = validateLook({ bars: { barCount: 99 } })
    const patch = saveActivePreset(look, s)!
    expect(patch.presets.user.map((p) => p.id)).toEqual(['user:a', 'user:b'])
    expect(patch.presets.user[1].look.bars.barCount).toBe(99)
  })

  it('saveAsPreset de-duplicates names and respects the limit', () => {
    const s = state(CLASSIC_PRESET_ID, [user('user:a', 'Night')])
    const patch = saveAsPreset(DEFAULT_LOOK, s, '  Night  ', 'user:n')!
    expect(patch.presets.user[1]).toMatchObject({ id: 'user:n', name: 'Night 2' })
    expect(patch.presets.activeId).toBe('user:n')
    const full = state(null, Array.from({ length: MAX_USER_PRESETS }, (_, i) => user(`user:${i}`, `P${i}`)))
    expect(saveAsPreset(DEFAULT_LOOK, full, 'x', 'user:x')).toBeNull()
    expect(saveAsPreset(DEFAULT_LOOK, s, '   ', 'user:y')).toBeNull()
  })

  it('renamePreset', () => {
    const s = state(null, [user('user:a', 'A'), user('user:b', 'B')])
    expect(renamePreset(s, 'user:a', '  ')).toBeNull()
    expect(renamePreset(s, 'user:a', 'A')!.presets.user[0].name).toBe('A')
    expect(renamePreset(s, 'user:a', 'B')!.presets.user[0].name).toBe('B 2')
    expect(renamePreset(s, CLASSIC_PRESET_ID, 'X')).toBeNull()
  })

  it('duplicatePreset copies without selecting', () => {
    const s = state('user:a', [user('user:a', 'A', 40)])
    const patch = duplicatePreset(s, 'user:a', 'user:c')!
    expect(patch.presets.activeId).toBe('user:a')
    expect(patch.presets.user[1]).toMatchObject({ id: 'user:c', name: 'A copy' })
    expect(patch.presets.user[1].look.bars.barCount).toBe(40)
    expect(duplicatePreset(s, CLASSIC_PRESET_ID, 'user:d')!.presets.user[1].name).toBe('Classic copy')
  })

  it('deletePreset', () => {
    const s = state('user:a', [user('user:a', 'A')])
    const patch = deletePreset(s, 'user:a')!
    expect(patch.presets).toEqual({ activeId: null, user: [] })
    expect(patch.look).toBeUndefined()
    expect(deletePreset(s, CLASSIC_PRESET_ID)).toBeNull()
  })

  it('revertLook restores the active preset', () => {
    expect(revertLook(state('user:a', [user('user:a', 'A', 33)]))!.look!.bars.barCount).toBe(33)
    expect(revertLook(state(null))).toBeNull()
  })

  it('uniquePresetName', () => {
    const users = [user('user:a', 'Night'), user('user:b', 'Night 2')]
    expect(uniquePresetName('Night', users)).toBe('Night 3')
    expect(uniquePresetName('Night', users, 'user:a')).toBe('Night')
    expect(uniquePresetName('Classic', [])).toBe('Classic 2')
  })

  it('nextPresetId cycles built-ins then user presets', () => {
    const s = state(CLASSIC_PRESET_ID, [user('user:a', 'A')])
    const seen: string[] = []
    let cur: PresetState = s
    for (let i = 0; i < 7; i++) {
      const next = nextPresetId(cur)
      seen.push(next)
      cur = { ...cur, activeId: next }
    }
    expect(seen).toEqual([
      'builtin:minimal',
      'builtin:ember',
      'builtin:tide',
      'builtin:cover',
      'user:a',
      'builtin:classic',
      'builtin:minimal'
    ])
    expect(nextPresetId(state(null))).toBe(CLASSIC_PRESET_ID)
    expect(allPresets(s)).toHaveLength(6)
  })
})

describe('validatePresetState', () => {
  it('cleans entries, dedupes, caps and drops dangling ids', () => {
    const v = validatePresetState({
      activeId: 'builtin:ember',
      user: [
        { id: 'user:a', name: 'A', look: { bars: { barCount: 20 } } },
        { id: 'user:a', name: 'Dup', look: {} },
        { id: 5, name: 'bad' },
        { id: 'user:b' },
        'junk'
      ]
    })
    expect(v.activeId).toBe('builtin:ember')
    expect(v.user.map((p) => p.id)).toEqual(['user:a'])
    expect(v.user[0].look.bars.barCount).toBe(20)
    expect(validatePresetState({ activeId: 'user:gone', user: [] }).activeId).toBeNull()
    const many = Array.from({ length: 60 }, (_, i) => ({ id: `user:${i}`, name: `P${i}`, look: cloneLook(DEFAULT_LOOK) }))
    expect(validatePresetState({ activeId: null, user: many }).user).toHaveLength(MAX_USER_PRESETS)
    expect(validatePresetState({ activeId: null, user: [{ id: 'user:x', name: 'Classic', look: {} }] }).user[0].name).toBe('Classic 2')
  })
})

describe('importPreset', () => {
  it('selects the import when the current look is unchanged', () => {
    const s = state(CLASSIC_PRESET_ID)
    const look = validateLook({ bars: { barCount: 77 } })
    const r = importPreset(look, s, 'Night', 'user:i', DEFAULT_LOOK)!
    expect(r.selected).toBe(true)
    expect(r.patch.look?.bars.barCount).toBe(77)
    expect(r.patch.presets.activeId).toBe('user:i')
  })

  it('keeps unsaved edits: adds the import without switching to it', () => {
    const s = state(CLASSIC_PRESET_ID, [user('user:a', 'Night')])
    const edited = validateLook({ bars: { barCount: 30 } })
    const r = importPreset(validateLook({}), s, 'Night', 'user:i', edited)!
    expect(r.selected).toBe(false)
    expect(r.patch.look).toBeUndefined()
    expect(r.patch.presets.activeId).toBe(CLASSIC_PRESET_ID)
    expect(r.name).toBe('Night 2')
  })
})
