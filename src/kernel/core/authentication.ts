import { RuntimeLog } from '../runtime-log'
import type { CommonErrorResponse } from '../../types/services/errors'
import type {
  AccountData,
  AccountDataRecord,
  SyncAccountDataResponse,
} from '../../types/accounts'
import type { AuthenticationByDeviceProperties } from '../../types/authentication'
import type {
  EpicGamesSettingsNotificationCallbackResponseParam,
  GenerateExchangeCodeNotificationCallbackResponseParam,
  QuickLoginStatusParam,
} from '../../types/preload'

import { isAxiosError } from 'axios'
import { shell } from 'electron'

import { ElectronAPIEventKeys } from '../../config/constants/main-process'
import { nintendoSwitchGameClient } from '../../config/fortnite/clients'

import { MainWindow } from '../startup/windows/main'
import { AccountsManager } from '../startup/accounts'
import { DataDirectory } from '../startup/data-directory'
import { Unlock } from './unlock'

import {
  createAccessTokenUsingClientCredentials,
  createDeviceAuthCredentials,
  createDeviceAuthorization,
  getAccessTokenUsingAuthorizationCode,
  getAccessTokenUsingDeviceAuth,
  getAccessTokenUsingDeviceCode,
  getAccessTokenUsingExchangeCode,
  getExchangeCodeUsingAccessToken,
  getExchangeCodeUsingDeviceCodeToken,
  oauthVerify,
} from '../../services/endpoints/oauth'

import { LauncherAuthError } from '../../lib/validations/schemas/fortnite/auth'
import { accountDataSchema } from '../../lib/validations/schemas/accounts'

const connectivityErrorCodes = new Set([
  'ECONNABORTED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EAI_NODATA',
  'ENETDOWN',
  'ENETUNREACH',
  'EHOSTDOWN',
  'EHOSTUNREACH',
  'ECONNREFUSED',
  'ECONNRESET',
  'EPIPE',
  'ENOTCONN',
  'ERR_NETWORK',
  'ERR_INTERNET_DISCONNECTED',
  'ERR_NAME_NOT_RESOLVED',
  'ERR_CONNECTION_RESET',
  'ERR_CONNECTION_REFUSED',
  'ERR_CONNECTION_TIMED_OUT',
  'ERR_NETWORK_CHANGED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
])

const connectivityRetryDelaysMs = [1_000, 2_000]
const fastFailureThresholdMs = 5_000

export function isConnectivityError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }

  const record = error as {
    code?: unknown
    status?: unknown
    response?: { status?: unknown } | null
    cause?: unknown
    errors?: Array<unknown>
  }

  // Any HTTP response from the server means connectivity succeeded and the
  // server itself returned an error (400, 401, 429, 5xx, etc.).
  if (record.response != null || typeof record.status === 'number') {
    return false
  }

  if (record.code === 'ERR_CANCELED') {
    return false
  }

  if (isAxiosError(error) && !error.response) {
    return true
  }

  if (
    typeof record.code === 'string' &&
    connectivityErrorCodes.has(record.code)
  ) {
    return true
  }

  if (record.cause && isConnectivityError(record.cause)) {
    return true
  }

  if (
    Array.isArray(record.errors) &&
    record.errors.length > 0 &&
    record.errors.every((entry) => isConnectivityError(entry))
  ) {
    return true
  }

  return false
}

/**
 * Failures that say nothing about the saved credentials: the network is down,
 * or Epic is rate limiting or briefly unavailable. Only a real rejection of
 * the credentials should sign an account out.
 */
function isTemporaryFailure(error: unknown) {
  const status = (error as { response?: { status?: unknown } } | null)
    ?.response?.status

  return (
    isConnectivityError(error) ||
    status === 408 ||
    status === 429 ||
    (typeof status === 'number' && status >= 500)
  )
}

