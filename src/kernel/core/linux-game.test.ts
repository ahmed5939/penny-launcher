import { describe, expect, it } from 'vitest'

import {
  createLinuxLaunchPlan,
  findHeroicCommand,
  heroicConfigRoots,
  resolveLinuxBinariesDir,
  scanLinuxInstalls,
  type LinuxGameIo,
} from './linux-game'

const root = '/home/player/.config/heroic'
const flatpakRoot = '/home/player/.var/app/com.heroicgameslauncher.hgl/config/heroic'
const install = '/home/player/Games/Heroic/Fortnite'
const binaries = `${install}/FortniteGame/Binaries/Win64`
const proton = '/usr/share/steam/compatibilitytools.d/proton-cachyos-slr/proton'
const env = { HOME: '/home/player', PATH: '/usr/local/bin:/usr/bin' }
const version = '++Fortnite+Release-44.10-CL-61568780-Windows'

const installed = {
  Fortnite: { install_path: install, install_size: 16569571797, version },
}
const settings = {
  autoInstallDxvkNvapi: true,
  battlEyeRuntime: true,
  eacRuntime: true,
  enableEsync: true,
  enableFsync: true,
  enviromentOptions: [] as Array<{ key: string; value: string }>,
  winePrefix: '/home/player/Games/Heroic/Prefixes/Fortnite',
  wineVersion: { bin: proton, type: 'proton' },
}

function io(files: Record<string, unknown>): LinuxGameIo {
  return {
    exists: async (filePath) => filePath in files,
    readText: async (filePath) => {
      if (!(filePath in files)) throw new Error('ENOENT')
      const value = files[filePath]
      return typeof value === 'string' ? value : JSON.stringify(value)
    },
  }
}

function heroicFiles(at = root, overrides: Record<string, unknown> = {}) {
  return {
    [`${at}/legendaryConfig/legendary/installed.json`]: installed,
    [`${at}/GamesConfig/Fortnite.json`]: {
      Fortnite: { ...settings, ...overrides },
      version: 'v0',
    },
    [`${binaries}/FortniteLauncher.exe`]: '',
    [proton]: '',
    '/usr/bin/umu-run': '',
  }
}

describe('heroicConfigRoots', () => {
  it('checks the native config folder before the Flatpak one', () => {
    expect(heroicConfigRoots({}, '/home/player')).toEqual([root, flatpakRoot])
    expect(heroicConfigRoots({ XDG_CONFIG_HOME: '/cfg' }, '/home/player')[0]).toBe('/cfg/heroic')
  })
})

describe('resolveLinuxBinariesDir', () => {
  it('accepts the Win64 folder, the install folder or its parent', async () => {
    const { exists } = io(heroicFiles())

    for (const folder of [binaries, install, '/home/player/Games/Heroic']) {
      expect(await resolveLinuxBinariesDir(folder, exists)).toBe(binaries)
    }
  })

  it('never looks up the default Windows path', async () => {
    expect(
      await resolveLinuxBinariesDir('C:\\Program Files\\Epic Games', async () => true)
    ).toBeNull()
  })
})

