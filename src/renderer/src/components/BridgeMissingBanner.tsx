/**
 * Banner shown when Spotify is running but the Spicetify bridge stays away, which
 * almost always means a Spotify update removed Spicetify's changes. "Repair bridge"
 * runs the same install as Settings › Spotify (it falls back to `spicetify backup apply`).
 * When VibeSync is in the background, a system notification is sent once per launch.
 */
import { useEffect, useState, type ReactElement } from 'react'
import { useAudioStatusStore } from '@renderer/store/audioStatusStore'
import { useTrackStore } from '@renderer/store/trackStore'
import { useUiStore } from '@renderer/store/uiStore'
import { useUpdateStore } from '@renderer/store/updateStore'
import { errorMessage, getApi } from '@renderer/utils/api'
import { BRIDGE_MISSING_GRACE_MS, SPOTIFY_PROCESS_POLL_MS, bridgeWasInstalled, spotifyWithoutBridge } from '@renderer/utils/bridgeMissing'
import { useLyricsStore } from './Lyrics'
import { IconClose, IconMusic, IconRefresh } from './icons'
import { Button, IconButton } from './ui/Button'

const TITLE = 'Spotify is running without the VibeSync bridge'
const HINT = 'A Spotify update probably removed Spicetify. Repair it to get songs, lyrics and the queue back. Spotify restarts once.'

let notifiedThisLaunch = false

function notifyInBackground(): void {
  if (notifiedThisLaunch || (document.hasFocus() && !document.hidden)) return
  notifiedThisLaunch = true
  try {
    const note = new Notification(TITLE, { body: 'A Spotify update probably removed Spicetify. Open VibeSync to repair it.', silent: true })
    note.onclick = () => window.focus()
  } catch {
    // Notifications unavailable: the banner is still there.
  }
}

/** Linux: polls for a Spotify process while `watch` is true. Stops for good where unsupported. */
let processCheckUnsupported = false
function useSpotifyProcess(watch: boolean): boolean {
  const api = getApi()
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!watch || !api || processCheckUnsupported) {
      setRunning(false)
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = (): void => {
      api.spotify.isRunning()
        .then((result) => {
          if (cancelled) return
          if (result === null) { processCheckUnsupported = true; return }
          setRunning(result)
          timer = setTimeout(check, SPOTIFY_PROCESS_POLL_MS)
        })
        .catch(() => undefined)
    }
    check()
    return () => { cancelled = true; clearTimeout(timer) }
  }, [watch, api])
  return running
}

export function BridgeMissingBanner(): ReactElement | null {
  const api = getApi()
  const bridgeConnected = useLyricsStore((s) => s.state.bridgeConnected)
  const spotifyProcess = useSpotifyProcess(!bridgeConnected)
  const active = useTrackStore((s) => spotifyWithoutBridge(s.track, bridgeConnected, spotifyProcess))
  const audioError = useAudioStatusStore((s) => s.status.state === 'error')
  const updateShown = useUpdateStore((s) => ['available', 'downloading', 'downloaded'].includes(s.state.status))
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)

  // Dismiss keeps it hidden until Spotify goes away or the bridge connects and it happens again.
  useEffect(() => {
    if (!active || !api) {
      setShow(false)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      api.spotify.getBridgeStatus()
        .then((status) => {
          if (cancelled || !bridgeWasInstalled(status)) return
          api.app.log('warn', 'Spotify is running but the bridge did not connect; Spicetify was probably removed by a Spotify update')
          setShow(true)
          notifyInBackground()
        })
        .catch(() => undefined)
    }, BRIDGE_MISSING_GRACE_MS)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [active, api])

  if (!api || !show || !active || audioError || updateShown) return null

  const repair = (): void => {
    setBusy(true)
    api.spotify.installBridge()
      .then((r) => useUiStore.getState().pushToast(r.ok
        ? { kind: 'success', title: 'Spotify bridge repaired', message: r.message, timeout: 5000 }
        : { kind: 'error', title: 'Bridge repair failed', message: r.message, timeout: 8000 }))
      .catch((err: unknown) => useUiStore.getState().pushToast({ kind: 'error', title: 'Bridge repair failed', message: errorMessage(err), timeout: 8000 }))
      .finally(() => setBusy(false))
  }

  return (
    <div className="update-banner ui-overlay" role="status" data-testid="bridge-missing-banner">
      <span className="update-banner__icon" aria-hidden="true">
        <IconMusic />
      </span>
      <div className="update-banner__text">
        <div className="update-banner__title">{TITLE}</div>
        <div className="update-banner__hint">{HINT}</div>
      </div>
      <div className="update-banner__actions">
        <Button size="sm" variant="primary" icon={<IconRefresh />} loading={busy} onClick={repair} data-testid="bridge-repair">
          Repair bridge
        </Button>
        <IconButton label="Dismiss" size="sm" onClick={() => setShow(false)}>
          <IconClose />
        </IconButton>
      </div>
    </div>
  )
}

export default BridgeMissingBanner
