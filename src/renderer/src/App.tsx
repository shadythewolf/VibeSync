/**
 * Application shell: title bar, the active visual mode, banners, settings, toasts and
 * the first-run dialog. Also owns global keyboard shortcuts, fullscreen chrome
 * behaviour and the idle auto-hide of the overlay UI.
 *
 * Switching modes only swaps the mounted mode component; the audio engine and the frame
 * scheduler are singletons that keep running untouched.
 */
import { useEffect, useLayoutEffect, useState, type ReactElement } from 'react'
import { COLOR_MODES, COLOR_MODE_LABELS } from '@shared/settings'
import { findPreset, isLookModified, nextPresetId } from '@shared/presets'
import { applySelectPreset } from '@renderer/store/presetActions'
import { AudioErrorBanner } from './components/AudioErrorBanner'
import { ErrorBoundary, ErrorScreen } from './components/ErrorBoundary'
import { FirstRunDialog } from './components/FirstRunDialog'
import { TitleBar, toggleAlwaysOnTop, toggleFullscreen } from './components/TitleBar'
import { Toasts } from './components/Toasts'
import { UpdateBanner } from './components/UpdateBanner'
import { BridgeMissingBanner } from './components/BridgeMissingBanner'
import { MODE_COMPONENTS } from './modes'
import { SettingsPanel } from './settings/SettingsPanel'
import { getSettings, useSettingsStore } from './store/settingsStore'
import { useTrackStore } from './store/trackStore'
import { useUiStore } from './store/uiStore'
import { errorMessage, getApi } from './utils/api'
import { cx } from './utils/classNames'
import { isCapturingShortcut, shouldHandleShortcut } from './utils/shortcuts'
import { applyThemeCssVars } from './utils/theme'

/** Fullscreen: the floating title bar hides after this long without pointer movement. */
const FULLSCREEN_BAR_IDLE_MS = 2500
/** Auto-hide overlay (Visualizer mode / fullscreen) after this long without pointer movement. */
const CURSOR_IDLE_MS = 3000
const CURSOR_EVENTS = ['mousemove', 'mousedown', 'wheel', 'pointerdown'] as const
/** Elements that keep the chrome visible while hovered. */
const HOLD_SELECTOR = '.titlebar:hover, .audio-banner:hover, .toasts:hover'
const COLOR_MODE_TOAST_ID = 9002
const PRESET_TOAST_ID = 9003

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = ['mousemove', 'mousedown', 'wheel']

/**
 * True while the pointer moved within `idleMs`. Listens passively; state only changes on
 * the active <-> idle transitions so React is not touched per mouse event.
 */
function usePointerActivity(enabled: boolean, idleMs: number): boolean {
  const [active, setActive] = useState(false)
  useEffect(() => {
    if (!enabled) {
      setActive(false)
      return
    }
    let timer: ReturnType<typeof setTimeout> | null = null
    let isActive = false
    const goIdle = (): void => {
      timer = null
      if (document.querySelector(HOLD_SELECTOR)) {
        timer = setTimeout(goIdle, idleMs)
        return
      }
      isActive = false
      setActive(false)
    }
    const bump = (): void => {
      if (!isActive) {
        isActive = true
        setActive(true)
      }
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(goIdle, idleMs)
    }
    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, bump, { passive: true })
    return () => {
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, bump)
      if (timer !== null) clearTimeout(timer)
    }
  }, [enabled, idleMs])
  return active
}

/** Hides the mouse cursor after `idleMs` without pointer activity; any movement shows it again. */
function useAutoHideCursor(enabled: boolean, idleMs: number): void {
  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    let timer: ReturnType<typeof setTimeout> | null = null
    let hidden = false
    let lastActivity = 0
    let lastX = Number.NaN
    let lastY = Number.NaN
    const hide = (): void => {
      // Re-arm instead of clearing/re-setting a timeout on every mouse move.
      const left = lastActivity + idleMs - performance.now()
      if (left > 0) {
        timer = setTimeout(hide, left)
        return
      }
      timer = null
      hidden = true
      root.classList.add('cursor-hidden')
      // Chromium (notably on Wayland) only redraws the cursor on the next pointer event.
      if (Number.isFinite(lastX)) getApi()?.window.refreshCursor(lastX, lastY)
    }
    const onActivity = (e?: Event): void => {
      if (e instanceof MouseEvent && e.type === 'mousemove') {
        // Same-position moves (our own refresh, compositor noise) are not activity.
        if (e.clientX === lastX && e.clientY === lastY) return
        lastX = e.clientX
        lastY = e.clientY
      }
      lastActivity = performance.now()
      if (hidden) {
        hidden = false
        root.classList.remove('cursor-hidden')
      }
      if (timer === null) timer = setTimeout(hide, idleMs)
    }
    for (const ev of CURSOR_EVENTS) window.addEventListener(ev, onActivity, { passive: true })
    onActivity()
    return () => {
      for (const ev of CURSOR_EVENTS) window.removeEventListener(ev, onActivity)
      if (timer !== null) clearTimeout(timer)
      root.classList.remove('cursor-hidden')
    }
  }, [enabled, idleMs])
}

function exitFullscreen(): void {
  const api = getApi()
  if (!api) return
  api.window.setFullscreen(false).catch((err: unknown) => api.app.log('warn', 'setFullscreen(false) failed', String(err)))
}