async function runWithConnectivityRetry<Result>(
  operation: () => Promise<Result>,
  retryDelaysMs: ReadonlyArray<number> = connectivityRetryDelaysMs
): Promise<Result> {
  for (let attempt = 0; ; attempt += 1) {
    const startedAt = Date.now()

    try {
      return await operation()
    } catch (error) {
      const elapsedMs = Date.now() - startedAt
      const delayMs = retryDelaysMs[attempt]

      if (
        !isConnectivityError(error) ||
        delayMs === undefined ||
        elapsedMs >= fastFailureThresholdMs
      ) {
        throw error
      }

      await new Promise<void>((resolve) => setTimeout(resolve, delayMs))
    }
  }
}

export class Authentication {
  private static pendingVerifications = new Map<
    string,
    Promise<string | null>
  >()
  private static connectivityFailures = new Set<string>()
  static retryDelaysMs: ReadonlyArray<number> = connectivityRetryDelaysMs

  static wasConnectivityError(accountId: string) {
    return Authentication.connectivityFailures.has(accountId)
  }

  static async authorization(code: string) {
    try {
      const responseAuthorization =
        await getAccessTokenUsingAuthorizationCode(code)
      const responseDevice =
        await Authentication.generateDeviceAuthCredencials(
          ElectronAPIEventKeys.ResponseAuthWithAuthorization,
          {
            accessToken: responseAuthorization.data.access_token,
            accountId: responseAuthorization.data.account_id,
          }
        )

      const accountData = {
        accessToken: responseAuthorization.data.access_token,
        accountId: responseAuthorization.data.account_id,
        deviceId: responseDevice?.deviceId,
        displayName: responseAuthorization.data.displayName,
        secret: responseDevice?.secret,
      } as {
        accessToken: string
        accountId: string
        deviceId: string
        displayName: string
        secret: string
      }

      accountDataSchema.parse(accountData)

      if (responseDevice) {
        await Authentication.registerAccount(
          ElectronAPIEventKeys.ResponseAuthWithAuthorization,
          accountData
        )
        await Authentication.createStoreAccess(accountData)

        return
      }
    } catch (error) {
      return Authentication.responseError({
        key: ElectronAPIEventKeys.ResponseAuthWithAuthorization,
        error,
      })
    }

    MainWindow.instance.webContents.send(
      ElectronAPIEventKeys.ResponseAuthWithAuthorization,
      {
        accessToken: null,
        data: null,
        error: LauncherAuthError.login,
      }
    )
  }

  static async device(data: AuthenticationByDeviceProperties) {
    try {
      const responseDevice = await getAccessTokenUsingDeviceAuth(data)

      const accountData = {
        accessToken: responseDevice.data.access_token,
        accountId: responseDevice.data.account_id,
        deviceId: data.deviceId,
        displayName: responseDevice.data.displayName,
        secret: data.secret,
      } as {
        accessToken: string
        accountId: string
        deviceId: string
        displayName: string
        secret: string
      }

      accountDataSchema.parse(accountData)

      await Authentication.registerAccount(
        ElectronAPIEventKeys.ResponseAuthWithDevice,
        accountData
      )
      await Authentication.createStoreAccess(accountData)
    } catch (error) {
      Authentication.responseError({
        key: ElectronAPIEventKeys.ResponseAuthWithDevice,
        error,
      })
    }
  }

  static async exchange(code: string) {
    await Authentication.linkWithExchangeCode(
      code,
      ElectronAPIEventKeys.ResponseAuthWithExchange
    )
  }

