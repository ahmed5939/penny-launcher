import { Authentication } from './authentication'
import { AccountsManager } from '../startup/accounts'
import { parseVenturesProfile } from '../../features/ventures/model'
import { UserError } from '../user-error'

/** Read-only. Account id in, main-process account lookup, no token leaves this file. */
export async function requestVentures(accountId: string) {
  const account = AccountsManager.getAccounts().get(accountId)
  if (!account) throw new UserError('Select a linked account.')
  const accessToken = await Authentication.verifyAccessToken(account)
  if (!accessToken) {
    throw new UserError(
      Authentication.wasConnectivityError?.(accountId)
        ? 'Could not reach Epic. Check your connection and try again.'
        : 'Epic authentication expired. Sign in again.'
    )
  }
  const response = await fetch(`https://fortnite-public-service-prod11.ol.epicgames.com/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=campaign&rvn=-1`, {
    method: 'POST', headers: { Authorization: `bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new UserError(`Could not load Ventures progress (HTTP ${response.status}). Try Refresh.`)
  return parseVenturesProfile(await response.json(), accountId)
}
