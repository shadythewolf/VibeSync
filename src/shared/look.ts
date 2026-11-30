/**
 * The Look: everything about how VibeSync looks and moves. A preset is a named Look.
 *
 * Shared between main and renderer; free of Node/DOM imports. `validateLook()` never
 * throws: anything (disk JSON, an imported file, an IPC patch) is coerced into a valid Look.
 */
import { bool, int, isObj, isValidHexColor, normalizeHexColor, num, oneOf } from './validate'

export type ColorMode = 'rainbow' | 'neon' | 'cyanPurple' | 'pinkBlue' | 'fire' | 'ocean' | 'albumArt' | 'custom'
export type TrackInfoPosition = 'left' | 'center' | 'right'
export type OverlayFont = 'default' | 'rounded' | 'serif' | 'mono'

export interface LookBars {
  barCount: number
  /** Fraction of a bar slot occupied by the bar (0.2 .. 1). */
  barWidth: number
  /** Extra spacing between bars in CSS pixels (0 .. 12). */
  barSpacing: number
  roundedBars: boolean
  mirror: boolean
  reflection: boolean
  /** Tallest bar as a fraction of the canvas height (title-bar clearance still wins). */
  height: number
  /** Bar baseline as a fraction of the canvas height (0.8 with reflection, 0.9 without, before looks existed). */
  position: number
}

export interface LookColors {
  mode: ColorMode
  /** 2..5 colours used by the 'custom' mode; the first is the UI accent. */
  customStops: string[]
  /** 0..1 - how much of the reactive background glow/vignette is shown. */
  backgroundIntensity: number
}

export interface LookEffects {
  glow: boolean
  /** 0..1 - neon glow / bloom strength. */
  glowStrength: number
  showWaveform: boolean
  particles: boolean
  /** Multiplier on spawned particles (0..2). */
  particleAmount: number
  /** Multiplier on particle size (0.5..2). */
  particleSize: number
  /** Maximum bass zoom of the bar layer (0..0.15). */
  beatZoom: number
}

export interface LookMotion {
  /** Temporal smoothing of the spectrum bars (0 = none, 0.95 = very slow). */
  smoothing: number
  /** How fast bars fall when the signal drops (0.02 .. 1, fraction per 60 fps frame). */
  decay: number
  peakHold: boolean
  /** Milliseconds a peak marker holds before falling. */
  peakHoldMs: number
  /** Peak marker fall speed, in bar heights per second. */
  peakFallSpeed: number
}

export interface LookOverlay {
  autoHideUi: boolean
  showFps: boolean
  showAlbumArt: boolean
  showNextTrack: boolean
  showTrackInfo: boolean
  trackInfoPosition: TrackInfoPosition
  font: OverlayFont
  uiScale: number
}

export interface LookLyrics {
  enabled: boolean
  fontSize: number
  lineGap: number
  opacity: number
  showContext: boolean
}

export interface Look {
  bars: LookBars
  colors: LookColors
  effects: LookEffects
  motion: LookMotion
  overlay: LookOverlay
  lyrics: LookLyrics
}

export const COLOR_MODES: readonly ColorMode[] = ['rainbow', 'neon', 'cyanPurple', 'pinkBlue', 'fire', 'ocean', 'albumArt', 'custom']
export const COLOR_MODE_LABELS: Record<ColorMode, string> = {
  rainbow: 'Rainbow',
  neon: 'Neon',
  cyanPurple: 'Cyan / Purple',
  pinkBlue: 'Pink / Blue',
  fire: 'Fire',
  ocean: 'Ocean',
  albumArt: 'Album Art',
  custom: 'Custom'
}
export const TRACK_INFO_POSITIONS: readonly TrackInfoPosition[] = ['left', 'center', 'right']
export const OVERLAY_FONT_IDS: readonly OverlayFont[] = ['default', 'rounded', 'serif', 'mono']
export const OVERLAY_FONT_LABELS: Record<OverlayFont, string> = {
  default: 'Default',
  rounded: 'Rounded',
  serif: 'Serif',
  mono: 'Monospace'
}

export const MIN_CUSTOM_STOPS = 2
export const MAX_CUSTOM_STOPS = 5