  /**
   * Turns an exchange code into a linked account: default-client tokens,
   * fresh device auth credentials, saved, then reported on `key`. Shared by
   * the exchange code form and Quick login.
   */
  static async linkWithExchangeCode(
    code: string,
    key: ElectronAPIEventKeys
  ) {
    try {
      const responseExchange = await getAccessTokenUsingExchangeCode(code)
      const responseDevice =
        await Authentication.generateDeviceAuthCredencials(key, {
          accessToken: responseExchange.data.access_token,
          accountId: responseExchange.data.account_id,
        })

      const accountData = {
        accessToken: responseExchange.data.access_token,
        accountId: responseExchange.data.account_id,
        deviceId: responseDevice?.deviceId,
        displayName: responseExchange.data.displayName,
        secret: responseDevice?.secret,
      } as {
        accessToken: string
        accountId: string
        deviceId: string
        displayName: string
        secret: string
      }

      accountDataSchema.parse(accountData)

      if (responseDevice) {
        await Authentication.registerAccount(key, accountData)
        await Authentication.createStoreAccess(accountData)

        return
      }
    } catch (error) {
      return Authentication.responseError({
        key,
        error,
      })
    }

    MainWindow.instance.webContents.send(key, {
      accessToken: null,
      data: null,
      error: LauncherAuthError.login,
    })
  }

