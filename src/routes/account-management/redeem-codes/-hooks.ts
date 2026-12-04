import type { ChangeEventHandler } from 'react'

import { useEffect } from 'react'

import { usePrimaryAccount } from '../../../hooks/accounts/scope'

import {
  listenForRedeemCodes,
  RedeemCodesCodeData,
  RedeemCodesStatus,
} from '../../../state/management/redeem-code'

import {
  useGetRedeemCodesActions,
  useGetRedeemCodesData,
} from '../../../hooks/management/redeem-codes'

import { parseRedeemCodes } from '../../../lib/parsers/texts'

export function useRedeemCodesData() {
  const {
    codes,
    notifications,
  } = useGetRedeemCodesData()
  const {
    redeemCodesClearResponse,
    redeemCodesSetInitialResponse,
    redeemCodesUpdateCodes,
  } = useGetRedeemCodesActions()
  const selectedAccount = usePrimaryAccount()

  const newNotifications = Object.values(notifications)
  // Keep a pending redemption locked even if the active account changes.
  const isLoading = newNotifications.some((item) =>
    Object.values(item.codes).some(
      (code) => code.status === RedeemCodesStatus.LOADING
    )
  )
  const isDisabledForm =
    !selectedAccount ||
    isLoading ||
    parseRedeemCodes(codes).length === 0
  const isClearDisabled =
    isLoading || (codes.trim().length === 0 && newNotifications.length === 0)

  useEffect(listenForRedeemCodes, [])

  const handleRedeem = () => {
    if (isDisabledForm || !selectedAccount) {
      return
    }

    const currentCodes = parseRedeemCodes(codes)
    const codeRecord = currentCodes.reduce(
      (accumulator, currentCode) => {
        accumulator[currentCode] = {
          status: RedeemCodesStatus.LOADING,
          value: currentCode,
        }

        return accumulator
      },
      {} as Record<string, RedeemCodesCodeData>
    )

    // Redeem always targets the active account, including in multi-account mode.
    const targetAccounts = [selectedAccount]
    redeemCodesSetInitialResponse(targetAccounts, codeRecord)

    window.electronAPI.redeemCodes(targetAccounts, currentCodes)
  }
  const handleClearForm = () => {
    redeemCodesUpdateCodes('')
    redeemCodesClearResponse()
  }
  const handleUpdateCodes: ChangeEventHandler<HTMLTextAreaElement> = (
    event
  ) => {
    redeemCodesUpdateCodes(event.target.value ?? '')
  }

  return {
    codes,
    isClearDisabled,
    isDisabledForm,
    isLoading,
    selectedAccount,
    notifications: newNotifications,

    handleClearForm,
    handleRedeem,
    handleUpdateCodes,
  }
}
