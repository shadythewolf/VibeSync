/**
 * Look presets: built-in (defined here, read-only) and the user's own (stored in settings).
 *
 * Every operation is pure and returns a `PresetPatch` (or null when it does not apply),
 * which callers send as an ordinary settings patch. Free of Node/DOM imports.
 */
import { DEFAULT_LOOK, cleanPresetName, cloneLook, looksEqual, validateLook, type Look } from './look'
import { isObj } from './validate'

export interface UserPreset {
  id: string
  name: string
  look: Look
}

export interface PresetState {
  /** Preset the current look came from; null = an unsaved look. */
  activeId: string | null
  user: UserPreset[]
}

export interface Preset extends UserPreset {
  builtin: boolean
}

export interface PresetPatch {
  look?: Look
  presets: PresetState
}

export const MAX_USER_PRESETS = 50
export const CLASSIC_PRESET_ID = 'builtin:classic'

type LookOverrides = { [K in keyof Look]?: Partial<Look[K]> }

function builtin(id: string, name: string, o: LookOverrides): Preset {
  const base = cloneLook(DEFAULT_LOOK)
  const merged: Record<string, unknown> = {}
  for (const k of Object.keys(base) as (keyof Look)[]) merged[k] = { ...base[k], ...(o[k] ?? {}) }
  return { id: `builtin:${id}`, name, builtin: true, look: validateLook(merged) }
}

export const BUILTIN_PRESETS: readonly Preset[] = [
  builtin('classic', 'Classic', {}),
  builtin('minimal', 'Minimal', {
    bars: { barCount: 96, barWidth: 0.5, barSpacing: 1, roundedBars: false, reflection: false, position: 0.9 },
    effects: { glow: false, particles: false, showWaveform: false, beatZoom: 0 },
    colors: { mode: 'cyanPurple', backgroundIntensity: 0 },
    overlay: { showNextTrack: false, uiScale: 0.9 }
  }),
  builtin('ember', 'Ember', {
    bars: { barCount: 48, height: 0.8 },
    colors: { mode: 'fire', backgroundIntensity: 0.35 },
    effects: { glowStrength: 0.85, particleAmount: 1.6, beatZoom: 0.12 },
    motion: { decay: 0.3 }
  }),
  builtin('tide', 'Tide', {
    bars: { mirror: true },
    colors: { mode: 'ocean', backgroundIntensity: 0.25 },
    effects: { particleAmount: 0.5, beatZoom: 0.03 },
    motion: { smoothing: 0.8, decay: 0.1 },
    overlay: { font: 'rounded' }
  }),
  builtin('cover', 'Cover', {
    colors: { mode: 'albumArt', backgroundIntensity: 0.4 },
    overlay: { trackInfoPosition: 'center', font: 'rounded', uiScale: 1.25 },
    lyrics: { fontSize: 34 }
  })
]

const BUILTIN_IDS = new Set(BUILTIN_PRESETS.map((p) => p.id))

export function allPresets(state: PresetState): Preset[] {
  return [...BUILTIN_PRESETS, ...state.user.map((p) => ({ ...p, builtin: false }))]
}

export function findPreset(state: PresetState, id: string | null): Preset | null {
  if (id === null) return null
  return allPresets(state).find((p) => p.id === id) ?? null
}

export function isLookModified(look: Look, state: PresetState): boolean {
  const p = findPreset(state, state.activeId)
  return p === null || !looksEqual(look, p.look)
}

/** A name not used by any built-in or other user preset ("Night", "Night 2", ...). */
export function uniquePresetName(name: string, user: UserPreset[], exceptId?: string): string {
  const base = cleanPresetName(name) ?? 'Preset'
  const taken = new Set(
    [...BUILTIN_PRESETS, ...user.filter((p) => p.id !== exceptId)].map((p) => p.name.toLowerCase())
  )
  if (!taken.has(base.toLowerCase())) return base
  for (let i = 2; ; i++) {
    const suffix = ` ${i}`
    const candidate = base.slice(0, 40 - suffix.length).trimEnd() + suffix
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

export function newPresetId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  const raw = c?.randomUUID ? c.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36)
  return 'user:' + raw.slice(0, 8)
}