  static async generateExchangeCode(account: AccountData) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)

      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.ResponseGenerateExchangeCode,
          {
            account,
            status: false,
            code: null,
          } as GenerateExchangeCodeNotificationCallbackResponseParam
        )

        return
      }

      const exchange = await getExchangeCodeUsingAccessToken(accessToken)

      if (exchange.data.code) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.ResponseGenerateExchangeCode,
          {
            account,
            status: true,
            code: exchange.data.code,
          } as GenerateExchangeCodeNotificationCallbackResponseParam
        )

        return
      }

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      RuntimeLog.error('caught:core/authentication.ts', error)
    }

    MainWindow.instance.webContents.send(
      ElectronAPIEventKeys.ResponseGenerateExchangeCode,
      {
        account,
        status: false,
        code: null,
      } as GenerateExchangeCodeNotificationCallbackResponseParam
    )
  }

  static async openEpicGamesSettings(account: AccountData) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)

      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.OpenEpicGamesSettingsNotification,
          {
            account,
            status: false,
          }
        )

        return
      }

      const exchange = await getExchangeCodeUsingAccessToken(accessToken)

      if (exchange.data.code) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.OpenEpicGamesSettingsNotification,
          {
            account,
            code: exchange.data.code,
            status: true,
          } as EpicGamesSettingsNotificationCallbackResponseParam
        )

        return
      }

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      RuntimeLog.error('caught:core/authentication.ts', error)
    }

    MainWindow.instance.webContents.send(
      ElectronAPIEventKeys.OpenEpicGamesSettingsNotification,
      {
        account,
        status: false,
      }
    )
  }

  static async verifyAccessToken(account: AccountData) {
    const existing = Authentication.pendingVerifications.get(account.accountId)

    if (existing) {
      return existing
    }

    const verification = Authentication.performVerifyAccessToken(
      account
    ).finally(() => {
      if (
        Authentication.pendingVerifications.get(account.accountId) ===
        verification
      ) {
        Authentication.pendingVerifications.delete(account.accountId)
      }
    })

    Authentication.pendingVerifications.set(account.accountId, verification)

    return verification
  }

  private static async performVerifyAccessToken(account: AccountData) {
    const currentAccount =
      AccountsManager.getAccountById(account.accountId) ?? account

    Authentication.connectivityFailures.delete(currentAccount.accountId)

    const sendSync = (data: Partial<AccountData>) => {
      const window = MainWindow.instance

      if (window && !window.isDestroyed()) {
        window.webContents.send(ElectronAPIEventKeys.SyncAccessToken, {
          data,
          accountId: currentAccount.accountId,
        } as SyncAccountDataResponse)
      }
    }

    // A sign-in can replace the credentials while this check is in flight.
    // Its result then belongs to the old credentials and must not be saved.
    const credentialsReplaced = () => {
      const latest = AccountsManager.getAccountById(currentAccount.accountId)

      return (
        latest !== undefined &&
        (latest.deviceId !== currentAccount.deviceId ||
          latest.secret !== currentAccount.secret)
      )
    }

    const syncAccessToken = (data: {
      accessToken: string | null
      authStatus: 'valid' | 'invalid'
      displayName: string
    }) => {
      if (credentialsReplaced()) return

      const newData = {
        ...data,
        displayName: data.displayName ?? currentAccount.displayName,
      }

      AccountsManager.syncAccount(currentAccount.accountId, data)
      sendSync(newData)
    }

    const preserveOnTemporaryFailure = () => {
      if (credentialsReplaced()) return

      Authentication.connectivityFailures.add(currentAccount.accountId)
      const latestAccount =
        AccountsManager.getAccountById(currentAccount.accountId) ??
        currentAccount
      const fallbackStatus =
        latestAccount.authStatus && latestAccount.authStatus !== 'checking'
          ? latestAccount.authStatus
          : 'unknown'

      sendSync({
        authStatus: fallbackStatus,
        displayName: latestAccount.displayName,
      })
    }

    const generateAccessToken = async () => {
      const response = await runWithConnectivityRetry(
        () => getAccessTokenUsingDeviceAuth(currentAccount),
        Authentication.retryDelaysMs
      )
      const accessToken = response.data.access_token ?? null

      syncAccessToken({
        accessToken,
        authStatus: 'valid',
        displayName: response.data.displayName,
      })

      return accessToken
    }

    const existingAccessToken = currentAccount.accessToken

    if (!existingAccessToken) {
      try {
        return await generateAccessToken()
      } catch (error) {
        RuntimeLog.error('caught:core/authentication.ts', error)

        if (isTemporaryFailure(error)) {
          preserveOnTemporaryFailure()

          return null
        }

        syncAccessToken({
          accessToken: null,
          authStatus: 'invalid',
          displayName: currentAccount.displayName,
        })

        return null
      }
    }

    try {
      const response = await runWithConnectivityRetry(
        () => oauthVerify(existingAccessToken),
        Authentication.retryDelaysMs
      )
      const accessToken = response.data.token ?? null

      syncAccessToken({
        accessToken,
        authStatus: 'valid',
        displayName: response.data.display_name,
      })

      return accessToken
    } catch (error) {
      if (
        (error as Record<string, { status: number }>).response?.status === 401
      ) {
        // Confirmed expired access token: drop it locally so the next check
        // goes straight to device auth, without flagging the account signed out
        // unless device auth itself rejects the credentials.
        if (!credentialsReplaced()) {
          AccountsManager.syncAccount(currentAccount.accountId, {
            accessToken: null,
          })
        }

        try {
          return await generateAccessToken()
        } catch (innerError) {
          RuntimeLog.error('caught:core/authentication.ts', innerError)

          if (isTemporaryFailure(innerError)) {
            preserveOnTemporaryFailure()

            return null
          }
        }
      } else if (isTemporaryFailure(error)) {
        RuntimeLog.error('caught:core/authentication.ts', error)
        preserveOnTemporaryFailure()

        return null
      }
    }

    syncAccessToken({
      accessToken: null,
      authStatus: 'invalid',
      displayName: currentAccount.displayName,
    })

    return null
  }

  static async checkAllAccounts() {
    const accounts = [...AccountsManager.getAccounts().values()]

    for (const account of accounts) {
      const window = MainWindow.instance

      if (window && !window.isDestroyed()) {
        window.webContents.send(ElectronAPIEventKeys.SyncAccessToken, {
          accountId: account.accountId,
          data: { authStatus: 'checking' },
        } as SyncAccountDataResponse)
      }
    }

    await Promise.allSettled(
      accounts.map((account) => Authentication.verifyAccessToken(account))
    )
  }

  private static async createStoreAccess(accountData: AccountData) {
    try {
      const newAccessToken =
        await Authentication.verifyAccessToken(accountData)

      if (newAccessToken) {
        await Unlock.storeAccess({
          accessToken: newAccessToken,
          accountId: accountData.accountId,
        })
      }
    } catch (error) {
      RuntimeLog.error('caught:core/authentication.ts', error)
    }
  }

  private static async registerAccount(
    eventKey: ElectronAPIEventKeys,
    data: {
      accessToken: string
      accountId: string
      deviceId: string
      displayName: string
      secret: string
    }
  ) {
    const { accountId, deviceId, displayName, secret } = data
    Authentication.connectivityFailures.delete(accountId)
    const newData: AccountData = {
      accountId,
      authStatus: 'valid',
      deviceId,
      displayName,
      secret,
      provider: undefined,
      accessToken: undefined,
    }

    await AccountsManager.add({
      accountId,
      deviceId,
      displayName,
      secret,
    })

    // A check still running on the old credentials must not answer for the
    // new ones. Later callers start a fresh check.
    Authentication.pendingVerifications.delete(accountId)

    const { accounts } = await DataDirectory.getAccountsFile()
    const accountList = accounts.reduce((accumulator, current) => {
      accumulator[current.accountId] = AccountsManager.toRenderer(current)

      return accumulator
    }, {} as AccountDataRecord)

    MainWindow.instance.webContents.send(eventKey, {
      data: {
        currentAccount: AccountsManager.toRenderer(newData),
        accounts: accountList,
      },
      accessToken: null,
      error: null,
    })
  }

  private static async generateDeviceAuthCredencials(
    key: ElectronAPIEventKeys,
    {
      accessToken,
      accountId,
    }: {
      accessToken: string
      accountId: string
    }
  ) {
    try {
      const response = await createDeviceAuthCredentials({
        accessToken,
        accountId,
      })

      return response.data
    } catch (error) {
      Authentication.responseError({
        key,
        error,
      })
    }

    return null
  }

  static responseError({
    error,
    key,
  }: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    error: any
    key: ElectronAPIEventKeys
  }) {
    MainWindow.instance.webContents.send(key, {
      accessToken: null,
      data: null,
      error:
        (error.response?.data as CommonErrorResponse)?.errorMessage ??
        LauncherAuthError.login,
    })
  }
}

