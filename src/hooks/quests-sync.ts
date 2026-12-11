import { useEffect, useRef } from 'react'

import { invalidateAccountResourceCache } from '../components/page/account-resource'
import { useDocumentVisible } from './ui/document-visibility'

type QuestsUpdatedListener = (accountId: string) => void
type QuestsCacheInvalidator = (accountId?: string) => void

const listeners = new Set<QuestsUpdatedListener>()
const cacheInvalidators = new Set<QuestsCacheInvalidator>()
let ipcSubscription: { removeListener: () => void } | null = null

export function utcDayKey(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10)
}

export function registerQuestsCacheInvalidator(
  invalidator: QuestsCacheInvalidator
): () => void {
  cacheInvalidators.add(invalidator)
  return () => {
    cacheInvalidators.delete(invalidator)
  }
}

export function invalidateQuestsResourceCache(accountId?: string) {
  invalidateAccountResourceCache('home.quests', accountId)
  invalidateAccountResourceCache('stw.quests', accountId)
  for (const invalidator of [...cacheInvalidators]) {
    invalidator(accountId)
  }
}

function emitQuestsUpdated(accountId: string) {
  invalidateQuestsResourceCache(accountId)
  for (const listener of [...listeners]) {
    listener(accountId)
  }
}

export function subscribeQuestsUpdated(
  listener: QuestsUpdatedListener
): () => void {
  listeners.add(listener)

  if (!ipcSubscription && typeof window !== 'undefined') {
    ipcSubscription =
      window.electronAPI?.notificationQuestsUpdated?.(async ({ accountId }) => {
        emitQuestsUpdated(accountId)
      }) ?? null
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && ipcSubscription) {
      ipcSubscription.removeListener()
      ipcSubscription = null
    }
  }
}

/**
 * Refreshes quest views automatically when:
 * - the main process confirms a quest update (`ClientQuestLogin`) or reroll
 *   for `accountId`, or
 * - the UTC daily-reset day rolls over while the app is visible (or upon
 *   returning from tray / waking from sleep).
 */
export function useQuestsAutoRefresh(
  accountId: string | null,
  refresh: () => void
) {
  const visible = useDocumentVisible()
  const refreshRef = useRef(refresh)
  refreshRef.current = refresh

  const lastUtcDayRef = useRef<string>(utcDayKey(Date.now()))
  const lastAccountIdRef = useRef<string | null>(accountId)

  if (lastAccountIdRef.current !== accountId) {
    lastAccountIdRef.current = accountId
    lastUtcDayRef.current = utcDayKey(Date.now())
  }

  useEffect(() => {
    if (!accountId) return

    return subscribeQuestsUpdated((updatedAccountId) => {
      if (updatedAccountId !== accountId) return
      lastUtcDayRef.current = utcDayKey(Date.now())
      refreshRef.current()
    })
  }, [accountId])

  useEffect(() => {
    if (!accountId || !visible) return

    const checkRollover = () => {
      const today = utcDayKey(Date.now())
      if (today === lastUtcDayRef.current) return
      lastUtcDayRef.current = today
      invalidateQuestsResourceCache(accountId)
      refreshRef.current()
    }

    checkRollover()
    const interval = window.setInterval(checkRollover, 30_000)
    return () => window.clearInterval(interval)
  }, [accountId, visible])
}
