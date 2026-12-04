import armorySlot from '../../../assets/images/resources/armory_slot.png'
import heroLoadoutSlot from '../../../assets/images/resources/hero_loadout_slot.png'

/**
 * Permanent shop upgrades, keyed by their exact game template ids.
 * Names and rarity: PegLegResources/major/GameAssets/NamedItems/{Token,CampaignHeroLoadout}.json.
 * Textures were decoded through https://prod.fn-api.cc/v1/images from the
 * Icon/LargeIcon references in these items' actual DataList properties:
 * Token:accountinventorybonus -> /Game/UI/Foundation/Textures/Icons/Items/T-Icon-VaultInventory-L
 * CampaignHeroLoadout:purchaseabledefaultloadout -> /SaveTheWorld/UI/Foundation/Textures/Icons/HeroLoadout/T-Icon-NewLoadoutConfiguration-128x
 * The public catalog currently points both slots at a survivor placeholder.
 */
export const shopUpgradeItems: Readonly<
  Record<string, { name: string; imageUrl: string }>
> = {
  'token:accountinventorybonus': { name: 'Armory Slot', imageUrl: armorySlot },
  'campaignheroloadout:purchaseabledefaultloadout': {
    name: 'Hero Loadout',
    imageUrl: heroLoadoutSlot,
  },
}
