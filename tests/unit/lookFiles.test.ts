import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateLook } from '../../src/shared/look'
import { readLookFile, writeLookFile } from '../../src/main/lookFiles'

const dir = mkdtempSync(join(tmpdir(), 'vibesync-look-'))

describe('look files on disk', () => {
  it('round-trips a look', async () => {
    const path = join(dir, 'night.vibesync-look.json')
    const look = validateLook({ bars: { barCount: 99 }, colors: { mode: 'fire' } })
    await writeLookFile(path, 'Night', look)
    expect(await readLookFile(path)).toEqual({ ok: true, name: 'Night', look })
  })

  it('rejects oversized files before reading them', async () => {
    const path = join(dir, 'big.json')
    writeFileSync(path, ' '.repeat(300 * 1024))
    expect(await readLookFile(path)).toEqual({ ok: false, error: 'That file is too large to be a VibeSync look.' })
  })

  it('rejects files that are not looks', async () => {
    const path = join(dir, 'empty.json')
    writeFileSync(path, '{}')
    expect(await readLookFile(path)).toEqual({ ok: false, error: 'That file is not a VibeSync look.' })
  })
})
