/**
 * Preset picker pinned to the top of the Look tab: choose a preset, see whether the current
 * look differs from it, save / save as, and a menu for rename, duplicate, delete, revert,
 * export and import. Switching away from an edited look asks first.
 */
import { useState, type KeyboardEvent, type ReactElement } from 'react'
import { PRESET_NAME_MAX } from '@shared/look'
import { MAX_USER_PRESETS, allPresets, findPreset, isLookModified } from '@shared/presets'
import { Button } from '@renderer/components/ui/Button'
import { Chip } from '@renderer/components/ui/Chip'
import { Select } from '@renderer/components/ui/Select'
import {
  applyDeletePreset,
  applyDuplicatePreset,
  applyImportedLook,
  applyRenamePreset,
  applyRevertLook,
  applySaveAsPreset,
  applySavePreset,
  applySelectPreset
} from '@renderer/store/presetActions'
import { useSettingsStore } from '@renderer/store/settingsStore'
import { useUiStore } from '@renderer/store/uiStore'

const SEPARATOR = '__yours__'
const UNSAVED = '__unsaved__'

type NameMode = { kind: 'saveAs'; thenSelect?: string } | { kind: 'rename' }

export function PresetBar(): ReactElement {
  const look = useSettingsStore((s) => s.settings.look)
  const presets = useSettingsStore((s) => s.settings.presets)
  const pushToast = useUiStore((s) => s.pushToast)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [nameMode, setNameMode] = useState<NameMode | null>(null)
  const [name, setName] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const active = findPreset(presets, presets.activeId)
  const modified = isLookModified(look, presets)
  const isUser = active !== null && !active.builtin
  const full = presets.user.length >= MAX_USER_PRESETS
  const list = allPresets(presets)

  const options = [
    ...(active === null ? [{ value: UNSAVED, label: 'Unsaved look' }] : []),
    ...list.filter((p) => p.builtin).map((p) => ({ value: p.id, label: p.name })),
    ...(presets.user.length > 0 ? [{ value: SEPARATOR, label: '── Your presets ──', disabled: true }] : []),
    ...list.filter((p) => !p.builtin).map((p) => ({ value: p.id, label: p.name }))
  ]

  const closeAll = (): void => {
    setPendingId(null)
    setNameMode(null)
    setMenuOpen(false)
    setConfirmDelete(false)
  }

  const choose = (id: string): void => {
    if (id === SEPARATOR || id === UNSAVED || id === presets.activeId) return
    closeAll()
    if (modified) setPendingId(id)
    else applySelectPreset(id)
  }

  const openName = (mode: NameMode, initial: string): void => {
    setMenuOpen(false)
    setPendingId(null)
    setName(initial)
    setNameMode(mode)
  }

  const confirmName = (): void => {
    if (!nameMode) return
    const ok = nameMode.kind === 'rename' ? applyRenamePreset(presets.activeId ?? '', name) : applySaveAsPreset(name)
    if (!ok) return
    if (nameMode.kind === 'saveAs' && nameMode.thenSelect) applySelectPreset(nameMode.thenSelect)
    setNameMode(null)
  }

  const onNameKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault()
      confirmName()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setNameMode(null)
    }
  }

  const saveThenSwitch = (): void => {
    if (!pendingId) return
    if (isUser) {
      applySavePreset()
      applySelectPreset(pendingId)
      setPendingId(null)
    } else {
      openName({ kind: 'saveAs', thenSelect: pendingId }, active ? `${active.name} (edited)` : 'My look')
    }
  }

  const exportLook = async (): Promise<void> => {
    setMenuOpen(false)
    const api = window.vibedeck
    if (!api) return
    const res = await api.look.export(active?.name ?? 'My look', look)
    if (res.ok) pushToast({ kind: 'success', title: 'Look exported', timeout: 2500 })
    else if (!res.canceled) pushToast({ kind: 'error', title: 'Export failed', message: res.error, timeout: 5000 })
  }

  const importLook = async (): Promise<void> => {
    setMenuOpen(false)
    const api = window.vibedeck
    if (!api) return
    if (full) {
      pushToast({ kind: 'warning', title: `You already have ${MAX_USER_PRESETS} presets`, message: 'Delete one to import another.', timeout: 5000 })
      return
    }
    const res = await api.look.import()
    if (res.ok) {
      const added = applyImportedLook(res.name, res.look)
      if (!added) pushToast({ kind: 'warning', title: `You already have ${MAX_USER_PRESETS} presets`, message: 'Delete one to import another.', timeout: 5000 })
      else if (added.selected) pushToast({ kind: 'success', title: `Imported ${added.name}`, timeout: 2500 })
      else pushToast({ kind: 'success', title: `Imported ${added.name}`, message: 'Your unsaved changes were kept. Pick it from the preset list to use it.', timeout: 5000 })
    } else if (!res.canceled) {
      pushToast({ kind: 'error', title: 'Import failed', message: res.error, timeout: 5000 })
    }
  }

  return (
    <div className="preset-bar" data-testid="preset-bar">
      <div className="preset-bar__row">
        <Select<string>
          aria-label="Look preset"
          className="preset-bar__select"
          value={active?.id ?? UNSAVED}
          options={options}
          onChange={choose}
          data-testid="preset-select"
        />
        {modified ? (
          <Chip accent data-testid="preset-modified" title="The current look differs from the selected preset">
            modified
          </Chip>
        ) : null}
      </div>
      <div className="preset-bar__row">
        {isUser ? (
          <Button size="sm" variant="primary" disabled={!modified} onClick={() => applySavePreset()} data-testid="preset-save">
            Save
          </Button>
        ) : null}
        <Button
          size="sm"
          disabled={full}
          title={full ? `You can keep up to ${MAX_USER_PRESETS} presets. Delete one to save another.` : undefined}
          onClick={() => openName({ kind: 'saveAs' }, active ? `${active.name}${active.builtin ? '' : ' 2'}` : 'My look')}
          data-testid="preset-save-as"
        >
          Save as…
        </Button>
        <Button size="sm" variant="ghost" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} data-testid="preset-menu">
          ⋯
        </Button>
      </div>

      {menuOpen ? (
        <div className="preset-menu" role="menu" aria-label="Preset actions">
          {isUser ? (
            <button type="button" role="menuitem" onClick={() => openName({ kind: 'rename' }, active!.name)} data-testid="preset-rename">
              Rename
            </button>
          ) : null}
          {active ? (
            <button
              type="button"
              role="menuitem"
              disabled={full}
              onClick={() => {
                applyDuplicatePreset(active.id)
                setMenuOpen(false)
              }}
              data-testid="preset-duplicate"
            >
              Duplicate
            </button>
          ) : null}
          {active && modified ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                applyRevertLook()
                setMenuOpen(false)
              }}
              data-testid="preset-revert"
            >
              Revert changes
            </button>
          ) : null}
          {isUser ? (
            <button
              type="button"
              role="menuitem"
              className="preset-menu__danger"
              onClick={() => {
                setMenuOpen(false)
                setConfirmDelete(true)
              }}
              data-testid="preset-delete"
            >
              Delete…
            </button>
          ) : null}
          <button type="button" role="menuitem" onClick={() => void exportLook()} data-testid="preset-export">
            Export…
          </button>
          <button type="button" role="menuitem" onClick={() => void importLook()} data-testid="preset-import">
            Import…
          </button>
          {full ? <p className="preset-menu__note">You have {MAX_USER_PRESETS} presets, the maximum. Delete one to add more.</p> : null}
        </div>
      ) : null}

      {nameMode ? (
        <div className="preset-name">
          <input
            className="preset-name__input"
            autoFocus
            aria-label={nameMode.kind === 'rename' ? 'New preset name' : 'Preset name'}
            maxLength={PRESET_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onNameKey}
            data-testid="preset-name-input"
          />
          <Button size="sm" variant="ghost" onClick={() => setNameMode(null)}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" disabled={name.trim().length === 0} onClick={confirmName} data-testid="preset-name-confirm">
            {nameMode.kind === 'rename' ? 'Rename' : 'Save'}
          </Button>
        </div>
      ) : null}

      {pendingId ? (
        <div className="confirm" role="alertdialog" aria-label="Unsaved changes">
          <span className="confirm__text">
            Discard your changes to {active?.name ?? 'this look'}?
          </span>
          <span className="confirm__actions">
            <Button size="sm" variant="ghost" onClick={() => setPendingId(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                applySelectPreset(pendingId)
                setPendingId(null)
              }}
              data-testid="preset-discard"
            >
              Discard
            </Button>
            <Button size="sm" variant="primary" disabled={!isUser && full} onClick={saveThenSwitch} data-testid="preset-save-and-switch">
              {isUser ? 'Save' : 'Save as…'}
            </Button>
          </span>
        </div>
      ) : null}

      {confirmDelete && active ? (
        <div className="confirm" role="alertdialog" aria-label="Delete preset">
          <span className="confirm__text">Delete {active.name}? Your current look stays as it is.</span>
          <span className="confirm__actions">
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                applyDeletePreset(active.id)
                setConfirmDelete(false)
              }}
              data-testid="preset-delete-confirm"
            >
              Delete
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  )
}

export default PresetBar
