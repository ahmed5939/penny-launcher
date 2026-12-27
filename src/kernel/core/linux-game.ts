import { homedir } from 'node:os'
import path from 'node:path'

import {
  fortniteAppName,
  fortniteBinariesRelativePath,
  fortniteLauncherExecutable,
} from '../../config/fortnite/install'
import type { GameInstallSnapshot } from '../../types/game-install'

/**
 * Fortnite on Linux is the Windows game under Proton. Heroic installs it and
 * owns the Proton build and Wine prefix; Penny reads those choices and starts
 * the same official FortniteLauncher.exe through umu-run, as Heroic does.
 * Heroic's login files are never read.
 */
export type LinuxGameIo = {
  exists: (filePath: string) => Promise<boolean>
  readText: (filePath: string) => Promise<string>
}

type Env = Record<string, string | undefined>

type HeroicInstalledGame = {
  install_path?: unknown
  install_size?: unknown
  version?: unknown
}

type HeroicGameSettings = {
  autoInstallDxvkNvapi?: unknown
  battlEyeRuntime?: unknown
  eacRuntime?: unknown
  enableEsync?: unknown
  enableFsync?: unknown
  enableWineWayland?: unknown
  /** Heroic's own spelling. */
  enviromentOptions?: unknown
  umuGameId?: unknown
  winePrefix?: unknown
  wineVersion?: { bin?: unknown; type?: unknown }
}

export type LinuxLaunchPlan = {
  command: string
  /** Goes before the game's own arguments. */
  args: Array<string>
  env: Env
}

const binariesRelative = path.join(...fortniteBinariesRelativePath)

/** Native packages first, then the Flatpak's private config folder. */
export function heroicConfigRoots(env: Env = process.env, home = homedir()) {
  return [
    path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'heroic'),
    path.join(home, '.var', 'app', 'com.heroicgameslauncher.hgl', 'config', 'heroic'),
  ]
}

export async function resolveLinuxBinariesDir(
  candidate: string,
  exists: LinuxGameIo['exists']
) {
  // The default Windows path is not absolute here and must not be looked up
  // relative to the working directory.
  if (!path.isAbsolute(candidate)) {
    return null
  }

  for (const directory of [
    path.normalize(candidate),
    path.join(candidate, binariesRelative),
    path.join(candidate, fortniteAppName, binariesRelative),
  ]) {
    if (await exists(path.join(directory, fortniteLauncherExecutable))) {
      return directory
    }
  }

  return null
}

export async function scanLinuxInstalls(
  io: LinuxGameIo,
  options: { settingsPath?: string; roots?: Array<string> }
): Promise<{ preferred: GameInstallSnapshot; settingsPathValid: boolean }> {
  const heroic = await findHeroicInstall(io, options.roots ?? heroicConfigRoots())
  const settingsPath = options.settingsPath?.trim() ?? ''
  const configured = await resolveLinuxBinariesDir(settingsPath, io.exists)

  if (configured) {
    // The saved folder is usually Heroic's own, which also knows the version.
    const details = heroic?.binariesPath === configured ? heroic : null

    return {
      preferred: details ?? snapshot(configured, 'settings'),
      settingsPathValid: true,
    }
  }

  return {
    preferred: heroic ?? {
      ...snapshot(path.isAbsolute(settingsPath) ? settingsPath : '', 'missing'),
      found: false,
      platform: 'unknown',
    },
    settingsPathValid: false,
  }
}

/** Null when Heroic has no Proton setup for Fortnite, or umu-run is missing. */
export async function createLinuxLaunchPlan(
  io: LinuxGameIo,
  binariesPath: string,
  options: { env?: Env; roots?: Array<string> } = {}
): Promise<LinuxLaunchPlan | null> {
  const env = options.env ?? process.env

  for (const root of options.roots ?? heroicConfigRoots(env)) {
    const file = await readJson(io, path.join(root, 'GamesConfig', `${fortniteAppName}.json`))
    const settings = file?.[fortniteAppName] as HeroicGameSettings | undefined
    const proton = settings?.wineVersion?.bin
    const prefix = settings?.winePrefix

    if (
      !settings ||
      settings.wineVersion?.type !== 'proton' ||
      typeof proton !== 'string' ||
      typeof prefix !== 'string' ||
      !(await io.exists(proton))
    ) {
      continue
    }

    const runner = await findUmu(io, env, root)

    if (!runner) {
      continue
    }

    return {
      ...runner,
      args: [...runner.args, path.join(binariesPath, fortniteLauncherExecutable)],
      env: {
        ...env,
        ...protonEnvironment(settings, {
          home: env.HOME || homedir(),
          installRoot: installRootOf(binariesPath),
          prefix,
          proton,
          root,
        }),
      },
    }
  }

  return null
}

