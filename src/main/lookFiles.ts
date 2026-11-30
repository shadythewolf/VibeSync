/**
 * Reading and writing .vibesync-look.json files (preset import / export). The dialogs live
 * in ipc.ts; this module only touches the file so it can be tested without Electron.
 */
import { readFile, stat, writeFile } from 'node:fs/promises'
import { LOOK_FILE_MAX_BYTES, parseLookFile, serializeLookFile, type Look } from '../shared/look'
import type { LookImportResult } from '../shared/ipc'

export const NOT_A_LOOK = 'That file is not a VibeSync look.'
export const TOO_LARGE = 'That file is too large to be a VibeSync look.'

export async function writeLookFile(path: string, name: string, look: Look): Promise<void> {
  await writeFile(path, serializeLookFile(name, look), 'utf8')
}

export async function readLookFile(path: string): Promise<LookImportResult> {
  try {
    const info = await stat(path)
    if (info.size > LOOK_FILE_MAX_BYTES) return { ok: false, error: TOO_LARGE }
    const parsed = parseLookFile(await readFile(path, 'utf8'))
    return parsed ? { ok: true, name: parsed.name, look: parsed.look } : { ok: false, error: NOT_A_LOOK }
  } catch {
    return { ok: false, error: NOT_A_LOOK }
  }
}
