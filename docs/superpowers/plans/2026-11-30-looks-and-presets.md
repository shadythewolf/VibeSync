# Looks & Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Group everything visible into one Look that can be saved as named presets (built-in and user, with import/export), expose the main hardcoded visual values, and reorganize the Settings panel.

**Architecture:** A new pure module `src/shared/look.ts` defines the Look and validates it, and `src/shared/presets.ts` holds the built-in presets plus pure preset operations that return settings patches. Settings move to schema v4 (`look` + `presets`), with a v3→v4 migration in `validateSettings`. The renderer reads the Look everywhere it used to read `visualizer`/`colors`/`lyrics`. The Settings UI gets a Look tab with a preset bar.

**Tech Stack:** TypeScript, Electron (electron-vite), React 19, zustand, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-looks-and-presets-design.md`

## Global Constraints

- `src/shared/*` stays free of Node/DOM imports; `validateSettings` and `validateLook` never throw.
- The main process is the only writer of settings.json. Preset operations are ordinary `settings.set` patches; only import/export add IPC.
- Switching presets never changes `general`, `audio`, `shortcuts` or `spotify`.
- Classic look == today's `DEFAULT_SETTINGS` visuals. Every ★ field's default equals the constant it replaces.
- Overlay `font`/`uiScale` apply to the visualizer overlay and lyrics only, never the title bar or the Settings panel.
- The title-bar clearance (commit 13c9158) still wins over `bars.height`.
- No per-frame allocations from new options in the renderer.
- Max 50 user presets. Preset names are trimmed to 1–40 chars and unique. Look files are at most 256 KB.
- Run `npm run typecheck && npm run test:unit` green at the end of every task.

## Review Focus

1. Upgrading a v3 settings.json with non-default values: the rendered look is identical, "My setup" is active and **not** shown as modified. → Task 3 test `migrates a tuned v3 profile into an active, unmodified "My setup"`.
2. Reloading an already-v4 file never adds a second "My setup". → Task 3 test `does not re-migrate v4 files`.
3. `presets.activeId` pointing at a preset that no longer exists (deleted, or a hand-edited file) becomes `null`; the look is kept. → Task 3 test `drops a dangling activeId but keeps the look`.
4. Importing a garbage, oversized or name-clashing file: rejected or de-duplicated, no crash. → Task 2 tests for `parseLookFile` and `uniquePresetName`.
5. A slider edit still in flight while a preset is selected must not resurrect the old value in the new look; arrays (`customStops`, `presets.user`) are replaced, not merged. → Task 6 test for `mergePatch`.

---

### Task 1: Look schema and validator

**Files:**
- Create: `src/shared/look.ts`
- Test: `tests/unit/look.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ColorMode = 'rainbow'|'neon'|'cyanPurple'|'pinkBlue'|'fire'|'ocean'|'albumArt'|'custom' // moved from settings.ts
  export type TrackInfoPosition = 'left' | 'center' | 'right'
  export type OverlayFont = 'default' | 'rounded' | 'serif' | 'mono'
  export interface LookBars { barCount: number; barWidth: number; barSpacing: number; roundedBars: boolean; mirror: boolean; reflection: boolean; height: number }
  export interface LookColors { mode: ColorMode; customStops: string[]; backgroundIntensity: number }
  export interface LookEffects { glow: boolean; glowStrength: number; showWaveform: boolean; particles: boolean; particleAmount: number; particleSize: number; beatZoom: number }
  export interface LookMotion { smoothing: number; decay: number; peakHold: boolean; peakHoldMs: number; peakFallSpeed: number }
  export interface LookOverlay { autoHideUi: boolean; showFps: boolean; showAlbumArt: boolean; showNextTrack: boolean; showTrackInfo: boolean; trackInfoPosition: TrackInfoPosition; font: OverlayFont; uiScale: number }
  export interface LookLyrics { enabled: boolean; fontSize: number; lineGap: number; opacity: number; showContext: boolean }
  export interface Look { bars: LookBars; colors: LookColors; effects: LookEffects; motion: LookMotion; overlay: LookOverlay; lyrics: LookLyrics }
  export const LOOK_LIMITS: {...}   // existing SETTINGS_LIMITS entries for moved fields + new ones below
  export const DEFAULT_LOOK: Look
  export function validateLook(input: unknown, base?: Look): Look
  export function looksEqual(a: Look, b: Look): boolean
  export function cloneLook(l: Look): Look
  export const LOOK_FILE_MAX_BYTES = 256 * 1024
  export function serializeLookFile(name: string, look: Look): string
  export function parseLookFile(text: string): { name: string; look: Look } | null
  ```
  Also move `COLOR_MODES`, `COLOR_MODE_LABELS` and `normalizeHexColor` here, and re-export them from `settings.ts` so existing imports keep working.

New limits and defaults:

| field | range | default (Classic) |
|---|---|---|
| bars.height | 0.3–0.85, step 0.01 | 0.7 |
| colors.customStops | 2–5 hex | `['#00F0FF', '#B44CFF']` |
| effects.particleAmount | 0–2, step 0.05 | 1 |
| effects.particleSize | 0.5–2, step 0.05 | 1 |
| effects.beatZoom | 0–0.15, step 0.005 | 0.06 |
| motion.peakFallSpeed | 0.2–4, step 0.1 | 1.2 |
| overlay.showTrackInfo | bool | true |
| overlay.trackInfoPosition | enum | 'left' |
| overlay.font | enum | 'default' |
| overlay.uiScale | 0.8–1.4, step 0.05 | 1 |

Every other field keeps today's range and default (`DEFAULT_SETTINGS` / `SETTINGS_LIMITS`, plus the lyrics ranges hardcoded in `validateSettings`).

- [ ] **Step 1: Write the failing tests** in `tests/unit/look.test.ts`:
  - `validateLook returns DEFAULT_LOOK for garbage` (`null`, `42`, `'x'`, `[]` → `toEqual(DEFAULT_LOOK)`, and a fresh object each call).
  - `clamps new fields`: `bars.height: 2` → 0.85; `effects.beatZoom: -1` → 0; `overlay.uiScale: 9` → 1.4; `motion.peakFallSpeed: 0` → 0.2.
  - `customStops keeps 2–5 valid colours`: `['#fff','nope','#000000']` → `['#FFFFFF','#000000']`; one valid stop → padded with `base.colors.customStops[1]` to length 2; 7 stops → first 5.
  - `unknown enum values fall back`: `trackInfoPosition: 'top'` → `'left'`; `font: 'comic'` → `'default'`.
  - `looksEqual` is true for a clone and false after changing `colors.customStops[1]`.
  - `parseLookFile`: round-trips `serializeLookFile('Night', look)`; returns `null` for non-JSON, for `{type:'other'}`, for `version: 2`, for a missing `look`, and for text longer than `LOOK_FILE_MAX_BYTES`; out-of-range fields inside a valid file are clamped; a missing or blank `name` becomes `'Imported look'`; names are trimmed to 40 chars.
- [ ] **Step 2: Run** `npx vitest run tests/unit/look.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement `src/shared/look.ts`.** Move the `num/int/bool/oneOf` helpers out of `settings.ts` into a new `src/shared/validate.ts` and import them from both files. The file format is `{ type: 'vibesync-look', version: 1, name, look }`, pretty-printed with 2 spaces.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit** `feat(look): add Look schema, validator and file format`.

---

### Task 2: Presets module

**Files:**
- Create: `src/shared/presets.ts`
- Test: `tests/unit/presets.test.ts`

**Interfaces:**
- Consumes: `Look`, `DEFAULT_LOOK`, `validateLook`, `looksEqual`, `cloneLook` (Task 1).
- Produces:
  ```ts
  export interface UserPreset { id: string; name: string; look: Look }
  export interface PresetState { activeId: string | null; user: UserPreset[] }
  export interface Preset extends UserPreset { builtin: boolean }
  export interface PresetPatch { look?: Look; presets: PresetState }
  export const MAX_USER_PRESETS = 50
  export const CLASSIC_PRESET_ID = 'builtin:classic'
  export const BUILTIN_PRESETS: readonly Preset[]
  export function validatePresetState(input: unknown): PresetState  // drops bad entries, dedupes ids/names, caps at 50, nulls a dangling activeId
  export function allPresets(state: PresetState): Preset[]            // built-ins first, then user order
  export function findPreset(state: PresetState, id: string | null): Preset | null
  export function isLookModified(look: Look, state: PresetState): boolean  // true when activeId is null
  export function uniquePresetName(name: string, user: UserPreset[], exceptId?: string): string
  export function newPresetId(): string                                // 'user:' + 8 chars from globalThis.crypto.randomUUID()
  export function selectPreset(state: PresetState, id: string): PresetPatch | null
  export function saveActivePreset(look: Look, state: PresetState): PresetPatch | null  // null for built-in or null activeId
  export function saveAsPreset(look: Look, state: PresetState, name: string, id: string): PresetPatch | null  // null when full
  export function renamePreset(state: PresetState, id: string, name: string): PresetPatch | null
  export function duplicatePreset(state: PresetState, id: string, newId: string): PresetPatch | null  // name "<name> copy", not selected
  export function deletePreset(state: PresetState, id: string): PresetPatch | null  // active one → activeId null, look untouched
  export function revertLook(state: PresetState): PresetPatch | null
  export function nextPresetId(state: PresetState): string             // cycles allPresets order, wraps; from null → classic
  ```

Built-in presets (ids, names and overrides on top of `DEFAULT_LOOK`):

| id | name | overrides |
|---|---|---|
| `builtin:classic` | Classic | none |
| `builtin:minimal` | Minimal | bars `{barCount: 96, barWidth: 0.5, barSpacing: 1, roundedBars: false, reflection: false}`; effects `{glow: false, particles: false, showWaveform: false, beatZoom: 0}`; colors `{mode: 'cyanPurple', backgroundIntensity: 0}`; overlay `{showNextTrack: false, uiScale: 0.9}` |
| `builtin:ember` | Ember | bars `{barCount: 48, height: 0.8}`; colors `{mode: 'fire', backgroundIntensity: 0.35}`; effects `{glowStrength: 0.85, particleAmount: 1.6, beatZoom: 0.12}`; motion `{decay: 0.3}` |
| `builtin:tide` | Tide | bars `{mirror: true}`; colors `{mode: 'ocean', backgroundIntensity: 0.25}`; effects `{particleAmount: 0.5, beatZoom: 0.03}`; motion `{smoothing: 0.8, decay: 0.1}`; overlay `{font: 'rounded'}` |
| `builtin:cover` | Cover | colors `{mode: 'albumArt', backgroundIntensity: 0.4}`; overlay `{trackInfoPosition: 'center', font: 'rounded', uiScale: 1.25}`; lyrics `{fontSize: 34}` |

- [ ] **Step 1: Write failing tests:**
  - `Classic equals DEFAULT_LOOK` and every built-in passes `validateLook` unchanged (`toEqual(validateLook(p.look))`).
  - `selectPreset` returns a clone of the preset's look (mutating it doesn't change `BUILTIN_PRESETS`) and the new activeId; an unknown id → `null`.
  - `isLookModified`: false right after select; true after editing `bars.barCount`; true when `activeId` is null.
  - `saveActivePreset` on a built-in → `null`; on a user preset → that preset's look replaced, order unchanged.
  - `saveAsPreset` with name `'  Night  '` when "Night" exists → name `'Night 2'`, becomes active; returns `null` at 50 presets.
  - `renamePreset` with a blank name → `null`; renaming to its own current name keeps it (uses `exceptId`).
  - `deletePreset` of the active preset → `activeId: null`, no `look` in the patch; deleting a built-in → `null`.
  - `validatePresetState` drops entries without a string id/name, dedupes duplicate ids (first wins), caps at 50, keeps `'builtin:ember'` as activeId, and turns `'user:gone'` into `null`.
  - `nextPresetId` walks classic → minimal → … → last user preset → classic.
- [ ] **Step 2: Run** `npx vitest run tests/unit/presets.test.ts` → FAIL.
- [ ] **Step 3: Implement** `src/shared/presets.ts`. Build each built-in's look as `validateLook(deepMerge(DEFAULT_LOOK, overrides))` so the values are always valid.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(look): add built-in and user presets`.

---

### Task 3: Settings schema v4, migration and consumer paths

**Files:**
- Modify: `src/shared/settings.ts`, `src/main/settingsStore.ts`, `src/main/lyricsService.ts`, and every reader of a moved field (find them with `npm run typecheck`): `src/renderer/src/store/wiring.ts`, `src/renderer/src/audio/types.ts`, `src/renderer/src/audio/AudioEngine.ts`, `src/renderer/src/visualizer/ModeCanvas.tsx`, `src/renderer/src/visualizer/theme.ts`, `src/renderer/src/utils/theme.ts`, `src/renderer/src/modes/visualizer/*`, `src/renderer/src/components/Lyrics.tsx`, `src/renderer/src/App.tsx`, the current settings tabs, `FirstRunDialog.tsx`
- Test: `tests/unit/settings.test.ts`, `tests/unit/regressions.test.ts`, `tests/unit/theme-ui.test.ts`, `tests/unit/engine.test.ts` (update fixtures to the new paths)

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  ```ts
  export interface Settings {
    version: 4
    general: GeneralSettings   // minus autoHideUi; plus fpsLimit: FpsLimit (from visualizer)
    audio: AudioSettings       // engine, deviceId, sensitivity, fftSize, minDb, maxDb
    shortcuts: ShortcutSettings // plus cyclePreset (default 'P')
    spotify: SpotifySettings   // { lyricsOffsetMs: number } (-10000..10000, from lyrics.offsetMs)
    look: Look
    presets: PresetState
  }
  export type ColorSettings = LookColors        // alias kept for theme code
  export interface ValidateOptions { isUpgrade?: boolean }
  export function validateSettings(input: unknown, base?: Settings, opts?: ValidateOptions): Settings
  export const MY_SETUP_NAME = 'My setup'
  ```
  `VisualizerSettings`, `ColorSettings` (as its own interface) and `LyricsSettings` are removed. `AudioEngineOptions` becomes `{ audio: AudioSettings; motion: LookMotion; barCount: number }`; any other `visualizer` field the engine reads moves to its Look equivalent.
  `DEFAULT_SETTINGS.look = DEFAULT_LOOK` and `DEFAULT_SETTINGS.presets = { activeId: CLASSIC_PRESET_ID, user: [] }`.

Migration rules (`src` = raw input; runs when `typeof src.version !== 'number' || src.version < 4`):
- `look` = `validateLook` of a Look built from `visualizer.*` (bars/effects/overlay fields), `colors.{mode, backgroundIntensity, glowStrength→effects}`, `customStops = [colors.primary, colors.secondary]`, `audio.{smoothing, decay, peakHold, peakHoldMs}` → motion, `general.autoHideUi`, `visualizer.{showFps, showAlbumArt}`, `spotify.showNextTrack` → overlay, `lyrics.{enabled, fontSize, lineGap, opacity, showContext}` → lyrics. Keep the existing legacy rules (`backgroundIntensity` 0.55 → 0, the DJ-mode mapping).
- `general.fpsLimit` ← `visualizer.fpsLimit`; `spotify.lyricsOffsetMs` ← `lyrics.offsetMs`.
- With `opts.isUpgrade`: `presets = { activeId: id, user: [{ id, name: 'My setup', look }] }` with a fresh `newPresetId()`. Without it: `{ activeId: 'builtin:classic', user: [] }`.
- v4 input: `look = validateLook(src.look, base.look)`, `presets = validatePresetState(src.presets)`.

`mergeSettings`: `general`/`audio`/`shortcuts`/`spotify` stay shallow; `look` merges per sub-section (`{...cur.look.bars, ...patch.look.bars}` etc.); in `presets`, `activeId` is replaced when the key is present (null included) and `user` is replaced wholesale when it's an array.

`settingsStore.load()`: pass `{ isUpgrade: true }` when the file existed. `reset()`: keep `presets.user`, set `look = DEFAULT_LOOK` and `activeId = CLASSIC_PRESET_ID`, keep `firstRunCompleted`.

`lyricsService.ts`: `spotify.showNextTrack` → `look.overlay.showNextTrack`; `lyrics.enabled` → `look.lyrics.enabled`. The change-detection comparisons at lines 73–78 use the new paths, so switching presets starts or stops fetching.

The theme uses `customStops` for `'custom'`, and the UI accent in Custom mode is `customStops[0]`, where it used to be `primary`.

- [ ] **Step 1: Write failing tests** in `tests/unit/settings.test.ts` (rewrite tests that assert old paths to the new ones; keep their intent):
  - `migrates a tuned v3 profile into an active, unmodified "My setup"`: a v3 object with `visualizer.barCount 100, mirror true, fpsLimit 120`, `colors {mode:'custom', primary:'#112233', secondary:'#445566', glowStrength:0.3}`, `audio.decay 0.5`, `general.autoHideUi false`, `spotify.showNextTrack false`, `lyrics {enabled:false, offsetMs:400, fontSize:40}` with `{isUpgrade:true}` → `look.bars.barCount 100`, `look.bars.mirror true`, `look.colors.customStops ['#112233','#445566']`, `look.effects.glowStrength 0.3`, `look.motion.decay 0.5`, `look.overlay.autoHideUi false`, `look.overlay.showNextTrack false`, `look.lyrics.enabled false`, `look.lyrics.fontSize 40`, `general.fpsLimit 120`, `spotify.lyricsOffsetMs 400`; `presets.user` has one entry named `'My setup'` whose look equals `look`; `presets.activeId` is its id; `isLookModified(s.look, s.presets) === false`; result has no `visualizer`/`colors`/`lyrics` keys.
  - `fresh profile starts on Classic`: `validateSettings({})` → `activeId 'builtin:classic'`, `user []`.
  - `does not re-migrate v4 files`: `validateSettings(JSON.parse(JSON.stringify(migrated)), DEFAULT_SETTINGS, {isUpgrade:true})` → `presets.user.length === 1`, same id.
  - `drops a dangling activeId but keeps the look`: a v4 object with `activeId 'user:gone'` and `look.bars.barCount 30` → `activeId null`, `barCount 30`.
  - `mergeSettings merges look sub-sections and replaces preset arrays`: a patch `{look:{bars:{barCount:20}}}` keeps `look.bars.mirror` and `look.colors`; a patch `{presets:{user:[]}}` empties the list; `{presets:{activeId:null}}` sets null.
  - `new shortcut cyclePreset defaults to P`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/settings.test.ts` → FAIL.
- [ ] **Step 3: Implement the schema, migration and merge** in `src/shared/settings.ts`, plus `load()`/`reset()` in `src/main/settingsStore.ts`.
- [ ] **Step 4: Run** `npm run typecheck`, then fix every reported reader by switching it to the new path. Only change paths, not behaviour. Settings tabs that show moved fields can write to the new paths for now; Task 8 replaces them.
- [ ] **Step 5: Run** `npm run typecheck && npm run test:unit` → all green.
- [ ] **Step 6: Commit** `feat(settings): schema v4 with look and presets, migrate v3 profiles`.

---

### Task 4: Rendering uses the new Look values

**Files:**
- Create: `src/renderer/src/modes/visualizer/layout.ts`
- Modify: `src/renderer/src/modes/visualizer/VisualizerRenderer.ts`, `src/renderer/src/audio/AudioEngine.ts:61,450`, `src/renderer/src/visualizer/theme.ts`
- Test: `tests/unit/layout.test.ts`, `tests/unit/theme-ui.test.ts`, `tests/unit/engine.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface BarLayout { inset: number; slot: number; barW: number; pad: number; capH: number; baseY: number; maxBarH: number; top: number; reflH: number }
  export const TOP_CLEARANCE = 64
  export function computeBarLayout(w: number, h: number, bars: LookBars, beatZoom: number): BarLayout
  ```
  This is the existing layout math from `VisualizerRenderer.ts:247-268`, moved out unchanged except that `BAR_AREA` → `bars.height` and `MAX_ZOOM` → `1 + beatZoom`. The renderer's cache invalidation also watches `height` and `beatZoom`.

Renderer: `this.zoom = 1 + beatZoom * Math.pow(bass, 1.3) * idleFade`. Spawned particles per event × `particleAmount` (rounded; 0 spawns none), particle size × `particleSize`, `PARTICLE_CAPACITY` 480. Engine: the per-frame peak fall uses `motion.peakFallSpeed`, replacing `BAR_PEAK_FALL_PER_S`.

- [ ] **Step 1: Write failing tests:**
  - `layout.test.ts › keeps the zoomed tallest bar below the title bar`: for `(w,h)` in `[1280×720, 1920×1080, 800×480]`, `reflection` true/false, `height` in `[0.3, 0.85]`, `beatZoom` in `[0, 0.15]`: `l.baseY - (l.maxBarH + l.capH) * (1 + beatZoom) >= Math.max(TOP_CLEARANCE, Math.round(h*0.08))`.
  - `› height changes the bar height`: at 1280×720 and 1920×1080 (reflection true), `maxBarH` for height 0.6 > for 0.4.
  - `› Classic matches the previous constants`: at 1920×1080 with `DEFAULT_LOOK.bars` and `0.06`, `maxBarH === Math.min(Math.round(1080*0.7), fit)`. Compute the expected value once from the current code before the move and paste the number in.
  - `theme-ui.test.ts › custom mode uses all custom stops`: `resolveThemeImmediate({mode:'custom', customStops:['#FF0000','#00FF00','#0000FF'], backgroundIntensity:0}).stops` has length 3 and its first stop is `#FF0000` (match how `stops` is shaped today).
  - `engine.test.ts › peakFallSpeed controls how fast peak markers fall`: after one loud frame, then silence for 0.5 s, the peak with `peakFallSpeed 4` is lower than with `0.2` (use `peakHoldMs: 0`).
- [ ] **Step 2: Run** these tests → FAIL.
- [ ] **Step 3: Implement** the layout extraction, renderer, engine and theme changes.
- [ ] **Step 4: Run** `npm run typecheck && npm run test:unit` → PASS.
- [ ] **Step 5: Commit** `feat(visualizer): bar height, beat zoom, particles, peak fall and custom stops from the Look`.

---

### Task 5: Overlay options

**Files:**
- Modify: `src/renderer/src/modes/visualizer/VisualizerMode.tsx`, `VisualizerOverlay.tsx`, `src/renderer/src/components/Lyrics.tsx`, `src/renderer/src/styles/shell.css` (or wherever `.viz-track`, the Up next card, `.viz-fps` and `.lyrics` are styled)
- Create: `src/renderer/src/modes/visualizer/overlayStyle.ts`
- Test: `tests/unit/overlayStyle.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const OVERLAY_FONTS: Record<OverlayFont, string>   // CSS font-family values
  export function overlayCssVars(o: LookOverlay): Record<'--overlay-font' | '--overlay-scale', string>
  export function upNextSide(pos: TrackInfoPosition): 'left' | 'right'  // 'right' only moves it to 'left'
  ```
  Font stacks:
  - `default`: `var(--font)`
  - `rounded`: `ui-rounded, "SF Pro Rounded", "Nunito", "Quicksand", var(--font)`
  - `serif`: `ui-serif, Georgia, "Noto Serif", "DejaVu Serif", serif`
  - `mono`: `var(--font-mono)`

The `.viz` root gets these vars. Overlay and lyrics font sizes become `calc(<current size> * var(--overlay-scale))` and use `font-family: var(--overlay-font)`. Nothing outside `.viz` changes. The track info box gets a `viz-track--left|center|right` class and is hidden when `showTrackInfo` is false. The `--lyrics-height` computation in `VisualizerMode.tsx` multiplies by `uiScale`. `showFps` and `showAlbumArt` are read from `look.overlay`, and `App.tsx` auto-hide reads `look.overlay.autoHideUi`.

- [ ] **Step 1: Write failing tests**: `overlayCssVars({...DEFAULT_LOOK.overlay, font:'serif', uiScale:1.25})` → `{'--overlay-font': OVERLAY_FONTS.serif, '--overlay-scale': '1.25'}`; `upNextSide('right') === 'left'`, `upNextSide('center') === 'right'`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the module, components and CSS.
- [ ] **Step 4: Run** `npm run typecheck && npm run test:unit` → PASS.
- [ ] **Step 5: Manual check**: run `npm run dev` and confirm with scale 1.4 + center that track info stays inside the window and doesn't overlap Up next.
- [ ] **Step 6: Commit** `feat(overlay): track info position, font and scale`.

---

### Task 6: Renderer preset actions and deep patch merging

**Files:**
- Modify: `src/renderer/src/store/settingsStore.ts`
- Create: `src/renderer/src/store/presetActions.ts`
- Test: `tests/unit/settingsPatch.test.ts`

**Interfaces:**
- Consumes: Task 2 pure functions.
- Produces:
  ```ts
  // settingsStore.ts
  export function mergePatch(a: DeepPartial<Settings>, b: DeepPartial<Settings>): DeepPartial<Settings> // recursive; arrays & primitives from b replace
  // presetActions.ts — each applies its PresetPatch via useSettingsStore.getState().update and returns whether anything changed
  export function applySelectPreset(id: string): boolean
  export function applySavePreset(): boolean
  export function applySaveAsPreset(name: string): boolean
  export function applyRenamePreset(id: string, name: string): boolean
  export function applyDuplicatePreset(id: string): boolean
  export function applyDeletePreset(id: string): boolean
  export function applyRevertLook(): boolean
  export function applyImportedLook(name: string, look: Look): boolean   // saveAs + select
  ```
  `withLocalPatches` and the optimistic `update` use the recursive `mergePatch`.

- [ ] **Step 1: Write failing tests** for `mergePatch`: `{look:{bars:{barCount:10}}}` + `{look:{bars:{mirror:true}}}` → both kept; `{look:{colors:{customStops:['#111111','#222222','#333333']}}}` + `{look:{colors:{customStops:['#444444','#555555']}}}` → the second array exactly; `{presets:{activeId:'a'}}` + `{presets:{activeId:null}}` → `null`; `{look:{bars:{barCount:10}}}` + `{look: fullLook}` → `fullLook.bars.barCount` (a full look from a select overrides an older in-flight slider edit).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `mergePatch` and `presetActions.ts`.
- [ ] **Step 4: Run** `npm run typecheck && npm run test:unit` → PASS.
- [ ] **Step 5: Commit** `feat(presets): renderer preset actions`.

---

### Task 7: Import / export IPC

**Files:**
- Modify: `src/shared/ipc.ts`, `src/main/ipc.ts`, `src/preload/index.ts`, `src/preload/api.d.ts`
- Create: `src/main/lookFiles.ts`
- Test: `tests/unit/lookFiles.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // channels
  IPC.lookExport = 'look:export'; IPC.lookImport = 'look:import'
  export type LookFileResult = { ok: true } | { ok: false; canceled: true } | { ok: false; canceled?: false; error: string }
  export type LookImportResult = { ok: true; name: string; look: Look } | { ok: false; canceled: true } | { ok: false; canceled?: false; error: string }
  // preload: window.vibedeck.look.export(name: string, look: Look): Promise<LookFileResult>; window.vibedeck.look.import(): Promise<LookImportResult>
  // main/lookFiles.ts (testable without dialogs):
  export async function writeLookFile(path: string, name: string, look: Look): Promise<void>
  export async function readLookFile(path: string): Promise<LookImportResult>  // stat size > LOOK_FILE_MAX_BYTES → error before reading
  ```
  Dialogs (in `ipc.ts`): save default name `<name>.vibesync-look.json`, filter `{ name: 'VibeSync look', extensions: ['json'] }`, parent = the sender's window. Error strings: `'That file is not a VibeSync look.'` and `'That file is too large to be a VibeSync look.'`. The look sent to export is re-validated in main before writing.

- [ ] **Step 1: Write failing tests** using a tmp dir: write then read round-trips name and look; a 300 KB file → `{ok:false, error:'That file is too large to be a VibeSync look.'}`; `'{}'` → `{ok:false, error:'That file is not a VibeSync look.'}`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the channels, handlers, `lookFiles.ts` and preload API.
- [ ] **Step 4: Run** `npm run typecheck && npm run test:unit` → PASS.
- [ ] **Step 5: Commit** `feat(presets): import and export look files`.

---

### Task 8: Settings panel reorganization

**Files:**
- Modify: `src/renderer/src/settings/SettingsPanel.tsx`, `src/renderer/src/store/uiStore.ts` (`SettingsTab`, `SETTINGS_TABS = ['look','general','audio','spotify','shortcuts','about']`, default tab `'look'`), `tabs/GeneralTab.tsx`, `tabs/AudioTab.tsx`, `tabs/SpotifyTab.tsx`, `src/renderer/src/styles/settings.css`
- Create: `src/renderer/src/settings/tabs/LookTab.tsx`, `src/renderer/src/settings/look/PresetBar.tsx`, `src/renderer/src/settings/look/BarsSection.tsx`, `ColorsSection.tsx`, `EffectsSection.tsx`, `MotionSection.tsx`, `OverlaySection.tsx`, `LyricsSection.tsx`
- Delete: `tabs/VisualizerTab.tsx`, `tabs/ColorsTab.tsx`, `settings/LyricsSettings.tsx` (their controls move into the sections; keep their `data-testid`s)

Contents, per the spec's layout:
- **Look tab:** `PresetBar` pinned at the top. Below it a `SegmentedControl` (Bars · Colors · Effects · Motion · Overlay · Lyrics) switching one section at a time; remember the last section in `uiStore` as `lookSection`.
- **PresetBar:**
  - `Select` of `allPresets` grouped Built-in / Yours (`data-testid="preset-select"`), with a "• modified" chip when `isLookModified`.
  - `Save` (`preset-save`), hidden for built-ins and null.
  - `Save as…` (`preset-save-as`) opens an inline name field (`preset-name-input`, Enter confirms, Escape cancels).
  - `⋯` menu (`preset-menu`): Rename / Duplicate / Delete for user presets, Revert changes, Export…, Import…. Delete confirms inline, following the GeneralTab `confirm` pattern.
  - Selecting another preset while modified shows an inline confirm with Save / Discard / Cancel (Save is "Save as…" for built-ins).
  - Import/export errors push an error toast; a successful import pushes "Imported *name*".
  - Hide "Save as" and "Duplicate" at 50 presets and say why.
- **Bars:** count, width, spacing, height (`setting-barHeight`), rounded, mirror, reflection.
- **Colors:** the existing preview and palette grid. Custom shows 2–5 `ColorInput`s with add (`custom-stop-add`, max 5) and remove (min 2). Background intensity.
- **Effects:** glow + strength, waveform, particles + amount + size (disabled when particles are off), beat zoom (shown as %).
- **Motion:** smoothing, decay, peak hold + time + fall speed.
- **Overlay:** show track info, position (SegmentedControl), Up next (`spotify-show-next`), album art, FPS counter (`setting-showFps`), auto-hide (`setting-autoHideUi`), font (Select), size (`setting-uiScale`).
- **Lyrics:** show lyrics (`lyrics-enabled`), size, line spacing, opacity, previous/next line.
- **General:** Startup · Window (always on top, keep awake, close behaviour) · Rendering (hardware acceleration, FPS limit `setting-fpsLimit-*`) · Updates · Danger zone. The reset text becomes "Restores app settings and the Classic look. Your saved presets are kept."
- **Audio:** Capture · Source · Level (sensitivity, FFT size, floor/ceiling).
- **Spotify:** the description, bridge setup/status, and the lyrics sync offset (writes `spotify.lyricsOffsetMs`).

- [ ] **Step 1: Implement** the tab structure and sections.
- [ ] **Step 2: Run** `npm run typecheck && npm run test:unit && npm run build` → green.
- [ ] **Step 3: Manual check** with `npm run dev`: every control visibly changes the visualizer; Save as → edit → "modified" shows → switching asks → Discard restores; export then import round-trips; the panel scrolls with the preset bar pinned.
- [ ] **Step 4: Commit** `feat(settings): Look tab with presets and reorganized settings`.

---

### Task 9: Cycle-preset shortcut

**Files:**
- Modify: `src/renderer/src/App.tsx`, `src/renderer/src/settings/tabs/ShortcutsTab.tsx`
- Test: `tests/unit/presets.test.ts` (covered by `nextPresetId`); e2e in Task 10

When `P` is pressed:
- If `isLookModified`: push the toast `Unsaved changes to <name> — save or revert in Settings` (with no active preset: `Unsaved look — save it in Settings`), and don't switch.
- Otherwise: `applySelectPreset(nextPresetId(presets))` and toast the preset's name, the same way `cycleColorMode` toasts today.
- `C` keeps cycling `look.colors.mode`.

The Shortcuts list gets `{ key: 'cyclePreset', label: 'Next preset', description: 'Switch to the next look preset.' }`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck && npm run test:unit` → PASS.
- [ ] **Step 3: Commit** `feat(shortcuts): cycle presets with P`.

---

### Task 10: End-to-end tests and docs

**Files:**
- Modify: `tests/e2e/app.spec.ts`, `docs/TESTING.md`, `docs/ARCHITECTURE.md` (settings section, if it describes the schema), `README.md` (Features: "Look presets: built-in styles, your own, shareable as files"; Connect Spotify step 3 path is still Settings › Spotify)

- [ ] **Step 1: Update e2e:**
  - `settings panel opens, switches tabs and closes` iterates the 6 new tabs.
  - `bar count, FPS counter and last mode persist across a restart` uses the Look tab (Bars section for `setting-barCount`, Overlay for `setting-showFps`).
  - New test `a saved preset persists and stays selected across a restart`: open Look → Save as "E2E" → change bar count → expect the "modified" chip → Save → restart → `preset-select` shows "E2E" with no modified chip and the bar count is kept.
  - New test `P cycles presets`: press `P` → `preset-select` value changes from Classic to Minimal (open settings to read it).
- [ ] **Step 2: Run** `npm run build && npm run test:e2e` → PASS.
- [ ] **Step 3: Update docs**: in TESTING.md's "UI test IDs", the moved IDs (`lyrics-enabled` and `spotify-show-next` are now in Look › Lyrics / Overlay) and the new `preset-*` IDs; README feature line.
- [ ] **Step 4: Run** `npm run typecheck && npm run test:unit && npm run build` once more → green.
- [ ] **Step 5: Commit** `test(e2e): presets and new settings layout; docs`.
