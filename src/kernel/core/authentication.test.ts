import type { AccountData } from '../../types/accounts'

import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const accountId = 'a'.repeat(32)

const mocks = vi.hoisted(() => ({
  accounts: new Map<string, AccountData>(),
  oauthVerify: vi.fn(),
  getAccessTokenUsingDeviceAuth: vi.fn(),
  send: vi.fn(),
  logError: vi.fn(),
}))

vi.mock('electron', () => ({
  shell: { openExternal: vi.fn() },
}))
vi.mock('../runtime-log', () => ({
  RuntimeLog: { error: mocks.logError, info: vi.fn() },
}))
vi.mock('../startup/windows/main', () => ({
  MainWindow: {
    instance: {
      isDestroyed: () => false,
      webContents: { send: mocks.send },
    },
  },
}))
vi.mock('../startup/accounts', () => ({
  AccountsManager: {
    getAccounts: () => mocks.accounts,
    getAccountById: (id: string) => mocks.accounts.get(id),
    syncAccount: (id: string, data: Partial<AccountData>) => {
      const current = mocks.accounts.get(id)
      if (!current) return
      mocks.accounts.set(id, { ...current, ...data })
    },
  },
}))
vi.mock('../startup/data-directory', () => ({
  DataDirectory: { getAccountsFile: vi.fn() },
}))
vi.mock('./unlock', () => ({
  Unlock: { storeAccess: vi.fn() },
}))
vi.mock('../../services/endpoints/oauth', () => ({
  createAccessTokenUsingClientCredentials: vi.fn(),
  createDeviceAuthCredentials: vi.fn(),
  createDeviceAuthorization: vi.fn(),
  getAccessTokenUsingAuthorizationCode: vi.fn(),
  getAccessTokenUsingDeviceAuth: mocks.getAccessTokenUsingDeviceAuth,
  getAccessTokenUsingDeviceCode: vi.fn(),
  getAccessTokenUsingExchangeCode: vi.fn(),
  getExchangeCodeUsingAccessToken: vi.fn(),
  getExchangeCodeUsingDeviceCodeToken: vi.fn(),
  oauthVerify: mocks.oauthVerify,
}))

import { Authentication, isConnectivityError } from './authentication'

function makeAccount(overrides: Partial<AccountData> = {}): AccountData {
  return {
    accountId,
    authStatus: 'valid',
    deviceId: 'device-1',
    displayName: 'Commander',
    secret: 'secret-1',
    accessToken: 'token-1',
    ...overrides,
  }
}

function networkAxiosError(code = 'ENOTFOUND') {
  return new AxiosError(
    `connect ${code}`,
    code,
    { headers: new AxiosHeaders() },
    {}
  )
}

function httpAxiosError(status: number, data: Record<string, unknown> = {}) {
  const config = { headers: new AxiosHeaders() }

  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, {}, {
    status,
    statusText: '',
    data,
    headers: {},
    config,
  })
}

describe('isConnectivityError', () => {
  it('treats client-side Axios network and timeout errors as connectivity issues', () => {
    expect(isConnectivityError(networkAxiosError('ENOTFOUND'))).toBe(true)
    expect(isConnectivityError(networkAxiosError('ECONNABORTED'))).toBe(true)
    expect(isConnectivityError(networkAxiosError('ETIMEDOUT'))).toBe(true)
    expect(isConnectivityError(networkAxiosError('ERR_NETWORK'))).toBe(true)
  })

  it('recognizes raw Node/fetch connectivity error codes and causes', () => {
    expect(
      isConnectivityError(Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
    ).toBe(true)
    expect(
      isConnectivityError(
        new TypeError('fetch failed', {
          cause: Object.assign(new Error('dns'), { code: 'EAI_AGAIN' }),
        })
      )
    ).toBe(true)
    expect(
      isConnectivityError(
        new AggregateError(
          [Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })],
          'all failed'
        )
      )
    ).toBe(true)
  })

  it('never treats HTTP server responses (4xx/5xx/429) or cancellations as connectivity issues', () => {
    expect(isConnectivityError(httpAxiosError(400))).toBe(false)
    expect(isConnectivityError(httpAxiosError(401))).toBe(false)
    expect(isConnectivityError(httpAxiosError(429))).toBe(false)
    expect(isConnectivityError(httpAxiosError(500))).toBe(false)
    expect(isConnectivityError(httpAxiosError(503))).toBe(false)
    expect(isConnectivityError(networkAxiosError('ERR_CANCELED'))).toBe(false)
    expect(isConnectivityError(new Error('unexpected shape'))).toBe(false)
  })
})

