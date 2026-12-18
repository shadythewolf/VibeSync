import { describe, expect, it } from 'vitest'
import { UNKNOWN_TRACK, type TrackInfo } from '../../src/shared/types'
import { bridgeWasInstalled, spotifyWithoutBridge } from '../../src/renderer/src/utils/bridgeMissing'

const spotify: TrackInfo = { ...UNKNOWN_TRACK, available: true, title: 'Song', sourceApp: 'Spotify.exe', sourceAppName: 'Spotify', status: 'playing' }

describe('spotifyWithoutBridge', () => {
  it('flags Spotify in the media session while the bridge is away', () => {
    expect(spotifyWithoutBridge(spotify, false)).toBe(true)
    expect(spotifyWithoutBridge({ ...spotify, status: 'paused' }, false)).toBe(true)
  })

  it('stays quiet when the bridge is connected, nothing plays, or another app plays', () => {
    expect(spotifyWithoutBridge(spotify, true)).toBe(false)
    expect(spotifyWithoutBridge(UNKNOWN_TRACK, false)).toBe(false)
    expect(spotifyWithoutBridge({ ...spotify, sourceApp: 'firefox.exe', sourceAppName: 'Firefox' }, false)).toBe(false)
  })

  it('uses the Spotify process on Linux, where there is no media session', () => {
    expect(spotifyWithoutBridge(UNKNOWN_TRACK, false, true)).toBe(true)
    expect(spotifyWithoutBridge(UNKNOWN_TRACK, true, true)).toBe(false)
  })
})

describe('bridgeWasInstalled', () => {
  it('only warns users who installed the bridge', () => {
    expect(bridgeWasInstalled(null)).toBe(false)
    expect(bridgeWasInstalled({ spicetifyFound: false, bundledVersion: '2.4.1', installedVersion: null })).toBe(false)
    expect(bridgeWasInstalled({ spicetifyFound: true, bundledVersion: '2.4.1', installedVersion: null })).toBe(false)
    expect(bridgeWasInstalled({ spicetifyFound: true, bundledVersion: '2.4.1', installedVersion: '2.4.0' })).toBe(true)
  })
})
