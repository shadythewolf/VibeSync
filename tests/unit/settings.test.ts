import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  cloneSettings,
  isValidShortcut,
  mergeSettings,
  normalizeHexColor,
  validateSettings
} from '../../src/shared/settings'
import { isLookModified } from '../../src/shared/presets'

describe('validateSettings', () => {
  it('upgrades the former background default once and preserves custom intensities', () => {
    const old = { version: 1, colors: { backgroundIntensity: 0.55, mode: 'albumArt', glowStrength: 0.8 }, lyrics: { offsetMs: 750 }, spotify: { showNextTrack: false } }
    const migrated = validateSettings(old)
    expect(migrated.look.colors).toMatchObject({ backgroundIntensity: 0, mode: 'albumArt' })
    expect(migrated.look.effects.glowStrength).toBe(0.8)
    expect(migrated.spotify.lyricsOffsetMs).toBe(750)
    expect(migrated.look.overlay.showNextTrack).toBe(false)
    expect(validateSettings({version: 1, colors:{backgroundIntensity:0.3}}).look.colors.backgroundIntensity).toBe(0.3)
    const chosen = mergeSettings(migrated, {look:{colors:{backgroundIntensity:0.55}}})
    expect(validateSettings(JSON.parse(JSON.stringify(chosen))).look.colors.backgroundIntensity).toBe(0.55)
    expect(mergeSettings(chosen, {look:{lyrics:{fontSize:32}}}).look.colors.backgroundIntensity).toBe(0.55)
  })
  it('enables focused wake protection for older profiles and preserves an explicit opt-out', () => {
    expect(validateSettings({ general: {} }).general.keepScreenAwake).toBe(true)
    expect(validateSettings({ general: { keepScreenAwake: false } }).general.keepScreenAwake).toBe(false)
    expect(mergeSettings(cloneSettings(DEFAULT_SETTINGS), { general: { keepScreenAwake: false } }).general.keepScreenAwake).toBe(false)
  })
  it('maps former DJ modes to visualizer without losing fork features', () => {
    for (const oldMode of ['neon', 'pro']) {
      const s = validateSettings({ general: { lastMode: oldMode }, colors: { mode: 'albumArt' },
        lyrics: { enabled: true, offsetMs: 250 }, spotify: { clientId: 'AbC123456' },
        shortcuts: { switchNeon: 'F1', switchPro: 'F2' } })
      expect(s.general.lastMode).toBe('visualizer')
      expect(s.look.colors.mode).toBe('albumArt')
      expect(s.spotify.lyricsOffsetMs).toBe(250)
      expect(s.spotify).not.toHaveProperty('clientId')
      expect(s.shortcuts).not.toHaveProperty('switchNeon')
      expect(s.shortcuts).not.toHaveProperty('switchPro')
    }
  })
  it('drops obsolete OAuth fields while preserving queue and lyrics settings', () => {
    const settings = validateSettings({spotify:{clientId:'AbC123456',showNextTrack:false},lyrics:{offsetMs:500}})
    expect(settings.spotify).toEqual({lyricsOffsetMs:500})
    expect(settings.look.overlay.showNextTrack).toBe(false)
  })
  it('returns defaults for garbage input', () => {
    for (const input of [null, undefined, 42, 'nope', [], true]) {
      expect(validateSettings(input)).toEqual(DEFAULT_SETTINGS)
    }
  })

  it('never throws and returns a fresh object', () => {
    const out = validateSettings({})
    expect(out).toEqual(DEFAULT_SETTINGS)
    expect(out).not.toBe(DEFAULT_SETTINGS)
    expect(out.audio).not.toBe(DEFAULT_SETTINGS.audio)
  })

  it('clamps numeric ranges', () => {
    const s = validateSettings({
      audio: { sensitivity: 99, smoothing: 2, decay: -1, peakHoldMs: 99999 },
      visualizer: { barCount: 5, barWidth: 7, barSpacing: -3 },
      colors: { backgroundIntensity: 3, glowStrength: -1 }
    })
    expect(s.audio.sensitivity).toBe(4)
    expect(s.look.motion.smoothing).toBe(0.95)
    expect(s.look.motion.decay).toBe(0.02)
    expect(s.look.motion.peakHoldMs).toBe(3000)
    expect(s.look.bars.barCount).toBe(12)
    expect(s.look.bars.barWidth).toBe(1)
    expect(s.look.bars.barSpacing).toBe(0)
    expect(s.look.colors.backgroundIntensity).toBe(1)
    expect(s.look.effects.glowStrength).toBe(0)
    expect(validateSettings({ visualizer: { barCount: 1000 } }).look.bars.barCount).toBe(160)
    expect(validateSettings({ version: 4, look: { bars: { barCount: 47.6 } } }).look.bars.barCount).toBe(48)
  })

  it('accepts numeric strings but rejects NaN / non-numbers', () => {
    expect(validateSettings({ audio: { sensitivity: '2.5' } }).audio.sensitivity).toBe(2.5)
    expect(validateSettings({ audio: { sensitivity: 'abc' } }).audio.sensitivity).toBe(DEFAULT_SETTINGS.audio.sensitivity)
    expect(validateSettings({ audio: { sensitivity: NaN } }).audio.sensitivity).toBe(DEFAULT_SETTINGS.audio.sensitivity)
    expect(validateSettings({ audio: { sensitivity: {} } }).audio.sensitivity).toBe(DEFAULT_SETTINGS.audio.sensitivity)
  })

  it('falls back for enum values that are not allowed', () => {
    const s = validateSettings({
      audio: { engine: 'magic', fftSize: 3000 },
      visualizer: { fpsLimit: 45 },
      colors: { mode: 'sepia' },
      general: { lastMode: 'disco', fullscreenBehavior: 'maybe', closeBehavior: 'explode' }
    })
    expect(s.audio.engine).toBe('auto')
    expect(s.audio.fftSize).toBe(4096)
    expect(s.general.fpsLimit).toBe(60)
    expect(s.look.colors.mode).toBe('neon')
    expect(s.general.lastMode).toBe('visualizer')
    expect(s.general.fullscreenBehavior).toBe('remember')
    expect(s.general.closeBehavior).toBe('quit')
    expect(validateSettings({ audio: { fftSize: 8192 } }).audio.fftSize).toBe(8192)
    expect(validateSettings({ visualizer: { fpsLimit: 0 } }).general.fpsLimit).toBe(0)
    expect(validateSettings({ version: 4, general: { fpsLimit: 0 } }).general.fpsLimit).toBe(0)
    expect(validateSettings({ colors: { mode: 'albumArt' } }).look.colors.mode).toBe('albumArt')
  })

  it('keeps maxDb at least 6 dB above minDb', () => {
    const s = validateSettings({ audio: { minDb: -30, maxDb: -40 } })
    expect(s.audio.minDb).toBe(-30)
    expect(s.audio.maxDb).toBe(-24)
    const t = validateSettings({ audio: { minDb: -500, maxDb: 500 } })
    expect(t.audio.minDb).toBe(-120)
    expect(t.audio.maxDb).toBe(6)
  })

  it('validates and normalises colours', () => {
    const def = DEFAULT_SETTINGS.look.colors.customStops
    const s = validateSettings({ colors: { primary: 'red', secondary: '#0f0' } })
    expect(s.look.colors.customStops).toEqual([def[0], '#00FF00'])
    expect(validateSettings({ colors: { primary: '#abcdef' } }).look.colors.customStops[0]).toBe('#ABCDEF')
    expect(validateSettings({ colors: { primary: '#abcde' } }).look.colors.customStops[0]).toBe(def[0])
    expect(validateSettings({ version: 4, look: { colors: { customStops: ['javascript:alert(1)', '#000'] } } }).look.colors.customStops).toEqual(['#000000', def[1]])
    expect(normalizeHexColor('  #ABC ', '#000000')).toBe('#AABBCC')
    expect(normalizeHexColor(123, '#000000')).toBe('#000000')
  })

  it('rejects bad shortcuts and normalises good ones', () => {
    const s = validateSettings({
      shortcuts: {
        switchVisualizer: 'ctrl+a',
        toggleFullscreen: 'F13',
        exitFullscreen: 'Alt+Shift+Ctrl+q',
        openSettings: 'Ctrl+',
        toggleAlwaysOnTop: 'Ctrl+Ctrl+Ctrl+Ctrl+T',
        cycleColorMode: 'x',
        toggleUi: 'Delete'
      }
    })
    expect(s.shortcuts.switchVisualizer).toBe(DEFAULT_SETTINGS.shortcuts.switchVisualizer)
    expect(s.shortcuts.toggleFullscreen).toBe('F13')
    expect(s.shortcuts.exitFullscreen).toBe('Ctrl+Shift+Alt+Q')
    expect(s.shortcuts.openSettings).toBe(DEFAULT_SETTINGS.shortcuts.openSettings)
    expect(s.shortcuts.toggleAlwaysOnTop).toBe(DEFAULT_SETTINGS.shortcuts.toggleAlwaysOnTop)
    expect(s.shortcuts.cycleColorMode).toBe('X')
    expect(s.shortcuts.toggleUi).toBe('Delete')
    expect(isValidShortcut('F25')).toBe(false)
    expect(isValidShortcut('Ctrl+,')).toBe(true)
    expect(isValidShortcut(42)).toBe(false)
  })

  it('handles deviceId: strings are kept, everything else becomes null, absence keeps the base', () => {
    expect(validateSettings({ audio: { deviceId: '{0.0.0.00000000}.{abc}' } }).audio.deviceId).toBe('{0.0.0.00000000}.{abc}')
    expect(validateSettings({ audio: { deviceId: 12 } }).audio.deviceId).toBeNull()
    expect(validateSettings({ audio: { deviceId: '' } }).audio.deviceId).toBeNull()
    const base = cloneSettings(DEFAULT_SETTINGS)
    base.audio.deviceId = 'keep-me'
    expect(validateSettings({ audio: { sensitivity: 1 } }, base).audio.deviceId).toBe('keep-me')
    expect(validateSettings({ audio: { deviceId: null } }, base).audio.deviceId).toBeNull()
  })

  it('drops unknown keys and forces the current schema version', () => {
    const out = validateSettings({ version: 7, general: { foo: 1 }, bogus: true }) as unknown as Record<string, unknown>
    expect(out.version).toBe(4)
    expect(out.bogus).toBeUndefined()
    expect((out.general as Record<string, unknown>).foo).toBeUndefined()
  })

  it('turns update checks on once for profiles from before the update feed', () => {
    expect(validateSettings({ version: 2, general: { checkForUpdates: false } }).general.checkForUpdates).toBe(true)
    expect(validateSettings({ general: { checkForUpdates: false } }).general.checkForUpdates).toBe(true)
  })

  it('keeps a user choice to disable update checks', () => {
    expect(validateSettings({ version: 3, general: { checkForUpdates: false } }).general.checkForUpdates).toBe(false)
    expect(DEFAULT_SETTINGS.general.checkForUpdates).toBe(true)
  })
})

