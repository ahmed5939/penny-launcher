import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { AccountData } from '../../types/accounts'

const mock = vi.hoisted(() => ({ error: vi.fn(), logs: '', send: vi.fn(), settingsPath: '' }))

vi.mock('electron', () => ({ app: { getPath: () => mock.logs }, dialog: {}, shell: {} }))
vi.mock('../runtime-log', () => ({ RuntimeLog: { error: mock.error } }))
vi.mock('../startup/windows/main', () => ({
  MainWindow: { instance: { webContents: { send: mock.send } } },
}))
vi.mock('../startup/data-directory', () => ({
  DataDirectory: {
    getSettingsDefaultData: () => ({}),
    getSettingsFile: async () => ({ settings: { path: mock.settingsPath } }),
  },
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
  mock.error.mockClear()
  mock.logs = path.join(home, 'logs')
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

it.runIf(process.platform === 'linux')('launches from where Heroic has the game now', async () => {
  const installed = path.join(home, 'config', 'heroic', 'legendaryConfig', 'legendary')
  await mkdir(installed, { recursive: true })
  await writeFile(
    path.join(installed, 'installed.json'),
    JSON.stringify({ Fortnite: { install_path: path.join(home, 'Fortnite') } })
  )
  const current = path.join(mock.settingsPath, 'FortniteLauncher.exe')
  const { FortniteLauncher } = await import('./launcher')

  // A folder the game was moved out of, then the install folder typed by hand.
  for (const saved of [path.join(home, 'old', 'Win64'), path.join(home, 'Fortnite')]) {
    mock.settingsPath = saved
    await rm(path.join(home, 'out'), { force: true })
    await FortniteLauncher.start(account)
    const output = await vi.waitFor(() => readFile(path.join(home, 'out'), 'utf8'))

    expect(output.split('\n')[1]).toBe(current)
    expect(mock.send.mock.lastCall?.[1]).toMatchObject({ status: true })
  }
})

it.runIf(process.platform === 'linux')('reports Proton closing straight away', async () => {
  await writeFile(path.join(home, 'bin', 'umu-run'), '#!/bin/sh\necho "no runtime" >&2\nexit 1\n')
  const { FortniteLauncher } = await import('./launcher')
  await FortniteLauncher.start(account)

  expect(mock.send.mock.calls.map(([, data]) => data)).toEqual([
    expect.objectContaining({ status: false, reason: 'proton-failed' }),
  ])
  expect(mock.error.mock.lastCall?.[1]).toContain('no runtime')
})

it.runIf(process.platform === 'linux')('counts Proton staying open as a launch', async () => {
  const { spawn } = await import('node:child_process')
  const { watchEarlyExit } = await import('./linux-launch-output')
  const child = spawn('/bin/sleep', ['30'])

  expect(await watchEarlyExit(child, 50)).toBeNull()
  child.kill()
})

it.runIf(process.platform === 'linux')('follows the game log inside the Proton prefix', async () => {
  const { LogWatcher } = await import('./fortnite-log-watcher')
  const logs = path.join(
    home, 'prefix', 'pfx', 'drive_c', 'users', 'steamuser',
    'AppData', 'Local', 'FortniteGame', 'Saved', 'Logs'
  )
  await mkdir(logs, { recursive: true })
  const lines: Array<string> = []
  const watcher = new LogWatcher()
  watcher.onLine((line) => lines.push(line))
  await watcher.start()
  await writeFile(path.join(logs, 'FortniteGame.log'), 'hello from the game\n')
  await vi.waitFor(() => expect(lines).toEqual(['hello from the game']), 3_000)
  watcher.stop()
})

it.runIf(process.platform === 'linux')('explains a missing Proton setup', async () => {
  await rm(path.join(home, 'config'), { recursive: true })
  const { FortniteLauncher } = await import('./launcher')
  await FortniteLauncher.start(account)

  expect(mock.send.mock.lastCall?.[1]).toMatchObject({ status: false, reason: 'missing-proton' })
})