export const LOOK_LIMITS = {
  barCount: { min: 12, max: 160, step: 1 },
  barWidth: { min: 0.2, max: 1, step: 0.01 },
  barSpacing: { min: 0, max: 12, step: 1 },
  height: { min: 0.3, max: 0.85, step: 0.01 },
  position: { min: 0.6, max: 0.92, step: 0.01 },
  backgroundIntensity: { min: 0, max: 1, step: 0.01 },
  glowStrength: { min: 0, max: 1, step: 0.01 },
  particleAmount: { min: 0, max: 2, step: 0.05 },
  particleSize: { min: 0.5, max: 2, step: 0.05 },
  beatZoom: { min: 0, max: 0.15, step: 0.005 },
  smoothing: { min: 0, max: 0.95, step: 0.01 },
  decay: { min: 0.02, max: 1, step: 0.01 },
  peakHoldMs: { min: 0, max: 3000, step: 50 },
  peakFallSpeed: { min: 0.2, max: 4, step: 0.1 },
  uiScale: { min: 0.8, max: 1.4, step: 0.05 },
  lyricsFontSize: { min: 16, max: 56, step: 1 },
  lyricsLineGap: { min: 0, max: 24, step: 1 },
  lyricsOpacity: { min: 0.15, max: 1, step: 0.05 }
} as const

export const DEFAULT_LOOK: Look = {
  bars: { barCount: 64, barWidth: 0.72, barSpacing: 2, roundedBars: true, mirror: false, reflection: true, height: 0.7, position: 0.8 },
  colors: { mode: 'neon', customStops: ['#00F0FF', '#B44CFF'], backgroundIntensity: 0 },
  effects: {
    glow: true,
    glowStrength: 0.65,
    showWaveform: true,
    particles: true,
    particleAmount: 1,
    particleSize: 1,
    beatZoom: 0.06
  },
  motion: { smoothing: 0.6, decay: 0.22, peakHold: true, peakHoldMs: 700, peakFallSpeed: 1.2 },
  overlay: {
    autoHideUi: true,
    showFps: false,
    showAlbumArt: true,
    showNextTrack: true,
    showTrackInfo: true,
    trackInfoPosition: 'left',
    font: 'default',
    uiScale: 1
  },
  lyrics: { enabled: true, fontSize: 28, lineGap: 8, opacity: 1, showContext: true }
}

export function cloneLook(l: Look): Look {
  return JSON.parse(JSON.stringify(l)) as Look
}

export function looksEqual(a: Look, b: Look): boolean {
  return JSON.stringify(validateLook(a)) === JSON.stringify(validateLook(b))
}

function customStops(v: unknown, def: string[]): string[] {
  if (!Array.isArray(v)) return [...def]
  const out = v.filter(isValidHexColor).map((c) => normalizeHexColor(c, '#FFFFFF')).slice(0, MAX_CUSTOM_STOPS)
  for (let i = out.length; i < MIN_CUSTOM_STOPS; i++) out.push(def[i] ?? DEFAULT_LOOK.colors.customStops[i])
  return out
}

