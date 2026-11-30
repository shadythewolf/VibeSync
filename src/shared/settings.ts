/**
 * VibeSync settings schema, defaults and validation.
 *
 * This file is shared between the Electron main process (persistence) and the
 * renderer (UI + visualizer). It must stay free of Node/DOM specific imports.
 *
 * `validateSettings()` never throws: whatever is stored on disk (possibly from an
 * older/newer version or hand-edited) is coerced into a valid Settings object.
 */

import {
  COLOR_MODES,
  COLOR_MODE_LABELS,
  DEFAULT_LOOK,
  LOOK_LIMITS,
  validateLook,
  type ColorMode,
  type Look,
  type LookColors
} from './look'
import { CLASSIC_PRESET_ID, newPresetId, validatePresetState, type PresetState } from './presets'
import { bool, int, isObj, normalizeHexColor, num, oneOf } from './validate'

export { COLOR_MODES, COLOR_MODE_LABELS, normalizeHexColor }
export type { ColorMode, Look }
/** Colour part of the Look; kept under its old name for the theme code. */
export type ColorSettings = LookColors

export type VisualMode = 'visualizer'
export type FftSize = 1024 | 2048 | 4096 | 8192
/** 0 = uncapped (vsync / requestAnimationFrame rate). */
export type FpsLimit = 0 | 30 | 60 | 120
/**
 * auto    - use the native WASAPI helper, fall back to Chromium loopback if it fails
 * helper  - native WASAPI helper only
 * browser - Chromium system-audio loopback (getDisplayMedia + audio:'loopback') only
 */
export type CaptureEngine = 'auto' | 'helper' | 'browser'
export type FullscreenBehavior = 'remember' | 'always' | 'never'
export type CloseBehavior = 'quit' | 'tray'

export interface GeneralSettings {
  /** Register a Windows "Run" entry. Never enabled without asking the user. */
  startWithWindows: boolean
  startMinimized: boolean
  alwaysOnTop: boolean
  fullscreenBehavior: FullscreenBehavior
  closeBehavior: CloseBehavior
  /** First-run setup dialog was completed. */
  firstRunCompleted: boolean
  lastMode: VisualMode
  /** Opt-in update check on launch (no-op unless an update feed is configured). */
  checkForUpdates: boolean
  /** Prevent display sleep only while the main window is focused. */
  keepScreenAwake: boolean
  /**
   * Render the visualizer on the GPU. Turned off automatically after repeated GPU process
   * crashes (software rendering is slower but always works). Applied at launch.
   */
  hardwareAcceleration: boolean
  fpsLimit: FpsLimit
}

export interface AudioSettings {
  engine: CaptureEngine
  /** WASAPI endpoint id, or null for "Windows default output". */
  deviceId: string | null
  /** Linear gain applied to the analysed signal (0.1 .. 4). */
  sensitivity: number
  fftSize: FftSize
  /** dB range mapped onto 0..1. */
  minDb: number
  maxDb: number
}

export interface ShortcutSettings {
  switchVisualizer: string
  toggleFullscreen: string
  exitFullscreen: string
  openSettings: string
  toggleAlwaysOnTop: string
  cycleColorMode: string
  cyclePreset: string
  toggleUi: string
}

export interface SpotifySettings {
  /** Positive values show lyrics earlier. */
  lyricsOffsetMs: number
}

export interface Settings {
  version: 4
  general: GeneralSettings
  audio: AudioSettings
  shortcuts: ShortcutSettings
  spotify: SpotifySettings
  /** The look being rendered (possibly edited relative to `presets.activeId`). */
  look: Look
  presets: PresetState
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (infer U)[]
    ? U[]
    : T[K] extends object | null
      ? DeepPartial<NonNullable<T[K]>> | null
      : T[K]
}

export const FFT_SIZES: readonly FftSize[] = [1024, 2048, 4096, 8192]
export const FPS_LIMITS: readonly FpsLimit[] = [30, 60, 120, 0]
export const VISUAL_MODES: readonly VisualMode[] = ['visualizer']
export const CAPTURE_ENGINES: readonly CaptureEngine[] = ['auto', 'helper', 'browser']

export const VISUAL_MODE_LABELS: Record<VisualMode, string> = {
  visualizer: 'VISUALIZER'
}

