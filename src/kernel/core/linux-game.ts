import { homedir } from 'node:os'
// Always Linux paths, whatever system the tests run on.
import { posix as path } from 'node:path'

import {
  fortniteAppName,
  fortniteBinariesRelativePath,
  fortniteLauncherExecutable,
} from '../../config/fortnite/install'
import type { GameInstallSnapshot } from '../../types/game-install'
import { createWrapperCommand, type HeroicWrapperSettings } from './linux-wrappers'

/**
 * Fortnite on Linux is the Windows game under Proton. Heroic installs it and
 * owns the Proton build and Wine prefix; Penny reads those choices and starts
 * the same official FortniteLauncher.exe with them, as Heroic does.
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

type HeroicGameSettings = HeroicWrapperSettings & {
  autoInstallDxvkNvapi?: unknown
  battlEyeRuntime?: unknown
  disableUMU?: unknown
  eacRuntime?: unknown
  enableEsync?: unknown
  enableFsync?: unknown
  enableWineWayland?: unknown
  /** Heroic's own spelling. */
  enviromentOptions?: unknown
  nvidiaPrime?: unknown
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

/** What Heroic assumes on Linux when neither of its settings files says. */
const heroicFactorySettings: HeroicGameSettings = {
  autoInstallDxvkNvapi: true,
  battlEyeRuntime: true,
  eacRuntime: true,
}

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

/** Null when Heroic has no Proton setup for Fortnite. */
export async function createLinuxLaunchPlan(
  io: LinuxGameIo,
  binariesPath: string,
  options: { env?: Env; roots?: Array<string> } = {}
): Promise<LinuxLaunchPlan | null> {
  const env = options.env ?? process.env
  const home = env.HOME || homedir()
  const roots = options.roots ?? heroicConfigRoots(env, home)

  for (const root of await ownersFirst(io, roots, binariesPath)) {
    const settings = await readHeroicSettings(io, root)
    const proton = settings.wineVersion?.bin

    if (
      settings.wineVersion?.type !== 'proton' ||
      typeof proton !== 'string' ||
      !(await io.exists(proton))
    ) {
      continue
    }

    const prefix = resolvePrefix(settings.winePrefix, home)
    const umu = settings.disableUMU === true ? null : await findUmu(io, env, root)
    const [command, ...args] = [
      ...(await createWrapperCommand(
        settings,
        (name) => findOnPath(io, env, name),
        env.XDG_CURRENT_DESKTOP === 'gamescope'
      )),
      // Without umu, Heroic runs the Proton build itself.
      ...(umu ?? [proton, 'waitforexitandrun']),
      path.join(binariesPath, fortniteLauncherExecutable),
    ]

    return {
      command,
      args,
      env: {
        ...env,
        ...protonEnvironment(settings, {
          home,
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

/** The game's own settings over Heroic's defaults, merged as Heroic does. */
async function readHeroicSettings(io: LinuxGameIo, root: string): Promise<HeroicGameSettings> {
  const [config, games] = await Promise.all([
    readJson(io, path.join(root, 'config.json')),
    readJson(io, path.join(root, 'GamesConfig', `${fortniteAppName}.json`)),
  ])
  const game = games?.[fortniteAppName] as HeroicGameSettings | undefined

  return {
    ...heroicFactorySettings,
    ...(config?.defaultSettings as HeroicGameSettings | undefined),
    ...game,
    // Heroic only keeps this one per game.
    disableUMU: game?.disableUMU,
  }
}

/** Heroic's shared prefix when none is set; older settings can hold a `~`. */
function resolvePrefix(prefix: unknown, home: string) {
  return typeof prefix === 'string' && prefix
    ? prefix.replace(/^~(?=\/|$)/, () => home)
    : path.join(home, 'Games', 'Heroic', 'Prefixes', 'shared')
}

/** A leftover Heroic can still have settings; the one with this install wins. */
async function ownersFirst(io: LinuxGameIo, roots: Array<string>, binariesPath: string) {
  const owners: Array<string> = []

  for (const root of roots) {
    if ((await findHeroicInstall(io, [root]))?.binariesPath === path.normalize(binariesPath)) {
      owners.push(root)
    }
  }

  return [...owners, ...roots.filter((root) => !owners.includes(root))]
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
  if (settings.nvidiaPrime === true) {
    env.DRI_PRIME = '1'
    env.__NV_PRIME_RENDER_OFFLOAD = '1'
    env.__GLX_VENDOR_LIBRARY_NAME = 'nvidia'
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
    return [installed]
  }

  // Heroic downloads its own copy when the system has none.
  const bundled = path.join(root, 'tools', 'runtimes', 'umu', 'umu_run.py')

  return (await io.exists(bundled)) ? ['python3', bundled] : null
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
