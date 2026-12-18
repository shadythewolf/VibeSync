/**
 * Detects a Spicetify bridge that Spotify removed. When Spotify updates itself it
 * overwrites Spicetify's changes, so Spotify runs but the bridge never connects.
 * The signal is Spotify in the system media session (Windows) or a running Spotify
 * process (Linux, whose helper reports no media session).
 */
import type { BridgeSetupStatus, TrackInfo } from '@shared/types'

/** Spotify needs a moment after launch before the bridge connects. */
export const BRIDGE_MISSING_GRACE_MS = 20000

/** How often Linux checks for a Spotify process while the bridge is away. */
export const SPOTIFY_PROCESS_POLL_MS = 10000

/** Spotify shows up in the media session, or its process runs, while the bridge is not connected. */
export function spotifyWithoutBridge(track: TrackInfo, bridgeConnected: boolean, spotifyProcess = false): boolean {
  return !bridgeConnected && (spotifyProcess || (track.available && track.sourceAppName === 'Spotify'))
}

/** Warn only users who installed the bridge: they expect it to be there. */
export function bridgeWasInstalled(status: BridgeSetupStatus | null): boolean {
  return !!status?.spicetifyFound && !!status.installedVersion
}