describe('mergeSettings', () => {
  it('deep merges a partial patch and keeps untouched fields', () => {
    const cur = cloneSettings(DEFAULT_SETTINGS)
    cur.audio.deviceId = 'dev-1'
    const next = mergeSettings(cur, { audio: { sensitivity: 2 }, look: { colors: { mode: 'fire' } } })
    expect(next.audio.sensitivity).toBe(2)
    expect(next.audio.deviceId).toBe('dev-1')
    expect(next.audio.fftSize).toBe(cur.audio.fftSize)
    expect(next.look.colors.mode).toBe('fire')
    expect(next.look.colors.customStops).toEqual(cur.look.colors.customStops)
    expect(next.general).toEqual(cur.general)
    expect(next).not.toBe(cur)
    expect(cur.audio.sensitivity).toBe(1) // input not mutated
  })

  it('validates the patch against the current settings (not the defaults)', () => {
    const cur = cloneSettings(DEFAULT_SETTINGS)
    cur.audio.fftSize = 8192
    cur.look.bars.barCount = 96
    const next = mergeSettings(cur, { audio: { fftSize: 999 as unknown as 4096 }, look: { bars: { barCount: NaN } } })
    expect(next.audio.fftSize).toBe(8192)
    expect(next.look.bars.barCount).toBe(96)
  })

  it('ignores null / non-object sections and unknown keys', () => {
    const cur = cloneSettings(DEFAULT_SETTINGS)
    const next = mergeSettings(cur, { audio: null, shortcuts: { toggleUi: 'Space' } } as never)
    expect(next.audio).toEqual(cur.audio)
    expect(next.shortcuts.toggleUi).toBe('Space')
  })

  it('cloneSettings produces an independent deep copy', () => {
    const a = cloneSettings(DEFAULT_SETTINGS)
    a.look.colors.customStops[0] = '#123456'
    expect(DEFAULT_SETTINGS.look.colors.customStops[0]).not.toBe('#123456')
  })
})