export function validateLook(input: unknown, base: Look = DEFAULT_LOOK): Look {
  const src = isObj(input) ? input : {}
  const b = isObj(src.bars) ? src.bars : {}
  const c = isObj(src.colors) ? src.colors : {}
  const e = isObj(src.effects) ? src.effects : {}
  const m = isObj(src.motion) ? src.motion : {}
  const o = isObj(src.overlay) ? src.overlay : {}
  const ly = isObj(src.lyrics) ? src.lyrics : {}
  const L = LOOK_LIMITS
  return {
    bars: {
      barCount: int(b.barCount, base.bars.barCount, L.barCount.min, L.barCount.max),
      barWidth: num(b.barWidth, base.bars.barWidth, L.barWidth.min, L.barWidth.max),
      barSpacing: num(b.barSpacing, base.bars.barSpacing, L.barSpacing.min, L.barSpacing.max),
      roundedBars: bool(b.roundedBars, base.bars.roundedBars),
      mirror: bool(b.mirror, base.bars.mirror),
      reflection: bool(b.reflection, base.bars.reflection),
      height: num(b.height, base.bars.height, L.height.min, L.height.max),
      position: num(b.position, base.bars.position, L.position.min, L.position.max)
    },
    colors: {
      mode: oneOf<ColorMode>(c.mode, base.colors.mode, COLOR_MODES),
      customStops: customStops(c.customStops, base.colors.customStops),
      backgroundIntensity: num(c.backgroundIntensity, base.colors.backgroundIntensity, L.backgroundIntensity.min, L.backgroundIntensity.max)
    },
    effects: {
      glow: bool(e.glow, base.effects.glow),
      glowStrength: num(e.glowStrength, base.effects.glowStrength, L.glowStrength.min, L.glowStrength.max),
      showWaveform: bool(e.showWaveform, base.effects.showWaveform),
      particles: bool(e.particles, base.effects.particles),
      particleAmount: num(e.particleAmount, base.effects.particleAmount, L.particleAmount.min, L.particleAmount.max),
      particleSize: num(e.particleSize, base.effects.particleSize, L.particleSize.min, L.particleSize.max),
      beatZoom: num(e.beatZoom, base.effects.beatZoom, L.beatZoom.min, L.beatZoom.max)
    },
    motion: {
      smoothing: num(m.smoothing, base.motion.smoothing, L.smoothing.min, L.smoothing.max),
      decay: num(m.decay, base.motion.decay, L.decay.min, L.decay.max),
      peakHold: bool(m.peakHold, base.motion.peakHold),
      peakHoldMs: int(m.peakHoldMs, base.motion.peakHoldMs, L.peakHoldMs.min, L.peakHoldMs.max),
      peakFallSpeed: num(m.peakFallSpeed, base.motion.peakFallSpeed, L.peakFallSpeed.min, L.peakFallSpeed.max)
    },
    overlay: {
      autoHideUi: bool(o.autoHideUi, base.overlay.autoHideUi),
      showFps: bool(o.showFps, base.overlay.showFps),
      showAlbumArt: bool(o.showAlbumArt, base.overlay.showAlbumArt),
      showNextTrack: bool(o.showNextTrack, base.overlay.showNextTrack),
      showTrackInfo: bool(o.showTrackInfo, base.overlay.showTrackInfo),
      trackInfoPosition: oneOf<TrackInfoPosition>(o.trackInfoPosition, base.overlay.trackInfoPosition, TRACK_INFO_POSITIONS),
      font: oneOf<OverlayFont>(o.font, base.overlay.font, OVERLAY_FONT_IDS),
      uiScale: num(o.uiScale, base.overlay.uiScale, L.uiScale.min, L.uiScale.max)
    },
    lyrics: {
      enabled: bool(ly.enabled, base.lyrics.enabled),
      fontSize: int(ly.fontSize, base.lyrics.fontSize, L.lyricsFontSize.min, L.lyricsFontSize.max),
      lineGap: int(ly.lineGap, base.lyrics.lineGap, L.lyricsLineGap.min, L.lyricsLineGap.max),
      opacity: num(ly.opacity, base.lyrics.opacity, L.lyricsOpacity.min, L.lyricsOpacity.max),
      showContext: bool(ly.showContext, base.lyrics.showContext)
    }
  }
}

// ---------------------------------------------------------------------------
// Look files (.vibesync-look.json)
// ---------------------------------------------------------------------------

export const LOOK_FILE_TYPE = 'vibesync-look'
export const LOOK_FILE_VERSION = 1
export const LOOK_FILE_MAX_BYTES = 256 * 1024
export const PRESET_NAME_MAX = 40
const IMPORTED_NAME = 'Imported look'

/** Trim and cut a preset name to 1..40 chars; empty → null. */
export function cleanPresetName(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim().slice(0, PRESET_NAME_MAX).trim()
  return s.length > 0 ? s : null
}

export function serializeLookFile(name: string, look: Look): string {
  return JSON.stringify({ type: LOOK_FILE_TYPE, version: LOOK_FILE_VERSION, name, look: validateLook(look) }, null, 2)
}

export function parseLookFile(text: string): { name: string; look: Look } | null {
  if (typeof text !== 'string' || text.length > LOOK_FILE_MAX_BYTES) return null
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObj(raw) || raw.type !== LOOK_FILE_TYPE || raw.version !== LOOK_FILE_VERSION || !isObj(raw.look)) return null
  return { name: cleanPresetName(raw.name) ?? IMPORTED_NAME, look: validateLook(raw.look) }
}