/** Switch to the next preset, unless the current look has unsaved changes. */
function cyclePreset(): void {
  const { settings } = useSettingsStore.getState()
  const push = useUiStore.getState().pushToast
  if (isLookModified(settings.look, settings.presets)) {
    const active = findPreset(settings.presets, settings.presets.activeId)
    push({
      id: PRESET_TOAST_ID,
      kind: 'warning',
      title: active ? `Unsaved changes to ${active.name}` : 'Unsaved look',
      message: active ? 'Save or revert them in Settings › Look first.' : 'Save it in Settings › Look first.',
      timeout: 3000
    })
    return
  }
  const next = nextPresetId(settings.presets)
  if (!applySelectPreset(next)) return
  const name = findPreset(settings.presets, next)?.name ?? ''
  push({ id: PRESET_TOAST_ID, kind: 'info', title: `Preset: ${name}`, timeout: 1500 })
}

function cycleColorMode(): void {
  const { settings, update } = useSettingsStore.getState()
  const i = COLOR_MODES.indexOf(settings.look.colors.mode)
  const next = COLOR_MODES[(i + 1) % COLOR_MODES.length]
  update({ look: { colors: { mode: next } } })
  useUiStore.getState().pushToast({ id: COLOR_MODE_TOAST_ID, kind: 'info', title: `Colour mode: ${COLOR_MODE_LABELS[next]}`, timeout: 1500 })
}

/** One capture-phase keydown listener for every configurable shortcut. */
function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.repeat || isCapturingShortcut()) return
      const { shortcuts } = getSettings()
      const ui = useUiStore.getState()

      /** Runs `action` when the combo matches; the action returns false to leave the event alone. */
      const handle = (combo: string, action: () => boolean | void): boolean => {
        if (!shouldHandleShortcut(e, combo)) return false
        const handled = action() !== false
        if (handled) {
          e.preventDefault()
          e.stopPropagation()
        }
        return handled
      }

      if (
        handle(shortcuts.exitFullscreen, () => {
          if (ui.settingsOpen) {
            ui.closeSettings()
            return true
          }
          if (ui.fullscreen) {
            exitFullscreen()
            return true
          }
          return false
        })
      ) {
        return
      }
      if (handle(shortcuts.switchVisualizer, () => ui.setMode('visualizer'))) return
      if (handle(shortcuts.toggleFullscreen, () => toggleFullscreen())) return
      if (handle(shortcuts.openSettings, () => ui.toggleSettings())) return
      if (handle(shortcuts.toggleAlwaysOnTop, () => toggleAlwaysOnTop())) return
      if (ui.firstRunOpen) return
      if (handle(shortcuts.cycleColorMode, () => cycleColorMode())) return
      if (handle(shortcuts.cyclePreset, () => cyclePreset())) return
      handle(shortcuts.toggleUi, () => ui.setUiHidden(!ui.uiHidden))
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
}

function Stage({ mode }: { mode: keyof typeof MODE_COMPONENTS }): ReactElement {
  const ModeComponent = MODE_COMPONENTS[mode]
  return (
    <main className="app__stage" data-testid="stage" data-mode={mode}>
      <ErrorBoundary resetKey={mode} source={`mode:${mode}`} title="This visual mode crashed" allowRetry>
        <ModeComponent />
      </ErrorBoundary>
    </main>
  )
}

export function App(): ReactElement {
  const mode = useUiStore((s) => s.mode)
  const settingsOpen = useUiStore((s) => s.settingsOpen)
  const firstRunOpen = useUiStore((s) => s.firstRunOpen)
  const fullscreen = useUiStore((s) => s.fullscreen)
  const uiHidden = useUiStore((s) => s.uiHidden)
  const fatalError = useUiStore((s) => s.fatalError)
  const look = useSettingsStore((s) => s.settings.look)
  const artworkPalette = useTrackStore((s) => s.artworkPalette)

  // Theme accent -> CSS variables for the whole chrome.
  useLayoutEffect(() => {
    applyThemeCssVars(look, artworkPalette)
  }, [look, artworkPalette])

  useGlobalShortcuts()

  const barVisible = usePointerActivity(fullscreen, FULLSCREEN_BAR_IDLE_MS)
  // The cursor hides itself when idle, except while a dialog that needs the mouse is open.
  useAutoHideCursor(!settingsOpen && !firstRunOpen, CURSOR_IDLE_MS)

  // Never leave the UI hidden while a dialog needs attention.
  useEffect(() => {
    if ((settingsOpen || firstRunOpen) && useUiStore.getState().uiHidden) useUiStore.getState().setUiHidden(false)
  }, [settingsOpen, firstRunOpen])

  useEffect(() => {
    document.documentElement.dataset.mode = mode
  }, [mode])

  if (fatalError) {
    return (
      <div className="app" data-testid="app-root" data-mode={mode} data-fatal="true">
        <ErrorScreen
          title="VibeSync could not start"
          message={fatalError}
          onReload={() => location.reload()}
        />
      </div>
    )
  }

  return (
    <ErrorBoundary
      source="App"
      title="VibeSync ran into a problem"
      onError={(err) => getApi()?.app.log('error', 'App render error', errorMessage(err))}
    >
      <div
        className={cx('app', fullscreen && 'app--fullscreen', uiHidden && 'app--ui-hidden', settingsOpen && 'app--settings-open')}
        data-testid="app-root"
        data-mode={mode}
        data-fullscreen={fullscreen ? 'true' : 'false'}
        data-ui-hidden={uiHidden ? 'true' : 'false'}
      >
        <TitleBar floating={fullscreen} visible={!fullscreen || barVisible} />
        <Stage mode={mode} />
        <AudioErrorBanner />
        <UpdateBanner />
        <BridgeMissingBanner />
        {settingsOpen ? <SettingsPanel /> : null}
        <Toasts />
        {firstRunOpen ? <FirstRunDialog /> : null}
      </div>
    </ErrorBoundary>
  )
}

export default App