describe('scanLinuxInstalls', () => {
  it('finds the Heroic install with its version and size', async () => {
    const scan = await scanLinuxInstalls(io(heroicFiles()), {
      settingsPath: 'C:\\Program Files\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64',
      roots: [root],
    })

    expect(scan.settingsPathValid).toBe(false)
    expect(scan.preferred).toMatchObject({
      found: true,
      source: 'heroic',
      binariesPath: binaries,
      installRoot: install,
      version,
      diskBytes: 16569571797,
    })
  })

  it('keeps the version once the Heroic folder is the saved path', async () => {
    const scan = await scanLinuxInstalls(io(heroicFiles()), { settingsPath: binaries, roots: [root] })

    expect(scan.settingsPathValid).toBe(true)
    expect(scan.preferred.version).toBe(version)
  })

  it('prefers a valid saved folder over Heroic', async () => {
    const other = '/mnt/games/Fortnite/FortniteGame/Binaries/Win64'
    const scan = await scanLinuxInstalls(
      io({ ...heroicFiles(), [`${other}/FortniteLauncher.exe`]: '' }),
      { settingsPath: other, roots: [root] }
    )

    expect(scan.preferred).toMatchObject({ source: 'settings', binariesPath: other, version: null })
  })

  it('reports a missing install when Heroic lists files that are gone', async () => {
    const files: Record<string, unknown> = heroicFiles()
    delete files[`${binaries}/FortniteLauncher.exe`]
    const scan = await scanLinuxInstalls(io(files), { settingsPath: '', roots: [root] })

    expect(scan.preferred).toMatchObject({ found: false, source: 'missing', binariesPath: null })
  })
})

