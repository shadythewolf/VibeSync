# Looks, presets and reorganized settings

Date: 2026-11-30 · Status: draft for approval (builder check done)

## Intent

VibeSync should feel like the user's own. Today much of what you see is fixed in code
(bar area, beat zoom, particle amount, overlay placement, fonts, a two-colour custom
palette), and the settings that do exist are scattered: lyrics style lives in the
Spotify tab, auto-hide in General, bar motion (smoothing/decay/peaks) in Audio.

This change:

1. Groups everything visible into one **Look**, editable in a single **Look** tab.
2. Makes a Look savable as a named **preset**: built-in ones plus the user's own, with
   import/export so presets can be shared.
3. Exposes the meaningful hardcoded visual values as Look options.
4. Reorganizes the remaining settings into clear app-level tabs.
5. Converts the user's current settings into a preset called **"My setup"** on first
   launch of the new version, so nothing changes visually after updating.

## Goals

- Switching presets changes only how things look and move, never the audio device,
  sensitivity, shortcuts, startup behaviour or Spotify connection.
- A preset that has been edited shows as *modified* until saved or reverted.
- Every existing setting keeps working (moved, not lost). Existing users see the same
  visualizer after the update.
- Settings panel is easier to scan: one place for looks, short app tabs.

## Non-goals

- Exposing internal tuning (FFT internals, beat-detector thresholds, BPM range, glow
  sprite sizes, frame-scheduler constants, artwork-colour extraction). These stay in code.
- New visual modes beyond the existing bar visualizer.
- Free-form layout (dragging overlay elements). Positions are chosen from fixed slots.
- Custom font files. Font choice is from a few built-in stacks.
- Cloud sync / a preset gallery.

## Anti-goals

- Loading a preset silently changing audio level, device or shortcuts.
- Existing users losing their tuned look on update.
- A wall of sliders with no grouping, or settings whose effect isn't visible.
- Hand-edited or imported preset files being able to crash the app (everything is
  validated like settings are today).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Add fields to existing sections; a preset snapshots visualizer/colors/lyrics | Smallest change, but presets entangle with non-visual settings (audio smoothing lives next to device) and the messy layout stays |
| **B** | **Split settings into App settings and a Look; a preset is a named Look** | **Chosen.** More up-front work (schema migration v3→v4), but presets behave predictably and the Settings panel gets a clear structure |
| C | Look as a hand-edited JSON/theme file | Unlimited control but not "your own" for non-JSON-editors; dropped |

The user chose **B**.

## Settings structure (schema v4)

```
Settings v4
├─ general     startup, window, updates, rendering: hardwareAcceleration and
│              fpsLimit (moved from visualizer) (minus autoHideUi → look.overlay)
├─ audio       engine, deviceId, sensitivity, fftSize, minDb, maxDb
├─ shortcuts   existing + cyclePreset
├─ spotify     lyricsOffsetMs (was lyrics.offsetMs)
├─ look        the active, possibly edited Look (see below)
└─ presets     { activeId: string | null, user: UserPreset[] }
```

`UserPreset = { id: string, name: string, look: Look }`. Built-in presets are defined
in code (read-only, ids prefixed `builtin:`) and are not stored in settings.json.

`look` is the working copy actually rendered. `presets.activeId` names the preset it
came from. *Modified* = `look` deep-differs from that preset's look. `activeId: null`
means "unsaved look" (e.g. after deleting the active preset).

### The Look

Existing fields move here; **new** fields are marked ★ with the hardcoded value they
replace (which is also their Classic default).

- **bars**: barCount, barWidth, barSpacing, roundedBars, mirror, reflection,
  ★ height (fraction of canvas, 0.3–0.85; was `BAR_AREA` 0.7). *Call:* the title-bar
  clearance from commit 13c9158 still wins; height scales bars within it, and a unit
  test checks the slider changes bar height at 1280×720 and 1920×1080.
  ★ position (baseline, 0.6–0.92; default 0.74, the original spot; v3 profiles without
  reflection migrate to 0.9). Added after review of the running app. *Decided by the user:*
  the bar layout is the original one (tallest bar = min(height, baseline − 5%)); the
  title-bar clearance from 13c9158 is dropped, its font change is kept.
- **colors**: mode, ★ customStops (2–5 hex colours; replaces primary/secondary —
  migrated as `[primary, secondary]`), backgroundIntensity
- **effects**: glow, glowStrength, showWaveform, particles,
  ★ particleAmount (0–2× multiplier; was 1×), ★ particleSize (0.5–2×; was 1×),
  ★ beatZoom (0–0.15; was `MAX_ZOOM - 1` = 0.06)
- **motion** (from audio): smoothing, decay, peakHold, peakHoldMs,
  ★ peakFallSpeed (was `BAR_PEAK_FALL_PER_S` 1.2)
- **overlay**: autoHideUi (from general), showFps (from visualizer), showAlbumArt
  (from visualizer), showNextTrack (from spotify), ★ showTrackInfo (was always on),
  ★ trackInfoPosition (left | center | right along the bottom; was left),
  ★ font (`default` | `rounded` | `serif` | `mono` stacks), ★ uiScale (0.8–1.4; was 1).
  *Call:* font and uiScale apply to the visualizer overlay and lyrics only, never the
  title bar or Settings panel (scoped CSS variables, not a root zoom).
