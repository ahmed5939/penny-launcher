import type { ItemRecordMap } from '../../../kernel/core/item-database'
import type { ShopOffer } from '../../../kernel/core/shop'
import type { ShopTab } from '../../../state/stw-operations/shop'

import { resolveItemArt } from '../../../components/items/item-icon'
import { isInternalShopTitle } from '../../../lib/shop-presentation'

/** Resolve an internal purchase expression to the granted item's presentation. */
export function shopOfferPresentation(
  offer: ShopOffer,
  records: ItemRecordMap,
) {
  const subject = offer.itemGrants[0] ?? offer.preroll?.[0]
  const art = subject
    ? resolveItemArt(subject.templateId, records, subject.portrait)
    : null
  const name = isInternalShopTitle(offer.title)
    ? art?.preferName
      ? art.name
      : offer.title
    : offer.title

  return {
    name,
    art,
  }
}

/** The currency each tab's offers are priced in, as the game's corner wallet. */
export function shopWallet(tab: ShopTab) {
  return tab === 'llamas'
    ? { templateId: 'AccountResource:currency_xrayllama', label: 'X-Ray Tickets' }
    : { templateId: 'AccountResource:eventcurrency_scaling', label: 'Gold' }
}
