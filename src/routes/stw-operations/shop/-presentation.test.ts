import type {
  ItemRecord,
  ItemRecordMap,
} from '../../../kernel/core/item-database'
import type { ShopOffer } from '../../../kernel/core/shop'
import { describe, expect, it } from 'vitest'
import { shopOfferPresentation, shopWallet } from './-presentation'

const token = 'Token:accountinventorybonus'
const loadout = 'CampaignHeroLoadout:purchaseabledefaultloadout'

function record(name: string): ItemRecord {
  return {
    name,
    subType: null,
    description: null,
    rarity: null,
    tier: 0,
    image: null,
    largeImage: null,
    category: null,
    displayTier: null,
    recycle: null,
    perk: null,
    commanderPerk: null,
    perkTemplate: null,
    commanderPerkTemplate: null,
    abilities: [],
    craftingCost: {},
    tierUpCost: {},
    objectives: [],
    rewards: [],
    upgradeCost: {},
    upgradeResult: null,
    alterationRow: null,
  }
}

function offer(templateId: string, title = templateId): ShopOffer {
  return {
    title,
    itemGrants: [{ templateId, quantity: 1, portrait: null }],
    preroll: null,
  } as ShopOffer
}

describe('Shop upgrade presentation', () => {
  it('resolves a raw Token title to Armory Slot and its actual bundled vault texture without a database', () => {
    const result = shopOfferPresentation(offer(token, 'Token'), {})
    expect(result.name).toBe('Armory Slot')
    expect(result.art?.imgUrl).toContain('armory_slot.png')
    expect(result.art?.largeImgUrl).toBe(result.art?.imgUrl)
    expect(result.art?.rarity).toBe('sr')
  })

  it('resolves the loadout family to Hero Loadout and a different bundled hero team icon', () => {
    const result = shopOfferPresentation(
      offer(loadout, 'CampaignHeroLoadout'),
      {},
    )
    expect(result.name).toBe('Hero Loadout')
    expect(result.art?.imgUrl).toContain('hero_loadout_slot.png')
    expect(result.art?.imgUrl).not.toBe(
      shopOfferPresentation(offer(token), {}).art?.imgUrl,
    )
  })

  it('matches exact upgrade template ids regardless of case', () => {
    expect(shopOfferPresentation(offer(token.toLowerCase()), {}).name).toBe(
      'Armory Slot',
    )
    expect(shopOfferPresentation(offer(loadout.toUpperCase()), {}).name).toBe(
      'Hero Loadout',
    )
  })

  it('does not apply Armory Slot artwork to other tokens', () => {
    const records: ItemRecordMap = { 'token:other': record('Other upgrade') }
    const result = shopOfferPresentation(offer('Token:other'), records)
    expect(result.name).toBe('Other upgrade')
    expect(result.art?.imgUrl).toBeUndefined()
  })

  it('uses the database for empty titles and raw schematic IDs', () => {
    const id = 'Schematic:SID_Assault_ArtDeco_SR_Crystal_T04'
    const records = { [id.toLowerCase()]: record('The Floor Flusher') }
    for (const title of ['', id.toLowerCase(), '[VIRTUAL]1 x Schematic']) {
      expect(shopOfferPresentation(offer(id, title), records).name).toBe('The Floor Flusher')
    }
  })

  it('keeps a readable offer title and uses database names when available', () => {
    expect(
      shopOfferPresentation(offer(loadout, 'Additional Hero Loadout Slot'), {})
        .name,
    ).toBe('Additional Hero Loadout Slot')
    const records: ItemRecordMap = {
      [token.toLowerCase()]: record('Armory Slot from game data'),
    }
    expect(shopOfferPresentation(offer(token), records).name).toBe(
      'Armory Slot from game data',
    )
  })
})

describe('shop wallet', () => {
  it('shows X-Ray Tickets on the llama tab and Gold on the item tab', () => {
    expect(shopWallet('llamas')).toMatchObject({ templateId: 'AccountResource:currency_xrayllama', label: 'X-Ray Tickets' })
    expect(shopWallet('items')).toMatchObject({ templateId: 'AccountResource:eventcurrency_scaling', label: 'Gold' })
  })
})
