import type { AccountData, AccountDataRecord } from './accounts'

export type AuthCallbackResponseParam =
  | {
      accessToken: string
      data: {
        currentAccount: AccountData
        accounts: AccountDataRecord
      }
      error: null
    }
  | {
      accessToken: null
      data: null
      error: string
    }

/**
 * Progress of a Quick login attempt. The device code never leaves the main
 * process; the renderer only gets the page to open and the deadline.
 *
 * `waiting`: the Epic sign-in page is open and Penny is polling.
 * `signing-in`: approved; the account is being linked.
 * `finished`: the attempt is over — the result arrives on the response
 * channel (`AuthCallbackResponseParam`), except for `cancelled`/`expired`.
 */
export type QuickLoginStatusParam =
  | { status: 'starting' }
  | { status: 'waiting'; verificationUri: string; expiresAt: number }
  | { status: 'signing-in' }
  | { status: 'cancelled' }
  | { status: 'expired' }
  | { status: 'finished' }

export type AerialImportCallbackResponseParam = {
  /**
   * `no-file`: no Aerial Launcher data directory on this machine.
   * `nothing-new`: the file exists but every account is already linked.
   */
  status: 'success' | 'no-file' | 'nothing-new' | 'error'
  imported: number
  skipped: number
  /** Only the newly imported accounts, ready to merge into the roster. */
  accounts: AccountDataRecord | null
}

export type AntiCheatProviderCallbackResponseParam =
  | {
      account: AccountData
      data: Partial<{
        accessToken: string
        displayName: string
        provider: string | null
      }>
      error: null
    }
  | {
      account: AccountData
      data: null
      error: string
    }

export type CommonNotificationCallbackResponseParam<
  Extra = Record<string, unknown>,
> = {
  account: AccountData
  status: boolean
} & Extra

export type LauncherNotificationCallbackResponseParam =
  CommonNotificationCallbackResponseParam<{
    reason?: 'missing-install' | 'missing-proton' | 'proton-failed' | 'signed-out'
  }>

export type EpicGamesSettingsNotificationCallbackResponseParam =
  CommonNotificationCallbackResponseParam & {
    code?: string
  }

export type GenerateExchangeCodeNotificationCallbackResponseParam =
  | {
      account: AccountData
      code: string
      status: true
    }
  | {
      account: AccountData
      code: null
      status: false
    }

export type NewVersionStatusCallbackResponseParam = {
  link: string
  version: string
} | null
