import type { AccountData } from '../../../types/accounts'
import type { RedeemCodesData } from '../../../state/management/redeem-code'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useRedeemCodesData } from './-hooks'
import { RedeemCodesStatus } from '../../../state/management/redeem-code'

const fixture = vi.hoisted(() => ({
  primary: null as AccountData | null,
  codes: '',
  notifications: {} as Record<string, RedeemCodesData>,
  setInitialResponse: vi.fn(),
  clearResponse: vi.fn(),
  updateCodes: vi.fn(),
}))

vi.mock('react', () => ({ useEffect: vi.fn() }))
vi.mock('../../../hooks/accounts/scope', () => ({
  usePrimaryAccount: () => fixture.primary,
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

beforeEach(() => {
  vi.clearAllMocks()
  fixture.primary = active
  fixture.codes = 'ABCDE-FGHIJ\nABCDE-FGHIJ\nKLMNO-PQRST'
  fixture.notifications = {}
  vi.stubGlobal('window', { electronAPI: { redeemCodes: vi.fn() } })
})

afterEach(() => vi.unstubAllGlobals())

describe('single-account code redemption', () => {
  it('sends only the active account even when multiple accounts are in scope', () => {
    const form = useRedeemCodesData()
    expect(form.selectedAccount).toBe(active)
    form.handleRedeem()
    expect(window.electronAPI.redeemCodes).toHaveBeenCalledExactlyOnceWith(
      [active], ['ABCDEFGHIJ', 'KLMNOPQRST']
    )
    expect(fixture.setInitialResponse).toHaveBeenCalledWith([active], {
      ABCDEFGHIJ: { status: RedeemCodesStatus.LOADING, value: 'ABCDEFGHIJ' },
      KLMNOPQRST: { status: RedeemCodesStatus.LOADING, value: 'KLMNOPQRST' },
    })
  })

  it('uses the newly active account after switching', () => {
    useRedeemCodesData()
    const next = { accountId: 'other-account', displayName: 'Other' } as AccountData
    fixture.primary = next
    useRedeemCodesData().handleRedeem()
    expect(window.electronAPI.redeemCodes).toHaveBeenCalledExactlyOnceWith(
      [next], ['ABCDEFGHIJ', 'KLMNOPQRST']
    )
  })

  it('does not fall back to scoped accounts when no active account is available', () => {
    fixture.primary = null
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
