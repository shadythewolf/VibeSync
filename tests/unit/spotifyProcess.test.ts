import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSpotifyRunning } from '../../src/main/spotifyProcess'

function fakeProc(processes: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'vibesync-proc-'))
  for (const [pid, comm] of Object.entries(processes)) {
    mkdirSync(join(dir, pid))
    writeFileSync(join(dir, pid, 'comm'), `${comm}\n`)
  }
  mkdirSync(join(dir, 'self')) // non-numeric entries are skipped
  return dir
}

describe('isSpotifyRunning', () => {
  it('finds a spotify process in /proc', async () => {
    expect(await isSpotifyRunning(fakeProc({ 1: 'systemd', 4242: 'spotify' }), 'linux')).toBe(true)
  })

  it('ignores other processes, including look-alikes', async () => {
    expect(await isSpotifyRunning(fakeProc({ 1: 'systemd', 77: 'spotifyd', 78: 'spotify-tui' }), 'linux')).toBe(false)
  })

  it('is unsupported off Linux or without /proc', async () => {
    expect(await isSpotifyRunning(fakeProc({ 4242: 'spotify' }), 'win32')).toBeNull()
    expect(await isSpotifyRunning(join(tmpdir(), 'vibesync-no-proc-here'), 'linux')).toBeNull()
  })
})
