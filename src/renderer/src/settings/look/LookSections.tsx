/**
 * Look sections (Bars, Effects, Motion, Overlay, Lyrics). Colors lives in ColorsSection.
 * Every control writes `look.<section>.<key>` through the settings store.
 */
import type { ReactElement } from 'react'
import {
  LOOK_LIMITS,
  OVERLAY_FONT_IDS,
  OVERLAY_FONT_LABELS,
  type Look,
  type OverlayFont,
  type TrackInfoPosition
} from '@shared/look'
import { SegmentedControl } from '@renderer/components/ui/SegmentedControl'
import { Select } from '@renderer/components/ui/Select'
import { Slider } from '@renderer/components/ui/Slider'
import { Toggle } from '@renderer/components/ui/Toggle'
import { useSettingsStore } from '@renderer/store/settingsStore'
import { formatPercent } from '@renderer/utils/format'
import { SettingRow, SettingSlot, SettingsGroup } from '../SettingRow'

type Section = Exclude<keyof Look, 'colors'>
type Limit = keyof typeof LOOK_LIMITS

function useLook(): [Look, <S extends Section>(section: S, patch: Partial<Look[S]>) => void] {
  const look = useSettingsStore((s) => s.settings.look)
  const update = useSettingsStore((s) => s.update)
  return [look, (section, patch) => update({ look: { [section]: patch } })]
}

interface SliderSpec<S extends Section> {
  section: S
  field: keyof Look[S] & string
  limit: Limit
  label: string
  description?: string
  format?: (v: number) => string
  round?: boolean
  disabled?: boolean
  testId?: string
}

function LookSlider<S extends Section>(p: SliderSpec<S>): ReactElement {
  const [look, set] = useLook()
  const L = LOOK_LIMITS[p.limit]
  return (
    <SettingSlot>
      <Slider
        label={p.label}
        value={look[p.section][p.field] as number}
        min={L.min}
        max={L.max}
        step={L.step}
        format={p.format}
        disabled={p.disabled}
        description={p.description}
        onChange={(v) => set(p.section, { [p.field]: p.round ? Math.round(v) : v } as Partial<Look[S]>)}
        data-testid={p.testId ?? `setting-${p.field}`}
      />
    </SettingSlot>
  )
}

interface ToggleSpec<S extends Section> {
  section: S
  field: keyof Look[S] & string
  label: string
  description?: string
  testId?: string
}

function LookToggle<S extends Section>(p: ToggleSpec<S>): ReactElement {
  const [look, set] = useLook()
  const id = `look-${p.section}-${p.field}`
  return (
    <SettingRow label={p.label} description={p.description} htmlFor={id}>
      <Toggle
        id={id}
        checked={look[p.section][p.field] as boolean}
        onChange={(v) => set(p.section, { [p.field]: v } as Partial<Look[S]>)}
        data-testid={p.testId ?? `setting-${p.field}`}
      />
    </SettingRow>
  )
}

const px = (v: number): string => `${Math.round(v)} px`
const times = (v: number): string => `${v.toFixed(2).replace(/\.?0+$/, '')}×`

export function BarsSection(): ReactElement {
  return (
    <>
      <SettingsGroup title="Spectrum">
        <LookSlider section="bars" field="barCount" limit="barCount" label="Bar count" round description="Log-spaced bands from 20 Hz to 20 kHz." />
        <LookSlider section="bars" field="barWidth" limit="barWidth" label="Bar width" format={formatPercent} description="How much of each slot the bar fills." />
        <LookSlider section="bars" field="barSpacing" limit="barSpacing" label="Bar spacing" round format={px} />
        <LookSlider
          section="bars"
          field="height"
          limit="height"
          label="Bar height"
          format={formatPercent}
          description="Tallest bar as a share of the window. Bars always stay clear of the title bar."
          testId="setting-barHeight"
        />
        <LookSlider
          section="bars"
          field="position"
          limit="position"
          label="Position"
          format={formatPercent}
          description="Where the bars stand, from the top of the window. Lower values move the spectrum up."
          testId="setting-barPosition"
        />
      </SettingsGroup>
      <SettingsGroup title="Shape">
        <LookToggle section="bars" field="roundedBars" label="Rounded bars" description="Soft capsule caps instead of flat tops." />
        <LookToggle section="bars" field="mirror" label="Mirror" description="Mirror the spectrum around the centre." />
        <LookToggle section="bars" field="reflection" label="Reflection" description="Mirrored fade-out below the spectrum." />
      </SettingsGroup>
    </>
  )
}

