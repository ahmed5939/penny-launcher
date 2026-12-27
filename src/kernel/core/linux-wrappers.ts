/** The Heroic settings that put another program in front of the game. */
export type HeroicWrapperSettings = {
  gamescope?: Record<string, unknown>
  showMangohud?: unknown
  useGameMode?: unknown
  wrapperOptions?: unknown
}

const upscaleArguments: Record<string, Array<string>> = {
  fsr: ['-F', 'fsr'],
  integer: ['-S', 'integer'],
  nis: ['-F', 'nis'],
  stretch: ['-S', 'stretch'],
}

/**
 * Gamescope, the player's own wrappers, MangoHud and GameMode, in Heroic's
 * order. Tools that are not installed are skipped: Heroic's Flatpak brings its
 * own copies, which are not available outside it.
 */
export async function createWrapperCommand(
  settings: HeroicWrapperSettings,
  find: (name: string) => Promise<string | null>,
  inGamescopeSession = false
): Promise<Array<string>> {
  const { gamescope } = settings
  const usesGamescope =
    !inGamescopeSession &&
    (gamescope?.enableLimiter === true || gamescope?.enableUpscaling === true)
  const gamescopeBin = usesGamescope ? await find('gamescope') : null
  const command: Array<string> = []

  if (gamescope && gamescopeBin) {
    command.push(
      gamescopeBin,
      ...gamescopeArguments(gamescope),
      ...(settings.showMangohud === true ? ['--mangoapp'] : []),
      ...splitArguments(gamescope.additionalOptions),
      '--'
    )
  }

  if (Array.isArray(settings.wrapperOptions)) {
    for (const entry of settings.wrapperOptions) {
      if (typeof entry?.exe === 'string' && entry.exe) {
        command.push(entry.exe, ...splitArguments(entry.args))
      }
    }
  }

  if (settings.showMangohud === true && !gamescopeBin) {
    const mangohud = await find('mangohud')
    if (mangohud) command.push(mangohud, '--dlsym')
  }

  if (settings.useGameMode === true) {
    const gamemode = await find('gamemoderun')
    if (gamemode) command.push(gamemode)
  }

  return command
}

function gamescopeArguments(gamescope: Record<string, unknown>) {
  const args: Array<string> = []
  const add = (flag: string, value: unknown) => {
    if (value) args.push(flag, String(value))
  }

  if (gamescope.enableUpscaling === true) {
    add('-w', gamescope.gameWidth)
    add('-h', gamescope.gameHeight)
    add('-W', gamescope.upscaleWidth)
    add('-H', gamescope.upscaleHeight)
    args.push(...(upscaleArguments[String(gamescope.upscaleMethod)] ?? []))
    if (gamescope.windowType === 'fullscreen') args.push('-f')
    if (gamescope.windowType === 'borderless') args.push('-b')
  }

  if (gamescope.enableLimiter === true) {
    add('-r', gamescope.fpsLimiter)
    add('-o', gamescope.fpsLimiterNoFocus)
  }

  if (gamescope.enableForceGrabCursor === true) args.push('--force-grab-cursor')

  return args
}

/** Splits an argument string on spaces, keeping quoted parts together. */
export function splitArguments(value: unknown): Array<string> {
  if (typeof value !== 'string') return []

  return (value.match(/(?:\\.|"(?:\\.|[^"\\])*"|'[^']*'|[^\s"'\\])+/g) ?? []).map((word) =>
    word.replace(
      /\\(.)|"((?:\\.|[^"\\])*)"|'([^']*)'/g,
      (_, escaped?: string, double?: string, single?: string) =>
        escaped ?? double?.replace(/\\(["\\$`])/g, '$1') ?? single ?? ''
    )
  )
}
