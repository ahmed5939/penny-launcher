import { expect, it, vi } from 'vitest'
import { readdir } from 'node:fs/promises'

import { Manifest } from './manifest'

vi.mock('node:fs/promises', () => ({ readdir: vi.fn(async () => []) }))
vi.mock('../runtime-log', () => ({ RuntimeLog: { error: vi.fn() } }))
vi.mock('../startup/settings', () => ({
  SettingsManager: { getData: async () => ({ userAgent: 'configured' }) },
}))

it('uses the configured user agent and only scans for Epic manifests on Windows', async () => {
  expect(await Manifest.getUserAgent()).toBe('configured')
  expect(readdir).toHaveBeenCalledTimes(process.platform === 'win32' ? 1 : 0)
})
