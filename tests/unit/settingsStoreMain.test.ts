import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'vibesync-settings-'))
vi.mock('electron', () => ({ app: { getPath: () => dir }, BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('../../src/main/logger', () => ({ log: vi.fn(), describeError: (e: unknown) => String(e) }))
vi.mock('../../src/main/paths', () => ({ getSettingsPath: () => join(dir, 'settings.json') }))

describe('main settings store', () => {
  it('writes the migrated settings back after loading an old file', async () => {
    const path = join(dir, 'settings.json')
    writeFileSync(path, JSON.stringify({ version: 3, visualizer: { barCount: 80, mirror: true } }))
    const { settingsStore } = await import('../../src/main/settingsStore')
    settingsStore.load()
    await new Promise((r) => setTimeout(r, 400))
    const onDisk = JSON.parse(readFileSync(path, 'utf8'))
    expect(onDisk.version).toBe(4)
    expect(onDisk.presets.user[0].name).toBe('My setup')
    expect(onDisk.look.bars.barCount).toBe(80)
  })
})
