import type { CSSProperties } from 'react'
import type { ShopActions } from './-hooks'
import type { ItemRecordMap } from '../../../kernel/core/item-database'
import type { ShopGrant, ShopOffer } from '../../../kernel/core/shop'

import { Check, PackageOpen, ScanLine } from 'lucide-react'
import { useState } from 'react'

import { Artboard } from '../../../components/items/artboard'
import { itemBadge, resolveItemArt } from '../../../components/items/item-icon'
import {
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeader,
} from '../../../components/page'
import {
  rarities,
  raritiesColor,
  RarityType,
} from '../../../config/constants/resources'
import { getItemRecord } from '../../../state/items/database'
import { cn } from '../../../lib/utils'
import { BuyButton, isSoldOut, priceArtId, purchaseLimit } from './-offer-parts'
import { shopOfferPresentation } from './-presentation'

/** Keep the shop's frames on the same rarity palette as the item kit. */
function rarityFrame(rarity: string = RarityType.Common): CSSProperties {
  return {
    borderColor:
      raritiesColor[rarity as RarityType] ?? raritiesColor[RarityType.Common],
  }
}

function stockLabel(offer: ShopOffer) {
  const limit = purchaseLimit(offer)
  if (limit <= 0) return null
  const left = Math.max(0, limit - offer.purchased)
  const window =
    offer.dailyLimit > 0
      ? ' today'
      : offer.weeklyLimit > 0
        ? ' this week'
        : offer.monthlyLimit > 0
          ? ' this month'
          : ''

  return left === 0 ? 'Sold out' : `${left.toLocaleString()} left${window}`
}

const overlayPill =
  'rounded-md bg-background/85 px-2 py-1 text-caption font-semibold leading-none backdrop-blur-sm'

export function CurrencyGlyph({
  className,
  records,
  templateId,
  title,
}: {
  className?: string
  records: ItemRecordMap
  templateId: string
  title?: string
}) {
  const art = resolveItemArt(templateId, records)

  return art.imgUrl ? (
    <img
      alt={title ?? art.name}
      className={cn('shrink-0 object-contain', className)}
      src={art.imgUrl}
      title={title ?? art.name}
    />
  ) : null
}

function PriceIcon({
  offer,
  records,
}: {
  offer: ShopOffer
  records: ItemRecordMap
}) {
  const templateId = priceArtId(offer)

  return templateId ? (
    <CurrencyGlyph
      className="size-6"
      records={records}
      templateId={templateId}
      title={offer.currencyLabel}
    />
  ) : null
}

function itemKind(templateId: string) {
  const prefix = templateId.split(':')[0].toLowerCase()

  return (
    (
      {
        hero: 'Hero',
        defender: 'Defender',
        schematic: 'Schematic',
        worker: 'Survivor',
        cardpack: 'Llama',
        accountresource: 'Resource',
      } as Record<string, string>
    )[prefix] ?? 'Item'
  )
}

export function LlamaShelf({
  actions,
  offers,
  records,
}: {
  actions: ShopActions
  offers: Array<ShopOffer>
  records: ItemRecordMap
}) {
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = offers.find((offer) => offer.offerId === pickedId) ?? offers[0]
  const { handlePurchase, purchasingOfferId } = actions
  const { name } = shopOfferPresentation(picked, records)
  // Only an account preroll describes the contents. Item grants may just be the unopened pack.
  const contents = picked.preroll

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
      <div
        aria-label="Choose a llama to preview"
        className="grid w-full max-w-xl grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-4"
      >
        {offers.map((offer) => (
          <LlamaCard
            isPicked={offer.offerId === picked.offerId}
            key={offer.offerId}
            offer={offer}
            onPick={() => setPickedId(offer.offerId)}
            records={records}
          />
        ))}
      </div>

      <Panel
        aria-label={`${name} contents`}
        className="flex min-w-0 flex-col xl:sticky xl:top-4"
      >
        <PanelHeader
          className="bg-primary/10 p-5"
          description={
            contents
              ? 'See exactly what’s inside before you buy.'
              : 'This llama’s contents have not been revealed.'
          }
          icon={ScanLine}
          title={<span className="text-display-sm font-bold">{name}</span>}
        />
        <PanelBody className="min-h-64 flex-1 space-y-5 p-5">
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>Contains the following items</span>
            {contents && (
              <span className="figure">
                {contents.length} {contents.length === 1 ? 'item' : 'items'}
              </span>
            )}
          </div>
          {contents && contents.length > 0 ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-x-3 gap-y-5">
              {contents.map((grant, index) => (
                <ContentTile
                  grant={grant}
                  key={`${grant.templateId}-${index}`}
                  records={records}
                />
              ))}
            </ul>
          ) : (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
              <PackageOpen aria-hidden="true" className="size-9 opacity-50" />
              <p className="max-w-64 text-xs">
                {contents
                  ? 'No items are listed for this roll. Refresh the shop to check again.'
                  : 'Select an X-Ray llama with revealed contents to preview its rewards.'}
              </p>
            </div>
          )}
        </PanelBody>
        <PanelFooter className="justify-between gap-4 p-5">
          <div className="text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              {stockLabel(picked) ?? 'Available now'}
            </p>
            <p className="mt-1">
              {contents
                ? 'Your account’s X-Ray preview'
                : 'Contents unavailable'}
            </p>
          </div>
          <BuyButton
            className="w-auto min-w-36"
            isPurchaseLocked={
              purchasingOfferId !== null && purchasingOfferId !== picked.offerId
            }
            isPurchasing={purchasingOfferId === picked.offerId}
            key={picked.offerId}
            offer={picked}
            onPurchase={() => handlePurchase({ ...picked, title: name })}
          />
        </PanelFooter>
      </Panel>
    </div>
  )
}

