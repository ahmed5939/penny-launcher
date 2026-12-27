import path from 'node:path'

import { DataDirectory } from '../startup/data-directory'
import { createLinuxLaunchPlan, scanLinuxInstalls } from './linux-game'
import { linuxGameIo } from './linux-game-io'

/** FortniteGame.log inside the Proton prefix the game runs in. */
export async function locateLinuxGameLog(): Promise<string | null> {
  const { settings } = await DataDirectory.getSettingsFile()
  const { preferred } = await scanLinuxInstalls(linuxGameIo, { settingsPath: settings.path })
  const plan = preferred.found && preferred.binariesPath
    ? await createLinuxLaunchPlan(linuxGameIo, preferred.binariesPath)
    : null
  const prefix = plan?.env.STEAM_COMPAT_DATA_PATH

  // Proton keeps the Windows drive in pfx; umu links pfx to the prefix itself.
  return prefix
    ? path.join(
        prefix,
        'pfx',
        'drive_c',
        'users',
        'steamuser',
        'AppData',
        'Local',
        'FortniteGame',
        'Saved',
        'Logs',
        'FortniteGame.log'
      )
    : null
}
