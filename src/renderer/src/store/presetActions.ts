/**
 * Preset actions for the UI and shortcuts. Each one computes a PresetPatch from the pure
 * functions in @shared/presets and sends it through the settings store (optimistic, then
 * persisted by main). Returns whether anything changed.
 */
import type { Look } from '@shared/look'
import {
  deletePreset,
  importPreset,
  duplicatePreset,
  newPresetId,
  renamePreset,
  revertLook,
  saveActivePreset,
  saveAsPreset,
  selectPreset,
  type PresetPatch
} from '@shared/presets'
import { useSettingsStore } from './settingsStore'

function apply(patch: PresetPatch | null): boolean {
  if (!patch) return false
  useSettingsStore.getState().update(patch)
  return true
}

const state = () => useSettingsStore.getState().settings

export function applySelectPreset(id: string): boolean {
  return apply(selectPreset(state().presets, id))
}

export function applySavePreset(): boolean {
  const s = state()
  return apply(saveActivePreset(s.look, s.presets))
}

export function applySaveAsPreset(name: string): boolean {
  const s = state()
  return apply(saveAsPreset(s.look, s.presets, name, newPresetId()))
}

export function applyRenamePreset(id: string, name: string): boolean {
  return apply(renamePreset(state().presets, id, name))
}

export function applyDuplicatePreset(id: string): boolean {
  return apply(duplicatePreset(state().presets, id, newPresetId()))
}

export function applyDeletePreset(id: string): boolean {
  return apply(deletePreset(state().presets, id))
}

export function applyRevertLook(): boolean {
  return apply(revertLook(state().presets))
}

/**
 * Add an imported look as a new user preset; switch to it unless the current look has
 * unsaved edits. Returns null when it could not be added (preset limit).
 */
export function applyImportedLook(name: string, look: Look): { name: string; selected: boolean } | null {
  const s = state()
  const result = importPreset(look, s.presets, name, newPresetId(), s.look)
  if (!result) return null
  apply(result.patch)
  return { name: result.name, selected: result.selected }
}
