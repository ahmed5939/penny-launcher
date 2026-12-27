import { RuntimeLog } from '../runtime-log'
import type { AccountData } from '../../types/accounts'

import { spawn } from 'node:child_process'
import path from 'node:path'

import { ElectronAPIEventKeys } from '../../config/constants/main-process'
import { launcherAppClient2 } from '../../config/fortnite/clients'
import { fortniteLauncherExecutable } from '../../config/fortnite/install'

import { MainWindow } from '../startup/windows/main'
import { GameInstallManager } from '../startup/game-install'
import { Authentication } from './authentication'

import {
  getAccessTokenUsingExchangeCode,
  getExchangeCodeUsingAccessToken,
} from '../../services/endpoints/oauth'
import { getLaunchSettings, startProcessKiller } from './fn-launch'
import { createLauncherArguments } from './launcher-arguments'
import { createLinuxLaunchPlan } from './linux-game'
import { linuxGameIo } from './linux-game-io'
import { openLaunchOutput, readLaunchOutput, watchEarlyExit } from './linux-launch-output'

export class FortniteLauncher {
  /** `islandOverride` opens a mode straight away, as the Epic Games Launcher's mode tiles do. */
  static async start(account: AccountData, { islandOverride = null }: { islandOverride?: string | null } = {}) {
    const sendError = (
      reason?: 'missing-install' | 'missing-proton' | 'proton-failed' | 'signed-out'
    ) => {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.LauncherNotification,
        {
          account,
          status: false,
          reason,
        }
      )
    }

    try {
      const binariesPath = await GameInstallManager.getLaunchPath()

      // Launch is always the official FortniteLauncher.exe. Missing file is an
      // empty-state problem, not an auth failure.
      if (!binariesPath) {
        sendError('missing-install')
        return
      }

      const executable = path.join(binariesPath, fortniteLauncherExecutable)

      const linuxPlan =
        process.platform === 'linux'
          ? await createLinuxLaunchPlan(linuxGameIo, binariesPath)
          : null

      if (process.platform === 'linux' && !linuxPlan) {
        sendError('missing-proton')
        return
      }

      const accessToken = await Authentication.verifyAccessToken(account)

      if (!accessToken) {
        sendError(
          Authentication.wasConnectivityError(account.accountId)
            ? undefined
            : 'signed-out'
        )

        return
      }

      const accountExchangeCode =
        await getExchangeCodeUsingAccessToken(accessToken)

      if (!accountExchangeCode.data.code) {
        sendError()

        return
      }

      const launcherAccessToken = await getAccessTokenUsingExchangeCode(
        accountExchangeCode.data.code,
        {
          headers: {
            Authorization: `basic ${launcherAppClient2.auth}`,
          },
        }
      )

      if (!launcherAccessToken.data.access_token) {
        sendError()

        return
      }

      const launcherExchangeCode = await getExchangeCodeUsingAccessToken(
        launcherAccessToken.data.access_token
      )

      if (!launcherExchangeCode.data.code) {
        sendError()

        return
      }

      const launchSettings = await getLaunchSettings()
      const args = createLauncherArguments({
        accountId: account.accountId,
        displayName: account.displayName,
        exchangeCode: launcherExchangeCode.data.code,
        islandOverride,
        launchArgs: launchSettings.launchArgs,
      })
      const output = linuxPlan ? await openLaunchOutput() : null
      const child = spawn(linuxPlan?.command ?? executable, [...(linuxPlan?.args ?? []), ...args], {
        cwd: binariesPath,
        env: linuxPlan?.env,
        detached: true,
        shell: false,
        stdio: output ? ['ignore', output.handle.fd, output.handle.fd] : 'ignore',
        windowsHide: false,
      })
      const earlyExit = output ? watchEarlyExit(child) : null

      try {
        await new Promise<void>((resolve, reject) => {
          child.once('spawn', resolve)
          child.once('error', reject)
        })
      } finally {
        await output?.handle.close()
      }
      child.unref()

      const failure = await earlyExit

      if (output && failure) {
        RuntimeLog.error(
          'launcher:proton',
          `Exited with ${failure}.\n${await readLaunchOutput(output.filePath)}`
        )
        sendError('proton-failed')
        return
      }

      // The game is up: begin the configured process-kill schedule, if any.
      startProcessKiller().catch((error) => {
        RuntimeLog.error('caught:core/launcher.ts', error)
      })

      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.LauncherNotification,
        {
          account,
          status: true,
        }
      )

      return

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      RuntimeLog.error('caught:core/launcher.ts', error)
    }

    sendError()
  }
}