describe('schema v4 migration', () => {
  const tunedV3 = {
    version: 3,
    general: { autoHideUi: false },
    audio: { decay: 0.5 },
    visualizer: { barCount: 100, mirror: true, fpsLimit: 120 },
    colors: { mode: 'custom', primary: '#112233', secondary: '#445566', glowStrength: 0.3 },
    spotify: { showNextTrack: false },
    lyrics: { enabled: false, offsetMs: 400, fontSize: 40 }
  }

  it('migrates a tuned v3 profile into an active, unmodified "My setup"', () => {
    const s = validateSettings(tunedV3, DEFAULT_SETTINGS, { isUpgrade: true })
    expect(s.look.bars.barCount).toBe(100)
    expect(s.look.bars.mirror).toBe(true)
    expect(s.look.colors.mode).toBe('custom')
    expect(s.look.colors.customStops).toEqual(['#112233', '#445566'])
    expect(s.look.effects.glowStrength).toBe(0.3)
    expect(s.look.motion.decay).toBe(0.5)
    expect(s.look.overlay.autoHideUi).toBe(false)
    expect(s.look.overlay.showNextTrack).toBe(false)
    expect(s.look.lyrics.enabled).toBe(false)
    expect(s.look.lyrics.fontSize).toBe(40)
    expect(s.general.fpsLimit).toBe(120)
    expect(s.spotify.lyricsOffsetMs).toBe(400)
    expect(s.presets.user).toHaveLength(1)
    expect(s.presets.user[0].name).toBe('My setup')
    expect(s.presets.user[0].look).toEqual(s.look)
    expect(s.presets.activeId).toBe(s.presets.user[0].id)
    expect(isLookModified(s.look, s.presets)).toBe(false)
    for (const k of ['visualizer', 'colors', 'lyrics']) expect(s).not.toHaveProperty(k)
  })

  it('keeps the old baseline per reflection setting when migrating', () => {
    expect(validateSettings({ version: 3, visualizer: { reflection: true } }).look.bars.position).toBe(0.74)
    expect(validateSettings({ version: 3, visualizer: { reflection: false } }).look.bars.position).toBe(0.9)
  })

  it('fresh profile starts on Classic', () => {
    const s = validateSettings({})
    expect(s.presets).toEqual({ activeId: 'builtin:classic', user: [] })
  })

  it('does not re-migrate v4 files', () => {
    const migrated = validateSettings(tunedV3, DEFAULT_SETTINGS, { isUpgrade: true })
    const again = validateSettings(JSON.parse(JSON.stringify(migrated)), DEFAULT_SETTINGS, { isUpgrade: true })
    expect(again.presets.user).toHaveLength(1)
    expect(again.presets.user[0].id).toBe(migrated.presets.user[0].id)
    expect(again).toEqual(migrated)
  })

  it('drops a dangling activeId but keeps the look', () => {
    const s = validateSettings({ version: 4, look: { bars: { barCount: 30 } }, presets: { activeId: 'user:gone', user: [] } })
    expect(s.presets.activeId).toBeNull()
    expect(s.look.bars.barCount).toBe(30)
  })

  it('mergeSettings merges look sub-sections and replaces preset arrays', () => {
    const cur = validateSettings(tunedV3, DEFAULT_SETTINGS, { isUpgrade: true })
    const a = mergeSettings(cur, { look: { bars: { barCount: 20 } } })
    expect(a.look.bars.barCount).toBe(20)
    expect(a.look.bars.mirror).toBe(true)
    expect(a.look.colors).toEqual(cur.look.colors)
    expect(mergeSettings(cur, { presets: { user: [] } }).presets).toEqual({ activeId: null, user: [] })
    expect(mergeSettings(cur, { presets: { activeId: null } }).presets.activeId).toBeNull()
    expect(mergeSettings(cur, { presets: { activeId: null } }).presets.user).toHaveLength(1)
  })

  it('treats a v4 file that lost or stringified its version as v4', () => {
    for (const version of [undefined, '4']) {
      const s = validateSettings(
        { version, look: { bars: { barCount: 30 } }, presets: { activeId: 'user:a', user: [{ id: 'user:a', name: 'A', look: {} }] } },
        DEFAULT_SETTINGS,
        { isUpgrade: true }
      )
      expect(s.presets.user.map((p) => p.name)).toEqual(['A'])
      expect(s.presets.activeId).toBe('user:a')
      expect(s.look.bars.barCount).toBe(30)
    }
  })

  it('moves Next preset off a key another shortcut already uses', () => {
    expect(validateSettings({ shortcuts: { cycleColorMode: 'P' } }).shortcuts.cyclePreset).toBe('Shift+P')
    expect(validateSettings({ shortcuts: { cycleColorMode: 'P', toggleUi: 'Shift+P' } }).shortcuts.cyclePreset).toBe('Ctrl+Shift+P')
    expect(validateSettings({ version: 4, shortcuts: { cyclePreset: 'H' } }).shortcuts.cyclePreset).toBe('P')
  })

  it('new shortcut cyclePreset defaults to P', () => {
    expect(DEFAULT_SETTINGS.shortcuts.cyclePreset).toBe('P')
    expect(validateSettings({ shortcuts: { cyclePreset: 'Ctrl+p' } }).shortcuts.cyclePreset).toBe('Ctrl+P')
  })
})
