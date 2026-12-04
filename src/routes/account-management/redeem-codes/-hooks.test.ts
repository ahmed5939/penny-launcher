import type { AccountData } from '../../../types/accounts'
import type { RedeemCodesData } from '../../../state/management/redeem-code'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useRedeemCodesData } from './-hooks'
import { RedeemCodesStatus } from '../../../state/management/redeem-code'

const fixture = vi.hoisted(() => ({
  scoped: [] as Array<AccountData>,
  codes: '',
  notifications: {} as Record<string, RedeemCodesData>,
  setInitialResponse: vi.fn(),
  clearResponse: vi.fn(),
  updateCodes: vi.fn(),
}))

vi.mock('react', () => ({ useEffect: vi.fn() }))
vi.mock('../../../hooks/accounts/scope', () => ({
  useScopedAccounts: () => fixture.scoped,
}))
vi.mock('../../../hooks/management/redeem-codes', () => ({
  useGetRedeemCodesData: () => ({
    codes: fixture.codes,
    notifications: fixture.notifications,
    selectedAccounts: ['other-account', 'active-account'],
  }),
  useGetRedeemCodesActions: () => ({
    redeemCodesSetInitialResponse: fixture.setInitialResponse,
    redeemCodesClearResponse: fixture.clearResponse,
    redeemCodesUpdateCodes: fixture.updateCodes,
  }),
}))

const active = { accountId: 'active-account', displayName: 'Active' } as AccountData
const other = { accountId: 'other-account', displayName: 'Other' } as AccountData

beforeEach(() => {
  vi.clearAllMocks()
  fixture.scoped = [active]
  fixture.codes = 'ABCDE-FGHIJ\nABCDE-FGHIJ\nKLMNO-PQRST'
  fixture.notifications = {}
  vi.stubGlobal('window', { electronAPI: { redeemCodes: vi.fn() } })
})

afterEach(() => vi.unstubAllGlobals())

describe('code redemption', () => {
  it('sends the active account in single-account mode', () => {
    const form = useRedeemCodesData()
    expect(form.targetAccounts).toEqual([active])
    form.handleRedeem()
    expect(window.electronAPI.redeemCodes).toHaveBeenCalledExactlyOnceWith(
      [active], ['ABCDEFGHIJ', 'KLMNOPQRST']
    )
    expect(fixture.setInitialResponse).toHaveBeenCalledWith([active], {
      ABCDEFGHIJ: { status: RedeemCodesStatus.LOADING, value: 'ABCDEFGHIJ' },
      KLMNOPQRST: { status: RedeemCodesStatus.LOADING, value: 'KLMNOPQRST' },
    })
  })

  it('sends every account in scope in multi-account mode', () => {
    fixture.scoped = [other, active]
    useRedeemCodesData().handleRedeem()
    expect(window.electronAPI.redeemCodes).toHaveBeenCalledExactlyOnceWith(
      [other, active], ['ABCDEFGHIJ', 'KLMNOPQRST']
    )
  })

  it('does nothing when no account is in scope', () => {
    fixture.scoped = []
    const form = useRedeemCodesData()
    expect(form.isDisabledForm).toBe(true)
    form.handleRedeem()
    expect(window.electronAPI.redeemCodes).not.toHaveBeenCalled()
    expect(fixture.setInitialResponse).not.toHaveBeenCalled()
  })

  it('does not submit input containing no redeemable codes', () => {
    fixture.codes = '---\n  '
    const form = useRedeemCodesData()
    expect(form.isDisabledForm).toBe(true)
    form.handleRedeem()
    expect(window.electronAPI.redeemCodes).not.toHaveBeenCalled()
  })

  it('blocks another redemption while the previous account still has pending codes', () => {
    fixture.notifications = {
      previous: {
        account: { ...active, accountId: 'previous' },
        codes: { pending: { value: 'pending', status: RedeemCodesStatus.LOADING } },
      },
    }
    const form = useRedeemCodesData()
    expect(form.isLoading).toBe(true)
    expect(form.isClearDisabled).toBe(true)
    form.handleRedeem()
    expect(window.electronAPI.redeemCodes).not.toHaveBeenCalled()
  })
})