/**
 * Quick login: Epic's device code grant, the same flow Penny's Discord bot
 * uses for `/login` → Quick.
 *
 * A Switch-client bootstrap token opens a device authorization; the user
 * approves it on epicgames.com while Penny polls; the resulting Switch token
 * is swapped for an exchange code, which links the account exactly like the
 * exchange code form does (default client, fresh device auth). Nothing to
 * paste, and no password ever passes through Penny.
 *
 * One attempt at a time: starting again or cancelling aborts the previous
 * poll. The device code stays in this process and is never logged.
 */
export class QuickLogin {
  private static attempt: AbortController | null = null

  static cancel() {
    if (!QuickLogin.attempt) {
      return
    }

    QuickLogin.attempt.abort()
    QuickLogin.attempt = null
    QuickLogin.status({ status: 'cancelled' })
  }

  static async start() {
    QuickLogin.attempt?.abort()

    const attempt = new AbortController()
    const { signal } = attempt
    const isCurrent = () => QuickLogin.attempt === attempt && !signal.aborted

    QuickLogin.attempt = attempt
    QuickLogin.status({ status: 'starting' })

    try {
      const bootstrap = await createAccessTokenUsingClientCredentials({
        authorization: nintendoSwitchGameClient.auth,
      })

      if (!isCurrent()) {
        return
      }

      const { data: authorization } = await createDeviceAuthorization(
        bootstrap.data.access_token,
        { signal }
      )
      const verificationUri = QuickLogin.safeVerificationUri(
        authorization.verification_uri_complete
      )

      if (!authorization.device_code || !verificationUri) {
        throw new Error('Epic returned an incomplete device authorization')
      }

      const expiresInSeconds = Math.min(
        authorization.expires_in > 0 ? authorization.expires_in : 300,
        quickLoginMaxSeconds
      )
      const expiresAt = Date.now() + expiresInSeconds * 1_000

      void shell.openExternal(verificationUri)
      QuickLogin.status({ status: 'waiting', verificationUri, expiresAt })

      const switchToken = await QuickLogin.poll({
        deviceCode: authorization.device_code,
        expiresAt,
        intervalSeconds:
          authorization.interval > 0
            ? authorization.interval
            : quickLoginDefaultIntervalSeconds,
        signal,
      })

      if (!isCurrent()) {
        return
      }

      if (!switchToken) {
        QuickLogin.attempt = null
        QuickLogin.status({ status: 'expired' })

        return
      }

      QuickLogin.status({ status: 'signing-in' })

      const exchange = await getExchangeCodeUsingDeviceCodeToken(
        switchToken,
        { signal }
      )

      if (!isCurrent()) {
        return
      }

      if (!exchange.data.code) {
        throw new Error('Epic returned no exchange code')
      }

      // Past this point the account is being written; cancel is a no-op.
      QuickLogin.attempt = null

      await Authentication.linkWithExchangeCode(
        exchange.data.code,
        ElectronAPIEventKeys.ResponseAuthWithQuickLogin
      )
    } catch (error) {
      if (!isCurrent()) {
        return
      }

      QuickLogin.attempt = null
      RuntimeLog.error(
        'caught:core/authentication.ts quick login',
        QuickLogin.describeError(error)
      )
      Authentication.responseError({
        key: ElectronAPIEventKeys.ResponseAuthWithQuickLogin,
        error,
      })
    }

    QuickLogin.status({ status: 'finished' })
  }