/** Where Heroic's app itself can be started from, to install or update the game. */
export async function findHeroicCommand(
  io: LinuxGameIo,
  env: Env = process.env,
  home = homedir()
): Promise<{ command: string; args: Array<string> } | null> {
  const native = await findOnPath(io, env, 'heroic')

  if (native) {
    return { command: native, args: [] }
  }

  const flatpak = await findOnPath(io, env, 'flatpak')
  const appId = 'com.heroicgameslauncher.hgl'

  if (flatpak && (await io.exists(path.join(home, '.var', 'app', appId)))) {
    return { command: flatpak, args: ['run', appId] }
  }

  return null
}

function protonEnvironment(
  settings: HeroicGameSettings,
  paths: { home: string; installRoot: string; prefix: string; proton: string; root: string }
): Env {
  const runtimes = path.join(paths.root, 'tools', 'runtimes')
  const env: Env = {
    GAMEID:
      typeof settings.umuGameId === 'string' && settings.umuGameId.trim()
        ? settings.umuGameId.trim()
        : 'umu-0',
    // Overlays preloaded into Penny must not follow it into the container.
    LD_PRELOAD: '',
    PROTONPATH: path.dirname(paths.proton),
    STEAM_COMPAT_APP_ID: '0',
    STEAM_COMPAT_CLIENT_INSTALL_PATH: path.join(paths.home, '.steam', 'steam'),
    STEAM_COMPAT_DATA_PATH: paths.prefix,
    STEAM_COMPAT_INSTALL_PATH: paths.installRoot,
    STORE: 'egs',
    SteamAppId: '0',
    SteamGameId: `heroic-${fortniteAppName}`,
    WINEPREFIX: paths.prefix,
  }

  if (settings.eacRuntime === true) {
    env.PROTON_EAC_RUNTIME = path.join(runtimes, 'eac_runtime')
  }
  if (settings.battlEyeRuntime === true) {
    env.PROTON_BATTLEYE_RUNTIME = path.join(runtimes, 'battleye_runtime')
  }
  if (settings.enableEsync === false) env.PROTON_NO_ESYNC = '1'
  if (settings.enableFsync === false) env.PROTON_NO_FSYNC = '1'
  if (settings.enableWineWayland === true) env.PROTON_ENABLE_WAYLAND = '1'
  if (settings.autoInstallDxvkNvapi === true) {
    env.PROTON_ENABLE_NVAPI = '1'
    env.DXVK_NVAPI_ALLOW_OTHER_DRIVERS = '1'
  }

  // The player's own variables for this game win, as they do in Heroic.
  if (Array.isArray(settings.enviromentOptions)) {
    for (const entry of settings.enviromentOptions) {
      if (typeof entry?.key === 'string' && entry.key && typeof entry.value === 'string') {
        env[entry.key] = entry.value
      }
    }
  }

  return env
}

async function findHeroicInstall(io: LinuxGameIo, roots: Array<string>) {
  for (const root of roots) {
    const file = await readJson(
      io,
      path.join(root, 'legendaryConfig', 'legendary', 'installed.json')
    )
    const game = file?.[fortniteAppName] as HeroicInstalledGame | undefined

    if (typeof game?.install_path !== 'string') {
      continue
    }

    const binariesPath = await resolveLinuxBinariesDir(game.install_path, io.exists)

    if (binariesPath) {
      return {
        ...snapshot(binariesPath, 'heroic'),
        version: typeof game.version === 'string' ? game.version : null,
        diskBytes: typeof game.install_size === 'number' ? game.install_size : null,
      }
    }
  }

  return null
}

async function findUmu(io: LinuxGameIo, env: Env, root: string) {
  const installed = await findOnPath(io, env, 'umu-run')

  if (installed) {
    return { command: installed, args: [] }
  }

  // Heroic downloads its own copy when the system has none.
  const bundled = path.join(root, 'tools', 'runtimes', 'umu', 'umu_run.py')

  return (await io.exists(bundled)) ? { command: 'python3', args: [bundled] } : null
}

async function findOnPath(io: LinuxGameIo, env: Env, name: string) {
  for (const directory of (env.PATH || '/usr/local/bin:/usr/bin').split(path.delimiter)) {
    if (path.isAbsolute(directory) && (await io.exists(path.join(directory, name)))) {
      return path.join(directory, name)
    }
  }

  return null
}

function installRootOf(binariesPath: string) {
  return binariesPath.endsWith(path.sep + binariesRelative)
    ? binariesPath.slice(0, -(binariesRelative.length + 1))
    : binariesPath
}

function snapshot(
  binariesPath: string,
  source: GameInstallSnapshot['source']
): GameInstallSnapshot {
  return {
    found: true,
    source,
    platform: 'heroic',
    binariesPath: binariesPath || null,
    installRoot: binariesPath ? installRootOf(binariesPath) : null,
    launcherExe: binariesPath ? path.join(binariesPath, fortniteLauncherExecutable) : null,
    version: null,
    diskBytes: null,
    incomplete: false,
  }
}

async function readJson(io: LinuxGameIo, filePath: string) {
  try {
    const value: unknown = JSON.parse(await io.readText(filePath))

    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}