describe('createLinuxLaunchPlan', () => {
  it('runs the official launcher through umu with the Proton and prefix Heroic uses', async () => {
    const plan = await createLinuxLaunchPlan(io(heroicFiles()), binaries, { env, roots: [root] })

    expect(plan?.command).toBe('/usr/bin/umu-run')
    expect(plan?.args).toEqual([`${binaries}/FortniteLauncher.exe`])
    expect(plan?.env).toMatchObject({
      HOME: '/home/player',
      GAMEID: 'umu-0',
      PROTONPATH: '/usr/share/steam/compatibilitytools.d/proton-cachyos-slr',
      PROTON_EAC_RUNTIME: `${root}/tools/runtimes/eac_runtime`,
      STEAM_COMPAT_INSTALL_PATH: install,
      STORE: 'egs',
      WINEPREFIX: settings.winePrefix,
    })
    expect(plan?.env).not.toHaveProperty('PROTON_NO_ESYNC')
  })

  it('applies the player’s own variables last', async () => {
    const plan = await createLinuxLaunchPlan(
      io(heroicFiles(root, {
        enableFsync: false,
        enviromentOptions: [{ key: 'GAMEID', value: 'umu-custom' }],
      })),
      binaries,
      { env, roots: [root] }
    )

    expect(plan?.env).toMatchObject({ GAMEID: 'umu-custom', PROTON_NO_FSYNC: '1' })
  })

  it('falls back to the umu copy Heroic downloads', async () => {
    const files: Record<string, unknown> = heroicFiles()
    delete files['/usr/bin/umu-run']
    const bundled = `${root}/tools/runtimes/umu/umu_run.py`
    files[bundled] = ''
    const plan = await createLinuxLaunchPlan(io(files), binaries, { env, roots: [root] })

    expect(plan?.command).toBe('python3')
    expect(plan?.args[0]).toBe(bundled)
  })

  it.each([
    ['umu is missing', {}, false],
    ['umu is turned off in Heroic', { disableUMU: true }, true],
  ])('runs Proton itself when %s', async (_, overrides, hasUmu) => {
    const files: Record<string, unknown> = heroicFiles(root, overrides)
    if (!hasUmu) delete files['/usr/bin/umu-run']
    const plan = await createLinuxLaunchPlan(io(files), binaries, { env, roots: [root] })

    expect(plan?.command).toBe(proton)
    expect(plan?.args).toEqual(['waitforexitandrun', `${binaries}/FortniteLauncher.exe`])
  })

  it('uses Heroic’s global defaults for whatever the game does not set', async () => {
    const files: Record<string, unknown> = {
      ...heroicFiles(),
      [`${root}/config.json`]: {
        defaultSettings: { ...settings, enableFsync: false, winePrefix: '~/Prefixes/shared' },
      },
      // What Heroic writes for "reset to defaults".
      [`${root}/GamesConfig/Fortnite.json`]: { Fortnite: {}, version: 'v0' },
    }
    const options = { env, roots: [root] }
    const plan = await createLinuxLaunchPlan(io(files), binaries, options)

    expect(plan?.env).toMatchObject({
      PROTON_EAC_RUNTIME: `${root}/tools/runtimes/eac_runtime`,
      PROTON_NO_FSYNC: '1',
      WINEPREFIX: '/home/player/Prefixes/shared',
    })

    files[`${root}/GamesConfig/Fortnite.json`] = {
      Fortnite: { eacRuntime: false, enableFsync: true, winePrefix: '~/Prefixes/Fortnite' },
    }
    const own = await createLinuxLaunchPlan(io(files), binaries, options)

    expect(own?.env.WINEPREFIX).toBe('/home/player/Prefixes/Fortnite')
    expect(own?.env.STEAM_COMPAT_DATA_PATH).toBe('/home/player/Prefixes/Fortnite')
    expect(own?.env).not.toHaveProperty('PROTON_EAC_RUNTIME')
    expect(own?.env).not.toHaveProperty('PROTON_NO_FSYNC')
  })

  it('prefers the Heroic that has this install over a leftover one', async () => {
    const files: Record<string, unknown> = {
      ...heroicFiles(root, { winePrefix: '/old/prefix' }),
      ...heroicFiles(flatpakRoot, { winePrefix: '/flatpak/prefix' }),
    }
    const options = { env, roots: [root, flatpakRoot] }
    delete files[`${root}/legendaryConfig/legendary/installed.json`]

    expect((await createLinuxLaunchPlan(io(files), binaries, options))?.env.WINEPREFIX)
      .toBe('/flatpak/prefix')

    // Neither knows the folder: the usual order applies.
    delete files[`${flatpakRoot}/legendaryConfig/legendary/installed.json`]
    expect((await createLinuxLaunchPlan(io(files), binaries, options))?.env.WINEPREFIX)
      .toBe('/old/prefix')
  })

  it('keeps the GPU choice and wrappers set in Heroic', async () => {
    const plan = await createLinuxLaunchPlan(
      io({
        ...heroicFiles(root, {
          nvidiaPrime: true,
          useGameMode: true,
          wrapperOptions: [{ exe: 'taskset', args: '-c 0-7' }],
        }),
        '/usr/bin/gamemoderun': '',
      }),
      binaries,
      { env, roots: [root] }
    )

    expect([plan?.command, ...(plan?.args ?? [])]).toEqual([
      'taskset', '-c', '0-7', '/usr/bin/gamemoderun', '/usr/bin/umu-run',
      `${binaries}/FortniteLauncher.exe`,
    ])
    expect(plan?.env).toMatchObject({
      DRI_PRIME: '1',
      __GLX_VENDOR_LIBRARY_NAME: 'nvidia',
      __NV_PRIME_RENDER_OFFLOAD: '1',
    })
  })

  it.each([
    ['Heroic uses Wine instead', { wineVersion: { bin: proton, type: 'wine' } }],
    ['the Proton build was removed', { wineVersion: { bin: '/gone/proton', type: 'proton' } }],
  ])('has no plan when %s', async (_, overrides) => {
    expect(
      await createLinuxLaunchPlan(io(heroicFiles(root, overrides)), binaries, { env, roots: [root] })
    ).toBeNull()
  })
})

describe('findHeroicCommand', () => {
  it('finds a native install, then the Flatpak', async () => {
    expect(await findHeroicCommand(io({ '/usr/bin/heroic': '' }), env, env.HOME)).toEqual({
      command: '/usr/bin/heroic',
      args: [],
    })
    expect(
      await findHeroicCommand(
        io({ '/usr/bin/flatpak': '', '/home/player/.var/app/com.heroicgameslauncher.hgl': '' }),
        env,
        env.HOME
      )
    ).toEqual({ command: '/usr/bin/flatpak', args: ['run', 'com.heroicgameslauncher.hgl'] })
    expect(await findHeroicCommand(io({}), env, env.HOME)).toBeNull()
  })
})
