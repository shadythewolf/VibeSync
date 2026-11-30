import type { ReactElement } from 'react'
import { SETTINGS_LIMITS } from '@shared/settings'
import { Slider } from '@renderer/components/ui/Slider'
import { useLyricsStore } from '@renderer/components/Lyrics'
import { useSettingsStore } from '@renderer/store/settingsStore'
import { useSpotifyQueueStore } from '@renderer/store/spotifyQueueStore'
import { BridgeSetupControl, useBridgeSetup } from '../BridgeSetup'
import { SettingRow, SettingSlot, SettingsGroup } from '../SettingRow'

export function SpotifyTab(): ReactElement {
  const offsetMs = useSettingsStore((s) => s.settings.spotify.lyricsOffsetMs)
  const update = useSettingsStore((s) => s.update)
  const state = useLyricsStore((s) => s.state)
  const queueError = useSpotifyQueueStore((s) => s.state.error)
  const setup = useBridgeSetup()
  const L = SETTINGS_LIMITS.lyricsOffsetMs
  const status =
    (state.bridgeConnected ? (state.bridgeNeedsUpdate ? 'Connected / Update bridge' : 'Connected') : 'Waiting for Spotify') +
    (state.source ? ` / ${state.source === 'spotify' ? 'Spotify' : 'LRCLIB'}` : '') +
    (state.status === 'unavailable' ? ' / No synchronized lyrics' : '')
  return (
    <>
      <SettingsGroup
        title="Spotify bridge"
        description="The VibeSync bridge supplies song details, all artists, album artwork, playback time, Up next and lyrics from Spotify Desktop. Install it with Spicetify; it connects automatically. What is shown is set under Look › Overlay and Look › Lyrics."
      >
        <SettingRow label="Bridge setup" description={setup.description} data-testid="bridge-setup">
          <BridgeSetupControl setup={setup} />
        </SettingRow>
        <SettingRow label="Status" description={queueError || state.error || 'Connection stays on 127.0.0.1:43821.'}>
          <span data-testid="lyrics-bridge-status">{status}</span>
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title="Lyrics timing">
        <SettingSlot>
          <Slider
            label="Sync offset"
            value={offsetMs}
            min={L.min}
            max={L.max}
            step={L.step}
            format={(v) => `${v > 0 ? '+' : ''}${v} ms`}
            description="Positive values show lyrics earlier; negative values show them later. Pause and seeks follow the progress bar."
            onChange={(lyricsOffsetMs) => update({ spotify: { lyricsOffsetMs } })}
            data-testid="setting-lyricsOffset"
          />
        </SettingSlot>
      </SettingsGroup>
    </>
  )
}

export default SpotifyTab