describe('Authentication.verifyAccessToken', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.oauthVerify.mockReset()
    mocks.getAccessTokenUsingDeviceAuth.mockReset()
    mocks.accounts.clear()
    Authentication.retryDelaysMs = [0, 0]
  })

  afterEach(() => {
    Authentication.retryDelaysMs = [1_000, 2_000]
  })

  it('retries momentary client-side connectivity failures and recovers seamlessly', async () => {
    const account = makeAccount()
    mocks.accounts.set(accountId, account)

    mocks.oauthVerify
      .mockRejectedValueOnce(networkAxiosError('ENOTFOUND'))
      .mockResolvedValueOnce({
        data: { token: 'token-1', display_name: 'Commander' },
      })

    const token = await Authentication.verifyAccessToken(account)

    expect(token).toBe('token-1')
    expect(mocks.oauthVerify).toHaveBeenCalledTimes(2)
    expect(mocks.accounts.get(accountId)?.authStatus).toBe('valid')
    expect(Authentication.wasConnectivityError(accountId)).toBe(false)
  })

  it('does not mark an account invalid when connectivity stays down past retries', async () => {
    const account = makeAccount({ authStatus: 'valid', accessToken: 'token-1' })
    mocks.accounts.set(accountId, account)

    mocks.oauthVerify.mockRejectedValue(networkAxiosError('ENETUNREACH'))

    await Authentication.checkAllAccounts()

    expect(mocks.oauthVerify).toHaveBeenCalledTimes(3)
    expect(mocks.accounts.get(accountId)?.authStatus).toBe('valid')
    expect(mocks.accounts.get(accountId)?.accessToken).toBe('token-1')
    expect(Authentication.wasConnectivityError(accountId)).toBe(true)

    const syncCalls = mocks.send.mock.calls.map(([, payload]) => payload)
    expect(syncCalls[0]).toMatchObject({
      accountId,
      data: { authStatus: 'checking' },
    })
    expect(syncCalls.at(-1)).toMatchObject({
      accountId,
      data: { authStatus: 'valid' },
    })
    expect(syncCalls.some((c) => c.data.authStatus === 'invalid')).toBe(false)
  })

  it('clears an expired 401 token without marking invalid if device auth hits a network blip', async () => {
    const account = makeAccount({ authStatus: 'valid', accessToken: 'expired' })
    mocks.accounts.set(accountId, account)

    mocks.oauthVerify.mockRejectedValueOnce(httpAxiosError(401))
    mocks.getAccessTokenUsingDeviceAuth.mockRejectedValue(
      networkAxiosError('ETIMEDOUT')
    )

    const token = await Authentication.verifyAccessToken(account)

    expect(token).toBeNull()
    expect(mocks.accounts.get(accountId)?.accessToken).toBeNull()
    expect(mocks.accounts.get(accountId)?.authStatus).toBe('valid')
    expect(Authentication.wasConnectivityError(accountId)).toBe(true)

    // Once internet returns, the next call succeeds via device auth and clears the flag.
    mocks.getAccessTokenUsingDeviceAuth.mockResolvedValueOnce({
      data: { access_token: 'fresh-token', displayName: 'Commander' },
    })

    const recovered = await Authentication.verifyAccessToken(account)

    expect(recovered).toBe('fresh-token')
    expect(mocks.accounts.get(accountId)?.authStatus).toBe('valid')
    expect(Authentication.wasConnectivityError(accountId)).toBe(false)
  })

  it('marks the account invalid when device auth rejects the credentials (400 / 401)', async () => {
    for (const status of [400, 401]) {
      vi.clearAllMocks()
      const account = makeAccount({ authStatus: 'valid', accessToken: undefined })
      mocks.accounts.set(accountId, account)
      mocks.getAccessTokenUsingDeviceAuth.mockRejectedValueOnce(
        httpAxiosError(status)
      )

      const token = await Authentication.verifyAccessToken(account)

      expect(token).toBeNull()
      expect(mocks.getAccessTokenUsingDeviceAuth).toHaveBeenCalledTimes(1)
      expect(mocks.accounts.get(accountId)?.authStatus).toBe('invalid')
      expect(Authentication.wasConnectivityError(accountId)).toBe(false)
    }
  })

  it('keeps the account signed in when Epic is rate limiting or briefly down (408 / 429 / 5xx)', async () => {
    for (const status of [408, 429, 500, 503]) {
      vi.clearAllMocks()
      const account = makeAccount({ authStatus: 'valid', accessToken: undefined })
      mocks.accounts.set(accountId, account)
      mocks.getAccessTokenUsingDeviceAuth.mockRejectedValueOnce(
        httpAxiosError(status)
      )

      const token = await Authentication.verifyAccessToken(account)

      expect(token).toBeNull()
      // Server answers are not retried in a tight loop.
      expect(mocks.getAccessTokenUsingDeviceAuth).toHaveBeenCalledTimes(1)
      expect(mocks.accounts.get(accountId)?.authStatus).toBe('valid')
      expect(Authentication.wasConnectivityError(accountId)).toBe(true)
    }

    for (const status of [429, 502]) {
      vi.clearAllMocks()
      const account = makeAccount({ authStatus: 'valid', accessToken: 'token-1' })
      mocks.accounts.set(accountId, account)
      mocks.oauthVerify.mockRejectedValueOnce(httpAxiosError(status))

      const token = await Authentication.verifyAccessToken(account)

      expect(token).toBeNull()
      expect(mocks.oauthVerify).toHaveBeenCalledTimes(1)
      expect(mocks.accounts.get(accountId)?.authStatus).toBe('valid')
      expect(mocks.accounts.get(accountId)?.accessToken).toBe('token-1')
    }
  })

  it('does not let a check on old credentials overwrite a new sign-in', async () => {
    const account = makeAccount({ accessToken: undefined, secret: 'old-secret' })
    mocks.accounts.set(accountId, account)

    let rejectAuth: ((reason: unknown) => void) | undefined
    mocks.getAccessTokenUsingDeviceAuth.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectAuth = reject
        })
    )

    const stale = Authentication.verifyAccessToken(account)

    // The user signs in again while the old check is still running.
    mocks.accounts.set(
      accountId,
      makeAccount({ accessToken: 'new-token', secret: 'new-secret' })
    )
    rejectAuth?.(httpAxiosError(400))

    await expect(stale).resolves.toBeNull()
    expect(mocks.accounts.get(accountId)).toMatchObject({
      authStatus: 'valid',
      accessToken: 'new-token',
      secret: 'new-secret',
    })
  })

  it('deduplicates concurrent verifyAccessToken calls for the same account', async () => {
    const account = makeAccount({ accessToken: undefined })
    mocks.accounts.set(accountId, account)

    let resolveAuth: ((value: unknown) => void) | undefined
    mocks.getAccessTokenUsingDeviceAuth.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveAuth = resolve
        })
    )

    const p1 = Authentication.verifyAccessToken(account)
    const p2 = Authentication.verifyAccessToken(account)

    expect(mocks.getAccessTokenUsingDeviceAuth).toHaveBeenCalledTimes(1)

    resolveAuth?.({
      data: { access_token: 'shared-token', displayName: 'Commander' },
    })

    await expect(Promise.all([p1, p2])).resolves.toEqual([
      'shared-token',
      'shared-token',
    ])
  })
})
