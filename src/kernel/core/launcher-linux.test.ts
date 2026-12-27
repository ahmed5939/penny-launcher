import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { AccountData } from '../../types/accounts'

const mock = vi.hoisted(() => ({ send: vi.fn(), settingsPath: '' }))

vi.mock('../runtime-log', () => ({ RuntimeLog: { error: vi.fn() } }))
vi.mock('../startup/windows/main', () => ({
  MainWindow: { instance: { webContents: { send: mock.send } } },
}))
vi.mock('../startup/data-directory', () => ({
  DataDirectory: { getSettingsFile: async () => ({ settings: { path: mock.settingsPath } }) },
}))
vi.mock('./authentication', () => ({
  Authentication: {
    verifyAccessToken: async (account: AccountData) => `token-${account.accountId}`,
    wasConnectivityError: () => false,
  },
}))
vi.mock('../../services/endpoints/oauth', () => ({
  getExchangeCodeUsingAccessToken: async (token: string) => ({ data: { code: `code-${token}` } }),
  getAccessTokenUsingExchangeCode: async (code: string) => ({ data: { access_token: code } }),
}))
vi.mock('./fn-launch', () => ({
  getLaunchSettings: async () => ({ launchArgs: '' }),
  startProcessKiller: async () => {},
}))

const account = { accountId: 'second', displayName: 'Second Account' } as AccountData
let home: string

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'penny-linux-'))
  mock.send.mockClear()
  mock.settingsPath = path.join(home, 'Fortnite', 'FortniteGame', 'Binaries', 'Win64')
  const bin = path.join(home, 'bin')
  const config = path.join(home, 'config', 'heroic', 'GamesConfig')
  const proton = path.join(home, 'proton', 'proton')

  for (const folder of [mock.settingsPath, bin, config, path.dirname(proton)]) {
    await mkdir(folder, { recursive: true })
  }
  await writeFile(path.join(mock.settingsPath, 'FortniteLauncher.exe'), '')
  await writeFile(proton, '')
  await writeFile(
    path.join(config, 'Fortnite.json'),
    JSON.stringify({
      Fortnite: { winePrefix: path.join(home, 'prefix'), wineVersion: { bin: proton, type: 'proton' } },
    })
  )
  // Stands in for umu-run: records what it was asked to start.
  const umu = path.join(bin, 'umu-run')
  await writeFile(
    umu,
    `#!/bin/sh\n{ echo "prefix=$WINEPREFIX"; printf '%s\\n' "$@"; } > "${home}/out.tmp"\n/bin/mv "${home}/out.tmp" "${home}/out"\n`
  )
  await chmod(umu, 0o755)
  vi.stubEnv('XDG_CONFIG_HOME', path.join(home, 'config'))
  vi.stubEnv('PATH', bin)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(home, { force: true, recursive: true })
})

it.runIf(process.platform === 'linux')('starts the chosen account through Proton', async () => {
  const { FortniteLauncher } = await import('./launcher')
  await FortniteLauncher.start(account, { islandOverride: 'campaign' })
  const output = await vi.waitFor(() => readFile(path.join(home, 'out'), 'utf8'))
  const lines = output.trim().split('\n')

  expect(lines[0]).toBe(`prefix=${path.join(home, 'prefix')}`)
  expect(lines[1]).toBe(path.join(mock.settingsPath, 'FortniteLauncher.exe'))
  expect(lines).toContain('-epicuserid=second')
  expect(lines).toContain('-epicusername=Second Account')
  expect(lines).toContain('-IslandOverride=campaign')
  expect(mock.send.mock.lastCall?.[1]).toMatchObject({ status: true })
})

it.runIf(process.platform === 'linux')('explains a missing Proton setup', async () => {
  await rm(path.join(home, 'config'), { recursive: true })
  const { FortniteLauncher } = await import('./launcher')
  await FortniteLauncher.start(account)

  expect(mock.send.mock.lastCall?.[1]).toMatchObject({ status: false, reason: 'missing-proton' })
})