function LlamaCard({
  isPicked,
  offer,
  onPick,
  records,
}: {
  isPicked: boolean
  offer: ShopOffer
  onPick: () => void
  records: ItemRecordMap
}) {
  const subject = offer.itemGrants[0] ?? offer.preroll?.[0]
  const art = subject
    ? resolveItemArt(subject.templateId, records, subject.portrait)
    : null
  const { name } = shopOfferPresentation(offer, records)
  const wash =
    art && art.rarity !== RarityType.Common ? art.rarity : RarityType.Rare
  const stock = stockLabel(offer)

  return (
    <button
      aria-pressed={isPicked}
      className={cn(
        'group relative flex min-w-0 flex-col overflow-hidden rounded-xl border-2 text-left transition duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background motion-reduce:transition-none',
        isPicked
          ? 'ring-2 ring-foreground ring-offset-4 ring-offset-background'
          : 'hover:-translate-y-1 hover:brightness-110 motion-reduce:hover:translate-y-0',
        (isSoldOut(offer) || offer.fulfillmentOwned) && 'opacity-60',
      )}
      onClick={onPick}
      style={rarityFrame(wash)}
      type="button"
    >
      <Artboard
        className="flex aspect-[3/5] w-full flex-col justify-end"
        rarity={wash}
      >
        <span className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
          <span className={overlayPill}>{pickedLabel(offer)}</span>
          {isPicked && (
            <Check
              aria-hidden="true"
              className="size-5 rounded-full bg-background/85 p-1"
            />
          )}
        </span>
        {art?.imgUrl ? (
          <img
            alt=""
            className="absolute inset-x-0 top-8 mx-auto h-[75%] w-full object-contain px-2 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
            decoding="async"
            loading="lazy"
            src={art.largeImgUrl ?? art.imgUrl}
          />
        ) : (
          <PackageOpen
            aria-hidden="true"
            className="absolute inset-0 m-auto size-20 text-white/40"
          />
        )}
        <span className="relative z-10 flex flex-col gap-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pb-5 pt-14 text-white">
          {stock && (
            <span className={cn(overlayPill, 'self-start')}>{stock}</span>
          )}
          <span className="text-title font-bold leading-snug">{name}</span>
        </span>
      </Artboard>
      <span className="flex min-h-14 items-center justify-center gap-2 bg-card px-3 py-3">
        <PriceIcon offer={offer} records={records} />
        <span className="figure text-display-sm font-bold leading-none">
          {offer.finalPrice === 0 ? 'Free' : offer.finalPrice.toLocaleString()}
        </span>
        {offer.finalPrice < offer.regularPrice && (
          <s className="figure text-xs text-muted-foreground">
            {offer.regularPrice.toLocaleString()}
          </s>
        )}
      </span>
    </button>
  )
}

function pickedLabel(offer: ShopOffer) {
  return offer.fulfillmentOwned
    ? 'Claimed'
    : offer.preroll
      ? 'X-Ray preview'
      : 'Llama'
}