export function EffectsSection(): ReactElement {
  const [look] = useLook()
  return (
    <>
      <SettingsGroup title="Glow">
        <LookToggle section="effects" field="glow" label="Glow" description="Neon bloom around bars and accents." />
        <LookSlider section="effects" field="glowStrength" limit="glowStrength" label="Glow strength" format={formatPercent} />
      </SettingsGroup>
      <SettingsGroup title="Particles">
        <LookToggle section="effects" field="particles" label="Particles" description="Beat-driven particle bursts." />
        <LookSlider section="effects" field="particleAmount" limit="particleAmount" label="Amount" format={times} disabled={!look.effects.particles} />
        <LookSlider section="effects" field="particleSize" limit="particleSize" label="Size" format={times} disabled={!look.effects.particles} />
      </SettingsGroup>
      <SettingsGroup title="Beat">
        <LookSlider
          section="effects"
          field="beatZoom"
          limit="beatZoom"
          label="Beat pulse"
          format={(v) => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`}
          description="How far the bars zoom on bass hits. 0% turns the pulse off."
        />
        <LookToggle section="effects" field="showWaveform" label="Waveform" description="Oscilloscope trace of the live signal." />
      </SettingsGroup>
    </>
  )
}

export function MotionSection(): ReactElement {
  const [look] = useLook()
  return (
    <>
      <SettingsGroup title="Bars">
        <LookSlider section="motion" field="smoothing" limit="smoothing" label="Smoothing" format={formatPercent} description="Higher values make bars rise more calmly." />
        <LookSlider section="motion" field="decay" limit="decay" label="Decay" format={formatPercent} description="How fast bars fall when the music gets quieter." />
      </SettingsGroup>
      <SettingsGroup title="Peak markers">
        <LookToggle section="motion" field="peakHold" label="Peak markers" description="Show a marker at each bar's recent maximum." />
        <LookSlider section="motion" field="peakHoldMs" limit="peakHoldMs" label="Hold time" round format={(v) => `${Math.round(v)} ms`} disabled={!look.motion.peakHold} />
        <LookSlider section="motion" field="peakFallSpeed" limit="peakFallSpeed" label="Fall speed" format={times} disabled={!look.motion.peakHold} />
      </SettingsGroup>
    </>
  )
}

const POSITION_OPTIONS: { value: TrackInfoPosition; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' }
]
const FONT_OPTIONS = OVERLAY_FONT_IDS.map((f) => ({ value: f, label: OVERLAY_FONT_LABELS[f] }))

export function OverlaySection(): ReactElement {
  const [look, set] = useLook()
  const o = look.overlay
  return (
    <>
      <SettingsGroup title="Song">
        <LookToggle section="overlay" field="showTrackInfo" label="Song details" description="Title, artists and album along the bottom." />
        <SettingRow label="Position" stack disabled={!o.showTrackInfo}>
          <SegmentedControl<TrackInfoPosition>
            label="Song details position"
            value={o.trackInfoPosition}
            options={POSITION_OPTIONS.map((p) => ({ ...p, 'data-testid': `setting-trackInfoPosition-${p.value}` }))}
            onChange={(trackInfoPosition) => set('overlay', { trackInfoPosition })}
            disabled={!o.showTrackInfo}
            block
          />
        </SettingRow>
        <LookToggle section="overlay" field="showAlbumArt" label="Album art" description="Cover next to the song details when available." />
        <LookToggle
          section="overlay"
          field="showNextTrack"
          label="Up next"
          description="The next song from Spotify's queue. Turning it off also stops fetching the queue."
          testId="spotify-show-next"
        />
      </SettingsGroup>
      <SettingsGroup title="Text">
        <SettingRow label="Font" stack>
          <Select<OverlayFont> aria-label="Overlay font" value={o.font} options={FONT_OPTIONS} onChange={(font) => set('overlay', { font })} block data-testid="setting-overlayFont" />
        </SettingRow>
        <LookSlider section="overlay" field="uiScale" limit="uiScale" label="Size" format={formatPercent} description="Scales song details, Up next, the FPS counter and lyrics." />
      </SettingsGroup>
      <SettingsGroup title="Behaviour">
        <LookToggle section="overlay" field="autoHideUi" label="Auto-hide overlay" description="Fade the title bar and song details after a few idle seconds." />
        <LookToggle section="overlay" field="showFps" label="FPS counter" description="A small frame-rate counter in the corner." />
      </SettingsGroup>
    </>
  )
}

export function LyricsSection(): ReactElement {
  const [look] = useLook()
  const off = !look.lyrics.enabled
  return (
    <SettingsGroup title="Synchronized lyrics" description="From Spotify through the bridge, with LRCLIB as fallback. The sync offset is under Settings › Spotify.">
      <LookToggle
        section="lyrics"
        field="enabled"
        label="Show lyrics"
        description="Centered below the visualizer. Turning them off also stops fetching lyrics."
        testId="lyrics-enabled"
      />
      <LookSlider section="lyrics" field="fontSize" limit="lyricsFontSize" label="Size" round format={px} disabled={off} testId="setting-lyricsFontSize" />
      <LookSlider section="lyrics" field="lineGap" limit="lyricsLineGap" label="Line spacing" round format={px} disabled={off} testId="setting-lyricsLineGap" />
      <LookSlider section="lyrics" field="opacity" limit="lyricsOpacity" label="Opacity" format={formatPercent} disabled={off} testId="setting-lyricsOpacity" />
      <LookToggle section="lyrics" field="showContext" label="Previous and next line" description="Dimmed lines around the current one." testId="setting-lyricsContext" />
    </SettingsGroup>
  )
}