export const SETTINGS_LIMITS = {
  ...LOOK_LIMITS,
  sensitivity: { min: 0.1, max: 4, step: 0.05 },
  minDb: { min: -120, max: -30, step: 1 },
  maxDb: { min: -40, max: 6, step: 1 },
  lyricsOffsetMs: { min: -10000, max: 10000, step: 50 }
} as const

export const MY_SETUP_NAME = 'My setup'

export const DEFAULT_SETTINGS: Settings = {
  version: 4,
  general: {
    startWithWindows: false,
    startMinimized: false,
    alwaysOnTop: false,
    fullscreenBehavior: 'remember',
    closeBehavior: 'quit',
    firstRunCompleted: false,
    lastMode: 'visualizer',
    checkForUpdates: true,
    keepScreenAwake: true,
    hardwareAcceleration: true,
    fpsLimit: 60
  },
  audio: {
    engine: 'auto',
    deviceId: null,
    sensitivity: 1,
    fftSize: 4096,
    minDb: -84,
    maxDb: -12
  },
  shortcuts: {
    switchVisualizer: 'F3',
    toggleFullscreen: 'F11',
    exitFullscreen: 'Escape',
    openSettings: 'Ctrl+,',
    toggleAlwaysOnTop: 'Ctrl+T',
    cycleColorMode: 'C',
    cyclePreset: 'P',
    toggleUi: 'H'
  },
  spotify: { lyricsOffsetMs: 0 },
  look: DEFAULT_LOOK,
  presets: { activeId: CLASSIC_PRESET_ID, user: [] }
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

/**
 * Shortcut strings: optional "Ctrl+", "Shift+", "Alt+" modifiers followed by a
 * key name ("F1".."F24", "Escape", "Space", "Enter", single printable char, arrows).
 */
const SHORTCUT_RE =
  /^(?:(?:Ctrl|Shift|Alt)\+){0,3}(?:F(?:[1-9]|1[0-9]|2[0-4])|Escape|Space|Enter|Tab|Backspace|Delete|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|[A-Za-z0-9`\-=[\];',./\\])$/
export function isValidShortcut(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 32 && SHORTCUT_RE.test(v)
}

function shortcut(v: unknown, def: string): string {
  if (!isValidShortcut(v)) return def
  // Normalise: single letters upper-case, keep modifiers order Ctrl, Shift, Alt.
  const parts = v.split('+')
  const key = parts.pop() as string
  const mods = new Set(parts)
  const out: string[] = []
  if (mods.has('Ctrl')) out.push('Ctrl')
  if (mods.has('Shift')) out.push('Shift')
  if (mods.has('Alt')) out.push('Alt')
  out.push(key.length === 1 ? key.toUpperCase() : key)
  return out.join('+')
}


export interface ValidateOptions {
  /**
   * The input came from an existing settings file. A pre-v4 file then keeps its look as
   * the user preset "My setup"; without it (fresh install) the look starts on Classic.
   */
  isUpgrade?: boolean
}

/** Pre-v4 profiles kept the look across visualizer / colors / audio / general / spotify / lyrics. */
function legacyLook(src: Record<string, unknown>, base: Look): Look {
  const sec = (k: string): Record<string, unknown> => (isObj(src[k]) ? (src[k] as Record<string, unknown>) : {})
  const v = sec('visualizer')
  const c = sec('colors')
  const a = sec('audio')
  const g = sec('general')
  const sp = sec('spotify')
  const ly = sec('lyrics')
  // Upgrade the former background default once, without resetting other chosen intensities.
  const legacyBackgroundDefault = (src.version === undefined || src.version === 1) && c.backgroundIntensity === 0.55
  return validateLook(
    {
      bars: {
        barCount: v.barCount,
        barWidth: v.barWidth,
        barSpacing: v.barSpacing,
        roundedBars: v.roundedBars,
        mirror: v.mirror,
        reflection: v.reflection,
        // Original fixed baseline: 74% with reflection, 90% without.
        position: v.reflection === false ? 0.9 : 0.74
      },
      colors: {
        mode: c.mode,
        customStops: [
          normalizeHexColor(c.primary, base.colors.customStops[0]),
          normalizeHexColor(c.secondary, base.colors.customStops[1] ?? base.colors.customStops[0])
        ],
        backgroundIntensity: legacyBackgroundDefault ? 0 : c.backgroundIntensity
      },
      effects: { glow: v.glow, glowStrength: c.glowStrength, showWaveform: v.showWaveform, particles: v.particles },
      motion: { smoothing: a.smoothing, decay: a.decay, peakHold: a.peakHold, peakHoldMs: a.peakHoldMs },
      overlay: { autoHideUi: g.autoHideUi, showFps: v.showFps, showAlbumArt: v.showAlbumArt, showNextTrack: sp.showNextTrack },
      lyrics: { enabled: ly.enabled, fontSize: ly.fontSize, lineGap: ly.lineGap, opacity: ly.opacity, showContext: ly.showContext }
    },
    base
  )
}

/**
 * Coerce arbitrary input (disk JSON, IPC patch, older versions) into a valid Settings object.
 * Unknown keys are dropped, invalid values fall back to the supplied base (defaults).
 */
export function validateSettings(input: unknown, base: Settings = DEFAULT_SETTINGS, opts: ValidateOptions = {}): Settings {
  const src = isObj(input) ? input : {}
  const g = isObj(src.general) ? src.general : {}
  const a = isObj(src.audio) ? src.audio : {}
  const s = isObj(src.shortcuts) ? src.shortcuts : {}
  const sp = isObj(src.spotify) ? src.spotify : {}
  // Pre-v4 = an explicit older version, or no usable version and no v4 `look` section (so a
  // hand-edited v4 file that lost its version is not migrated again).
  const numericVersion = typeof src.version === 'number' ? src.version : typeof src.version === 'string' ? Number(src.version) : NaN
  const legacy = Number.isFinite(numericVersion) ? numericVersion < 4 : !isObj(src.look)
  const L = SETTINGS_LIMITS
  // Before v3 the update toggle was disabled (no feed), so a stored `false` was never a user choice.
  const legacyUpdateDefault = typeof src.version !== 'number' || src.version < 3

  const minDb = num(a.minDb, base.audio.minDb, L.minDb.min, L.minDb.max)
  let maxDb = num(a.maxDb, base.audio.maxDb, L.maxDb.min, L.maxDb.max)
  if (maxDb <= minDb + 6) maxDb = Math.min(L.maxDb.max, minDb + 6)

  const deviceIdRaw = a.deviceId
  const deviceId =
    typeof deviceIdRaw === 'string' && deviceIdRaw.length > 0 && deviceIdRaw.length < 512 ? deviceIdRaw : null

  let look: Look
  let presets: PresetState
  let fpsLimitRaw: unknown = g.fpsLimit
  let lyricsOffsetRaw: unknown = sp.lyricsOffsetMs
  if (legacy) {
    const v = isObj(src.visualizer) ? src.visualizer : {}
    const ly = isObj(src.lyrics) ? src.lyrics : {}
    look = legacyLook(src, base.look)
    fpsLimitRaw = v.fpsLimit
    lyricsOffsetRaw = ly.offsetMs
    if (opts.isUpgrade) {
      const id = newPresetId()
      presets = { activeId: id, user: [{ id, name: MY_SETUP_NAME, look: validateLook(look) }] }
    } else {
      presets = { activeId: CLASSIC_PRESET_ID, user: [] }
    }
  } else {
    look = validateLook(src.look, base.look)
    presets = validatePresetState(src.presets)
  }

  const result: Settings = {
    version: 4,
    general: {
      startWithWindows: bool(g.startWithWindows, base.general.startWithWindows),
      startMinimized: bool(g.startMinimized, base.general.startMinimized),
      alwaysOnTop: bool(g.alwaysOnTop, base.general.alwaysOnTop),
      fullscreenBehavior: oneOf<FullscreenBehavior>(g.fullscreenBehavior, base.general.fullscreenBehavior, [
        'remember',
        'always',
        'never'
      ]),
      closeBehavior: oneOf<CloseBehavior>(g.closeBehavior, base.general.closeBehavior, ['quit', 'tray']),
      firstRunCompleted: bool(g.firstRunCompleted, base.general.firstRunCompleted),
      lastMode: oneOf<VisualMode>(g.lastMode, base.general.lastMode, VISUAL_MODES),
      checkForUpdates: legacyUpdateDefault ? true : bool(g.checkForUpdates, base.general.checkForUpdates),
      keepScreenAwake: bool(g.keepScreenAwake, base.general.keepScreenAwake),
      hardwareAcceleration: bool(g.hardwareAcceleration, base.general.hardwareAcceleration),
      fpsLimit: oneOf<FpsLimit>(fpsLimitRaw, base.general.fpsLimit, FPS_LIMITS)
    },
    audio: {
      engine: oneOf<CaptureEngine>(a.engine, base.audio.engine, CAPTURE_ENGINES),
      deviceId: 'deviceId' in a ? deviceId : base.audio.deviceId,
      sensitivity: num(a.sensitivity, base.audio.sensitivity, L.sensitivity.min, L.sensitivity.max),
      fftSize: oneOf<FftSize>(a.fftSize, base.audio.fftSize, FFT_SIZES),
      minDb,
      maxDb
    },
    shortcuts: {
      switchVisualizer: shortcut(s.switchVisualizer, base.shortcuts.switchVisualizer),
      toggleFullscreen: shortcut(s.toggleFullscreen, base.shortcuts.toggleFullscreen),
      exitFullscreen: shortcut(s.exitFullscreen, base.shortcuts.exitFullscreen),
      openSettings: shortcut(s.openSettings, base.shortcuts.openSettings),
      toggleAlwaysOnTop: shortcut(s.toggleAlwaysOnTop, base.shortcuts.toggleAlwaysOnTop),
      cycleColorMode: shortcut(s.cycleColorMode, base.shortcuts.cycleColorMode),
      cyclePreset: '',
      toggleUi: shortcut(s.toggleUi, base.shortcuts.toggleUi)
    },
    spotify: {
      lyricsOffsetMs: int(lyricsOffsetRaw, base.spotify.lyricsOffsetMs, L.lyricsOffsetMs.min, L.lyricsOffsetMs.max)
    },
    look,
    presets
  }
  result.shortcuts.cyclePreset = freePresetShortcut(shortcut(s.cyclePreset, base.shortcuts.cyclePreset), result.shortcuts)
  return result
}

const PRESET_SHORTCUT_FALLBACKS = ['P', 'Shift+P', 'Ctrl+Shift+P', 'Alt+P']

/** "Next preset" was added later: if its key is already used by another action, pick a free one. */
function freePresetShortcut(wanted: string, all: ShortcutSettings): string {
  const taken = new Set(
    (Object.keys(all) as (keyof ShortcutSettings)[]).filter((k) => k !== 'cyclePreset').map((k) => all[k])
  )
  if (!taken.has(wanted)) return wanted
  return PRESET_SHORTCUT_FALLBACKS.find((k) => !taken.has(k)) ?? wanted
}

const FLAT_SECTIONS = ['general', 'audio', 'shortcuts', 'spotify'] as const
const LOOK_SECTIONS = ['bars', 'colors', 'effects', 'motion', 'overlay', 'lyrics'] as const

/** Deep-merge a partial patch onto existing settings, then validate. */
export function mergeSettings(current: Settings, patch: DeepPartial<Settings>): Settings {
  const p = patch as Record<string, unknown>
  const merged: Record<string, unknown> = { version: current.version }
  for (const section of FLAT_SECTIONS) {
    const cur = current[section] as unknown as Record<string, unknown>
    merged[section] = isObj(p[section]) ? { ...cur, ...(p[section] as Record<string, unknown>) } : { ...cur }
  }
  const lookPatch = isObj(p.look) ? p.look : {}
  const look: Record<string, unknown> = {}
  for (const section of LOOK_SECTIONS) {
    const cur = current.look[section] as unknown as Record<string, unknown>
    look[section] = isObj(lookPatch[section]) ? { ...cur, ...(lookPatch[section] as Record<string, unknown>) } : { ...cur }
  }
  merged.look = look
  const presetPatch = isObj(p.presets) ? p.presets : {}
  merged.presets = {
    activeId: 'activeId' in presetPatch ? presetPatch.activeId : current.presets.activeId,
    user: Array.isArray(presetPatch.user) ? presetPatch.user : current.presets.user
  }
  return validateSettings(merged, current)
}

export function cloneSettings(s: Settings): Settings {
  return JSON.parse(JSON.stringify(s)) as Settings
}