function ContentTile({
  grant,
  records,
}: {
  grant: ShopGrant
  records: ItemRecordMap
}) {
  const art = resolveItemArt(grant.templateId, records, grant.portrait)
  const label = art.preferName && art.name ? art.name : grant.name

  return (
    <li className="flex min-w-0 flex-col gap-2" title={label}>
      <Artboard
        className="aspect-[4/5] rounded-lg border-b-2"
        rarity={art.rarity}
        style={rarityFrame(art.rarity)}
      >
        {art.imgUrl ? (
          <img
            alt=""
            className="size-full object-contain p-1"
            decoding="async"
            loading="lazy"
            src={art.imgUrl}
          />
        ) : (
          <PackageOpen
            aria-hidden="true"
            className="m-auto size-full p-5 text-white/40"
          />
        )}
        {grant.tier > 0 && (
          <span className={cn(itemBadge, 'figure left-1 top-1')}>
            T{grant.tier}
          </span>
        )}
        {grant.quantity > 1 && (
          <span className={cn(itemBadge, 'figure bottom-1 right-1')}>
            ×{grant.quantity.toLocaleString()}
          </span>
        )}
      </Artboard>
      <span className="line-clamp-2 text-caption font-medium leading-snug">
        {label}
      </span>
    </li>
  )
}

export function StoreTile({
  actions,
  offer,
  records,
}: {
  actions: ShopActions
  offer: ShopOffer
  records: ItemRecordMap
}) {
  const { handlePurchase, purchasingOfferId } = actions
  // The same list `shopOfferPresentation` names, so the badge and the
  // "+N more" count describe the item the art shows.
  const grants =
    offer.itemGrants.length > 0 ? offer.itemGrants : (offer.preroll ?? [])
  const subject = grants[0]
  const presentation = shopOfferPresentation(offer, records)
  const art = presentation.art
  const name = presentation.name.replace(/^\d+\s*x\s+/i, '')
  const stock = stockLabel(offer)
  const rarity = art?.rarity ?? RarityType.Common
  const record = subject ? getItemRecord(records, subject.templateId) : null

  return (
    <article
      className={cn(
        'group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition duration-200 hover:-translate-y-1 hover:shadow-lg motion-reduce:transform-none motion-reduce:transition-none',
        (isSoldOut(offer) || offer.fulfillmentOwned) && 'opacity-60',
      )}
      style={rarityFrame(rarity)}
    >
      <Artboard className="aspect-[4/5]" rarity={rarity}>
        {art?.imgUrl ? (
          <img
            alt=""
            className="absolute inset-0 size-full object-contain p-3 pb-16 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
            decoding="async"
            loading="lazy"
            src={art.largeImgUrl ?? art.imgUrl}
          />
        ) : (
          <PackageOpen
            aria-hidden="true"
            className="absolute inset-0 m-auto size-16 text-white/40"
          />
        )}
        <span className="absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2">
          <span className={overlayPill}>{rarities[rarity as RarityType]}</span>
          {subject && subject.quantity > 1 && (
            <span className={cn(overlayPill, 'figure')}>
              ×{subject.quantity.toLocaleString()}
            </span>
          )}
        </span>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pb-4 pt-12 text-white">
          {stock && (
            <span className={cn(overlayPill, 'self-end')}>{stock}</span>
          )}
          <div>
            <p className="mb-1 text-caption text-white/70">
              {subject ? itemKind(subject.templateId) : 'Item'}
              {record?.subType ? ` · ${record.subType}` : ''}
            </p>
            <p
              className="line-clamp-2 text-title font-bold leading-snug"
              title={name}
            >
              {name}
            </p>
          </div>
          {grants.length > 1 && (
            <span className="text-caption text-white/70">
              +{grants.length - 1} more {grants.length === 2 ? 'item' : 'items'}
            </span>
          )}
        </div>
      </Artboard>
      <div className="mt-auto p-2">
        {offer.finalPrice < offer.regularPrice && (
          <p className="mb-1 text-center text-xs text-muted-foreground">
            <s className="figure">{offer.regularPrice.toLocaleString()}</s>
          </p>
        )}
        <BuyButton
          className="h-11 text-title"
          currencyIcon={<PriceIcon offer={offer} records={records} />}
          isPurchaseLocked={
            purchasingOfferId !== null && purchasingOfferId !== offer.offerId
          }
          isPurchasing={purchasingOfferId === offer.offerId}
          offer={offer}
          onPurchase={() => handlePurchase({ ...offer, title: name })}
        />
      </div>
    </article>
  )
}