export function selectPreset(state: PresetState, id: string): PresetPatch | null {
  const p = findPreset(state, id)
  if (!p) return null
  return { look: cloneLook(p.look), presets: { activeId: p.id, user: state.user } }
}

export function saveActivePreset(look: Look, state: PresetState): PresetPatch | null {
  const idx = state.user.findIndex((p) => p.id === state.activeId)
  if (idx < 0) return null
  const user = state.user.map((p, i) => (i === idx ? { ...p, look: cloneLook(look) } : p))
  return { presets: { activeId: state.activeId, user } }
}

export function saveAsPreset(look: Look, state: PresetState, name: string, id: string): PresetPatch | null {
  if (state.user.length >= MAX_USER_PRESETS || cleanPresetName(name) === null) return null
  const preset: UserPreset = { id, name: uniquePresetName(name, state.user), look: cloneLook(look) }
  return { presets: { activeId: id, user: [...state.user, preset] } }
}

export function renamePreset(state: PresetState, id: string, name: string): PresetPatch | null {
  if (cleanPresetName(name) === null || !state.user.some((p) => p.id === id)) return null
  const user = state.user.map((p) => (p.id === id ? { ...p, name: uniquePresetName(name, state.user, id) } : p))
  return { presets: { activeId: state.activeId, user } }
}

export function duplicatePreset(state: PresetState, id: string, newId: string): PresetPatch | null {
  const src = findPreset(state, id)
  if (!src || state.user.length >= MAX_USER_PRESETS) return null
  const copy: UserPreset = { id: newId, name: uniquePresetName(`${src.name} copy`, state.user), look: cloneLook(src.look) }
  return { presets: { activeId: state.activeId, user: [...state.user, copy] } }
}

export function deletePreset(state: PresetState, id: string): PresetPatch | null {
  if (!state.user.some((p) => p.id === id)) return null
  return {
    presets: { activeId: state.activeId === id ? null : state.activeId, user: state.user.filter((p) => p.id !== id) }
  }
}

export function revertLook(state: PresetState): PresetPatch | null {
  return state.activeId === null ? null : selectPreset(state, state.activeId)
}

export function nextPresetId(state: PresetState): string {
  const all = allPresets(state)
  const i = all.findIndex((p) => p.id === state.activeId)
  return i < 0 ? CLASSIC_PRESET_ID : all[(i + 1) % all.length].id
}

/** Coerce stored preset state: drops bad entries, dedupes ids and names, caps, nulls a dangling activeId. */
export function validatePresetState(input: unknown): PresetState {
  const src = isObj(input) ? input : {}
  const user: UserPreset[] = []
  const ids = new Set<string>()
  for (const entry of Array.isArray(src.user) ? src.user : []) {
    if (user.length >= MAX_USER_PRESETS) break
    if (!isObj(entry) || typeof entry.id !== 'string' || entry.id.length === 0 || entry.id.length > 64) continue
    if (BUILTIN_IDS.has(entry.id) || ids.has(entry.id)) continue
    const name = cleanPresetName(entry.name)
    if (name === null) continue
    ids.add(entry.id)
    user.push({ id: entry.id, name: uniquePresetName(name, user), look: validateLook(entry.look) })
  }
  const rawActive = typeof src.activeId === 'string' ? src.activeId : null
  const activeId = rawActive !== null && (BUILTIN_IDS.has(rawActive) || ids.has(rawActive)) ? rawActive : null
  return { activeId, user }
}

/**
 * Add an imported look as a user preset. It is selected only when the current look has no
 * unsaved edits; otherwise it is just added, so nothing is discarded without asking.
 */
export function importPreset(
  look: Look,
  state: PresetState,
  name: string,
  id: string,
  currentLook: Look
): { patch: PresetPatch; selected: boolean; name: string } | null {
  const added = saveAsPreset(look, state, name, id)
  if (!added) return null
  const finalName = added.presets.user[added.presets.user.length - 1].name
  if (isLookModified(currentLook, state)) {
    return { patch: { presets: { activeId: state.activeId, user: added.presets.user } }, selected: false, name: finalName }
  }
  return { patch: { look: cloneLook(look), presets: added.presets }, selected: true, name: finalName }
}
