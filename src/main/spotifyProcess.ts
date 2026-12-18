/**
 * Is Spotify Desktop running? Used on Linux, where the helper reports no media session,
 * to notice that Spotify runs without the Spicetify bridge (removed by a Spotify update).
 * Reads /proc/<pid>/comm, so it starts no process and needs no extra tools.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** null where the check is not available (anything but Linux). */
export async function isSpotifyRunning(procDir = '/proc', platform: NodeJS.Platform = process.platform): Promise<boolean | null> {
  if (platform !== 'linux') return null
  let entries: string[]
  try {
    entries = await readdir(procDir)
  } catch {
    return null
  }
  for (const pid of entries) {
    if (!/^\d+$/.test(pid)) continue
    try {
      // The official package's binary and its helper processes are all called "spotify".
      if ((await readFile(join(procDir, pid, 'comm'), 'utf8')).trim().toLowerCase() === 'spotify') return true
    } catch {
      // The process exited while scanning.
    }
  }
  return false
}