  /**
   * Resolves with the Switch access token once the user approves, or null
   * when the attempt expires or is aborted. Denial and other terminal errors
   * throw.
   */
  private static async poll({
    deviceCode,
    expiresAt,
    intervalSeconds,
    signal,
  }: {
    deviceCode: string
    expiresAt: number
    intervalSeconds: number
    signal: AbortSignal
  }) {
    let interval = intervalSeconds

    while (!signal.aborted) {
      await wait(interval * 1_000, signal)

      if (signal.aborted || Date.now() >= expiresAt) {
        return null
      }

      try {
        const response = await getAccessTokenUsingDeviceCode(deviceCode, {
          signal,
        })

        if (!response.data.access_token) {
          throw new Error('Epic returned no access token')
        }

        return response.data.access_token
      } catch (error) {
        if (signal.aborted) {
          return null
        }

        if (!isAxiosError(error)) {
          throw error
        }

        // No response: a network blip, not an answer. Keep going until the
        // deadline.
        if (!error.response) {
          continue
        }

        const errorCode =
          (error.response.data as Partial<CommonErrorResponse> | undefined)
            ?.errorCode ?? ''

        if (
          errorCode.endsWith('authorization_pending') ||
          errorCode === 'errors.com.epicgames.not_found'
        ) {
          continue
        }

        if (errorCode.endsWith('slow_down')) {
          interval += 5

          continue
        }

        if (errorCode.includes('expired')) {
          return null
        }

        throw error
      }
    }

    return null
  }

  /**
   * Only ever hand the OS an https epicgames.com page.
   */
  private static safeVerificationUri(value: unknown) {
    if (typeof value !== 'string') {
      return null
    }

    try {
      const url = new URL(value)
      const host = url.hostname.toLowerCase()

      if (
        url.protocol === 'https:' &&
        (host === 'epicgames.com' || host.endsWith('.epicgames.com'))
      ) {
        return url.toString()
      }
    } catch {
      // Not a URL.
    }

    return null
  }

  /**
   * Axios errors carry the request (Authorization header, device code) —
   * log only what explains the failure.
   */
  private static describeError(error: unknown) {
    if (isAxiosError(error)) {
      const data = error.response?.data as
        | Partial<CommonErrorResponse>
        | undefined

      return {
        message: error.message,
        status: error.response?.status,
        errorCode: data?.errorCode,
      }
    }

    return error instanceof Error ? error.message : String(error)
  }

  private static status(value: QuickLoginStatusParam) {
    MainWindow.instance.webContents.send(
      ElectronAPIEventKeys.QuickLoginStatus,
      value
    )
  }
}

const quickLoginDefaultIntervalSeconds = 10
const quickLoginMaxSeconds = 15 * 60

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, ms)

    signal.addEventListener('abort', done, { once: true })
  })
}
