import { canLaunchGame } from './platform'
import * as worldInventoryActions from './preload-actions/world-inventory'
import * as automationRewardsActions from './preload-actions/automation-rewards'
// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts

import { contextBridge } from 'electron'
import type {
  AppearanceTheme,
  ResolvedAppearanceTheme,
} from '../types/window'

import * as accountExtrasActions from './preload-actions/account-extras'
import * as accountHealthActions from './preload-actions/account-health'
import * as accountsActions from './preload-actions/accounts'
import * as alertsActions from './preload-actions/alerts'
import * as authenticationActions from './preload-actions/authentication'
import * as autoLlamasActions from './preload-actions/auto-llamas'
import * as autoDailyRerollActions from './preload-actions/auto-daily-reroll'
import * as autoPinUrnsActions from './preload-actions/auto-pin-urns'
import * as automationsActions from './preload-actions/automation'
import * as customizableMenuActions from './preload-actions/customizable-menu'
import * as eventActions from './preload-actions/events'
import * as expeditionsActions from './preload-actions/expeditions'
import * as fnLaunchActions from './preload-actions/fn-launch'
import * as friendsManagerActions from './preload-actions/friends-manager'
import * as gameInstallActions from './preload-actions/game-install'
import * as generalActions from './preload-actions/general'
import * as giftsInformationActions from './preload-actions/gifts-information'
import * as shellActions from './preload-actions/shell'
import * as inventoryActions from './preload-actions/inventory'
import * as islandsActions from './preload-actions/islands'
import * as collectionBookActions from './preload-actions/collection-book'
import * as rareItemFinderActions from './preload-actions/rare-item-finder'
import * as sixthPerksActions from './preload-actions/sixth-perks'
import * as openLlamasActions from './preload-actions/open-llamas'
import * as venturesActions from './preload-actions/ventures'
import * as questHistoryActions from './preload-actions/quest-history'
import * as itemActionsActions from './preload-actions/item-actions'
import * as itemDatabaseActions from './preload-actions/item-database'
import * as launcherActions from './preload-actions/launcher'
import * as leaderboardActions from './preload-actions/leaderboard'
import * as libraryActions from './preload-actions/library'
import * as lockerActions from './preload-actions/locker'
import * as spritesActions from './preload-actions/sprites'
import * as loadoutsActions from './preload-actions/loadouts'
import * as matchmakingActions from './preload-actions/matchmaking'
import * as mcpActions from './preload-actions/mcp'
import * as partyActions from './preload-actions/party'
import * as pennydbMissionsActions from './preload-actions/pennydb-missions'
import * as playtimeActions from './preload-actions/playtime'
import * as presenceActions from './preload-actions/presence'
import * as accountSecurityActions from './preload-actions/account-security'
import * as rankedActions from './preload-actions/ranked'
import * as tournamentsActions from './preload-actions/tournaments'
import * as brStatsActions from './preload-actions/br-stats'
import * as gameNewsActions from './preload-actions/game-news'
import * as epicStoreActions from './preload-actions/epic-store'
import * as rewindActions from './preload-actions/rewind'
import * as fileTweaksActions from './preload-actions/file-tweaks'
import * as outpostActions from './preload-actions/outpost'
import * as pluginsActions from './preload-actions/plugins'
import * as questsActions from './preload-actions/quests'
import * as redeemCodesActions from './preload-actions/redeem-codes'
import * as requestActions from './preload-actions/requests'
import * as scheduleActions from './preload-actions/schedules'
import * as serverStatusActions from './preload-actions/server-status'
import * as settingsActions from './preload-actions/settings'
import * as shopActions from './preload-actions/shop'
import * as squadsActions from './preload-actions/squads'
import * as timelineActions from './preload-actions/timeline'
import * as vbucksInformationActions from './preload-actions/vbucks-information'
import * as xpBoostsActions from './preload-actions/xpboosts'
import * as worldInfoActions from './preload-actions/world-info'

const argument = (name: string) =>
  process.argv
    .find((value) => value.startsWith(`--${name}=`))
    ?.slice(name.length + 3)

const sourceArgument = argument('penny-theme-source')
const resolvedArgument = argument('penny-theme')

const initialAppearance = {
  source: (
    sourceArgument === 'light' || sourceArgument === 'system'
      ? sourceArgument
      : 'dark'
  ) as AppearanceTheme,
  resolved: (resolvedArgument === 'light' ? 'light' : 'dark') as
    ResolvedAppearanceTheme,
}

export const availableElectronAPIs = {
  supportsLocalGame: process.platform === 'win32',
  supportsGameLaunch: canLaunchGame,
  initialAppearance,
  ...accountExtrasActions,
  ...accountHealthActions,
  ...accountsActions,
  ...alertsActions,
  ...authenticationActions,
  ...autoLlamasActions,
  ...automationRewardsActions,
  ...autoDailyRerollActions,
  ...automationsActions,
  ...customizableMenuActions,
  ...autoPinUrnsActions,
  ...eventActions,
  ...expeditionsActions,
  ...fnLaunchActions,
  ...friendsManagerActions,
  ...gameInstallActions,
  ...generalActions,
  ...giftsInformationActions,
  ...shellActions,
  ...inventoryActions,
  ...islandsActions,
  ...worldInventoryActions,
  ...collectionBookActions,
  ...rareItemFinderActions,
  ...sixthPerksActions,
  ...openLlamasActions,
  ...venturesActions,
  ...questHistoryActions,
  ...itemActionsActions,
  ...itemDatabaseActions,
  ...launcherActions,
  ...leaderboardActions,
  ...libraryActions,
  ...loadoutsActions,
  ...lockerActions,
  ...spritesActions,
  ...partyActions,
  ...pennydbMissionsActions,
  ...playtimeActions,
  ...presenceActions,
  ...accountSecurityActions,
  ...rankedActions,
  ...tournamentsActions,
  ...brStatsActions,
  ...gameNewsActions,
  ...epicStoreActions,
  ...rewindActions,
  ...fileTweaksActions,
  ...outpostActions,
  ...pluginsActions,
  ...questsActions,
  ...redeemCodesActions,
  ...matchmakingActions,
  ...mcpActions,
  ...requestActions,
  ...scheduleActions,
  ...serverStatusActions,
  ...settingsActions,
  ...shopActions,
  ...squadsActions,
  ...timelineActions,
  ...vbucksInformationActions,
  ...xpBoostsActions,
  ...worldInfoActions,
} as const

contextBridge.exposeInMainWorld('electronAPI', availableElectronAPIs)