- **lyrics**: enabled, fontSize, lineGap, opacity, showContext (offsetMs leaves to spotify)

`look.overlay.showNextTrack` and `look.lyrics.enabled` are read by the main process
(`lyricsService.ts`) to decide whether to fetch queue/lyrics; those reads move to the
new paths. *Decided by the user:* these two stay in the Look, so a preset can hide
lyrics or Up next entirely, and switching presets starts or stops lyric/queue fetching
accordingly. The bridge connection itself is unaffected. The UI accent colour continues to derive from the first colour stop.

### Built-in presets

- **Classic** — exactly today's `DEFAULT_SETTINGS` look.
- Three or four contrasting styles (builder's call on exact values), e.g. a minimal
  thin-bar look without particles/glow, a warm "fire" look with strong beat zoom, a calm
  ocean look with slow motion, and an album-art look with large overlay text.

## Migration (v3 → v4)

Runs inside `validateSettings` when `version < 4`:

1. Build a Look from the old fields (mapping above; new ★ fields get Classic defaults).
2. **If a settings file existed** (an upgrade): add user preset "My setup" with that
   Look and set `activeId` to it. Fresh installs get `activeId: "builtin:classic"` and no
   "My setup". `validateSettings` can't see whether a file existed, so
   `settingsStore.load()` passes that in (e.g. an `isUpgrade` option).
3. Move `lyrics.offsetMs` → `spotify.lyricsOffsetMs`.
4. Drop moved fields from their old sections.

Migration must be idempotent (v4 input is validated, not re-migrated). Covered by unit
tests in `tests/unit/settings.test.ts`, including a v3 file with non-default values
rendering identically after migration.

## Preset behaviour

- **Select** a preset: `look` ← copy of its look, `activeId` ← its id. If the current
  look is modified, ask first ("Discard changes to *X*?") with Save / Discard / Cancel.
- **Save**: overwrite the active user preset with `look`. For a built-in, Save is
  replaced by Save as….
- **Save as…**: new user preset with a name (unique, 1–40 chars), becomes active.
- **⋯ menu**: Rename, Duplicate, Delete (user presets), Revert changes, Export…, Import….
- **Export/Import**: a `.vibesync-look.json` file `{ type: "vibesync-look", version: 1,
  name, look }` via the main-process save/open dialogs. Import validates with the same
  Look validator, adds as a new user preset (name de-duplicated), and selects it.
  Invalid files show an error toast. *Call:* "invalid" = unreadable/non-JSON, not an
  object, wrong `type`, unknown future `version`, or missing `look`. Out-of-range or
  missing individual fields are clamped/defaulted like settings are.
- **Reset all settings**: resets app settings and the look to Classic; **user presets
  are kept**.
- **Cycle preset shortcut** (new, default `P`): steps through built-in then user presets.
  *Call:* if the look is modified, `P` does not switch; it shows a toast ("Unsaved
  changes to *X* — save or revert in Settings"), so nothing is discarded silently.
  The existing cycle-colour shortcut (`C`) stays and edits `look.colors.mode`.
- Limit: 50 user presets.

## Settings panel layout

Rail (6 tabs): **Look · General · Audio · Spotify · Shortcuts · About**. Settings
open on Look.

```
Look       Preset: [ My setup ▾ ] • modified   [Save] [Save as…] [⋯]
           Bars · Colors · Effects · Motion · Overlay · Lyrics      (sub-sections)
General    Startup · Window (always on top, keep awake, close behaviour)
           · Rendering · Updates · Reset
Audio      Capture status · Source (engine, device) · Level (sensitivity, dB range, FFT)
Spotify    Bridge setup & status · Lyrics sync offset
Shortcuts  Key bindings (incl. cycle preset) · Quick reference
About
```

The preset bar stays pinned at the top of the Look tab while its sub-sections scroll.
Sub-sections are reachable as segmented tabs or anchored groups (builder's call). The
Colors sub-section keeps the live gradient preview and palette grid; Custom shows 2–5
colour inputs with add/remove.

## Constraints

- `src/shared/settings.ts` stays free of Node/DOM imports and keeps the
  never-throws validation contract.
- The main process remains the single writer of settings.json; preset operations are
  ordinary settings patches except import/export, which need new IPC for the file dialogs.
- `mergeSettings` deep-merges one level today; `look` is two levels deep, and
  `presets.user` is an array that must be replaced wholesale. Merge must handle both.
- No per-frame allocations from new options in the renderer (resolve once on change,
  like `resolveTheme`).
- E2E test IDs referenced in `docs/TESTING.md` move with their controls; update the doc.

## Left to the builder

- Exact values of the extra built-in presets and their names.
- Font stacks for each font option, mindful of the recent Linux font fix.
- How sub-sections inside the Look tab are navigated.
- Preset id format (e.g. random short id).
- Where the modified-discard prompt lives (inline confirm vs. small dialog), following
  the existing `confirm` pattern in GeneralTab.
