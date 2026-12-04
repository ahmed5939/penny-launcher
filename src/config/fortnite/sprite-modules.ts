/**
 * Each sprite season has its own Magpie module and Sprite Dust balance.
 * IDs come from the game's MagpieEntitlementRewardDefinition assets:
 * MorningBellItems_OrangeRemote, MorningBellItems_CosmicThunder and
 * MorningBellItems_Delilah. Catalogue versions below answered Epic's live
 * endpoint; the reward's version 999 sentinel is not a catalogue version.
 */
export const spriteModules = [
  { id: '70329e8f-f377-4a73-90cf-76b7ace87a07', season: 'c7s3', label: 'Ch. 7 S3', catalogVersion: 13 },
  { id: '828c9446-3eb8-497e-a282-d95b92243c14', season: 'c7s4', label: 'Ch. 7 S4', catalogVersion: 4 },
  { id: '05b7e211-c684-4622-a9e2-10e6ede94d60', season: 'c7ms', label: 'Treasure Hunters', catalogVersion: 1 },
] as const

/** `c7ms` → `Treasure Hunters`; an unknown season is shown as its id. */
export function spriteSeasonLabel(season: string) {
  return spriteModules.find((module) => module.season === season)?.label ?? season
}

/** Season picker options, newest first. */
export const spriteSeasonOptions = [...spriteModules]
  .reverse()
  .map((module) => ({ label: module.label as string, value: module.season as string }))
