import type { ShopActions, useShopCatalog } from './-hooks'
import type {
  ShopCatalogOffer,
  ShopCatalogStorefront,
  ShopOffer,
} from '../../../kernel/core/shop'
import type { PickerOption } from '../../../components/page'

import { Compass, ExternalLink, PackageOpen, Search, Store } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '../../../components/ui/button'
import { GoToTop } from '../../../components/go-to-top'
import {
  Callout,
  EmptyState,
  FilterBar,
  Panel,
  PanelBody,
  PanelHeader,
  Picker,
  SearchField,
  StatRow,
  StatTile,
} from '../../../components/page'

import { Artboard } from '../../../components/items/artboard'
import { resolveItemArt } from '../../../components/items/item-icon'
import { useItemDatabaseStore } from '../../../state/items/database'
import { StoreTile } from './-shelves'

import { shopUpgradeItems } from '../../../config/constants/shop-items'

import { pennyDbLinks } from '../../../config/about/links'

function hideBrokenImage(event: { currentTarget: HTMLImageElement }) {
  event.currentTarget.style.display = 'none'
}

function formatLimits(offer: ShopCatalogOffer) {
  return (
    [
      offer.dailyLimit > 0 && `${offer.dailyLimit}/day`,
      offer.weeklyLimit > 0 && `${offer.weeklyLimit}/week`,
      offer.monthlyLimit > 0 && `${offer.monthlyLimit}/month`,
    ]
      .filter(Boolean)
      .join(' · ') || 'No purchase limit'
  )
}

export function ShopCatalog({
  accountOffers,
  actions,
  catalog: { catalog, catalogLoading, catalogSection, updateCatalogSection },
  hasAccount,
}: {
  /** The selected account's own Epic offers, when loaded; Buy needs a match. */
  accountOffers: Array<ShopOffer> | null
  actions: ShopActions
  catalog: ReturnType<typeof useShopCatalog>
  hasAccount: boolean
}) {
  const { handlePurchase, purchasingOfferId } = actions
  const [search, setSearch] = useState('')

  const offersById = useMemo(
    () => new Map((accountOffers ?? []).map((offer) => [offer.offerId, offer])),
    [accountOffers],
  )

  const storefronts = catalog?.storefronts ?? []
  const storefrontOptions = useMemo<Array<PickerOption>>(
    () => [
      { label: 'All storefronts', value: 'all' },
      ...storefronts.map((storefront) => ({
        label: storefront.label,
        value: storefront.id,
      })),
    ],
    [storefronts],
  )

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const matches = (offer: ShopCatalogOffer) => {
      if (needle.length <= 0) {
        return true
      }

      return `${offer.name} ${offer.description} ${offer.templateId} ${offer.currencyLabel}`
        .toLowerCase()
        .includes(needle)
    }

    return storefronts
      .filter(
        (storefront) =>
          catalogSection === 'all' || storefront.id === catalogSection,
      )
      .map((storefront) => ({
        ...storefront,
        offers: storefront.offers.filter(matches),
      }))
      .filter((storefront) => storefront.offers.length > 0)
  }, [catalogSection, search, storefronts])

  const totalOffers = storefronts.reduce(
    (count, storefront) => count + storefront.offers.length,
    0,
  )

  return (
    <>
      {storefronts.length > 0 && (
        <StatRow>
          <StatTile
            icon={Store}
            label="Storefronts"
            value={storefronts.length}
          />
          <StatTile icon={Compass} label="On the shelves" value={totalOffers} />
        </StatRow>
      )}

      <Panel id="shop-catalog-card">
        <PanelHeader
          actions={
            <Button
              onClick={() =>
                window.electronAPI.openExternalURL(pennyDbLinks.stwShop)
              }
              size="sm"
              variant="ghost"
            >
              <ExternalLink className="size-3.5" />
              PennyDB
            </Button>
          }
          compact
          icon={Compass}
          title="Public catalog"
        />
        <FilterBar>
          <SearchField
            label="Search the catalog"
            onChange={setSearch}
            placeholder="Search llamas and storefronts…"
            value={search}
          />
          <Picker
            disabled={storefronts.length <= 0}
            label="Storefront"
            onChange={updateCatalogSection}
            options={storefrontOptions}
            value={
              storefrontOptions.some(
                (option) => option.value === catalogSection,
              )
                ? catalogSection
                : 'all'
            }
          />
        </FilterBar>
        {catalog?.errorMessage ? (
          <PanelBody role="alert">
            <Callout title="Could not read the public catalog" tone="danger">
              {catalog.errorMessage}. Try Refresh.
            </Callout>
          </PanelBody>
        ) : catalogLoading && storefronts.length <= 0 ? (
          <div role="status">
            <EmptyState
              className="border-0 bg-transparent py-8"
              description="Asking PennyDB for the current llamas and storefronts."
              icon={Compass}
              title="Loading the catalog…"
            />
          </div>
        ) : visible.length <= 0 && catalog ? (
          <EmptyState
            className="border-0 bg-transparent py-8"
            description="Try another storefront, or clear the search."
            icon={Search}
            title="Nothing on this shelf"
          />
        ) : (
          <p className="px-5 py-2.5 text-xs text-muted-foreground">
            {hasAccount
              ? "Offers that are also in this account's Epic catalog can be bought here."
              : 'Choose an account in the title bar to buy matching offers.'}
          </p>
        )}
      </Panel>

      {visible.map((storefront) => (
        <StorefrontShelf
          hasAccount={hasAccount}
          key={storefront.id}
          offersById={offersById}
          onPurchase={handlePurchase}
          purchasingOfferId={purchasingOfferId}
          storefront={storefront}
        />
      ))}

      <GoToTop containerId="shop-catalog-card" />
    </>
  )
}

function StorefrontShelf({
  hasAccount,
  offersById,
  onPurchase,
  purchasingOfferId,
  storefront,
}: {
  hasAccount: boolean
  offersById: Map<string, ShopOffer>
  onPurchase: (offer: ShopOffer) => void
  purchasingOfferId: string | null
  storefront: ShopCatalogStorefront
}) {
  return (
    <Panel>
      <PanelHeader
        actions={
          <span className="text-xs text-muted-foreground">
            <span className="figure">{storefront.offers.length}</span>{' '}
            {storefront.offers.length === 1 ? 'offer' : 'offers'}
          </span>
        }
        compact
        icon={Store}
        title={storefront.label}
      />
      <PanelBody className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-4">
        {storefront.offers.map((offer) => (
          <CatalogCard
            catalogOffer={offer}
            hasAccount={hasAccount}
            purchasingOfferId={purchasingOfferId}
            key={offer.offerId}
            mcpOffer={offersById.get(offer.offerId) ?? null}
            onPurchase={onPurchase}
          />
        ))}
      </PanelBody>
    </Panel>
  )
}

function CatalogCard({
  catalogOffer,
  hasAccount,
  purchasingOfferId,
  mcpOffer,
  onPurchase,
}: {
  catalogOffer: ShopCatalogOffer
  hasAccount: boolean
  purchasingOfferId: string | null
  mcpOffer: ShopOffer | null
  onPurchase: (offer: ShopOffer) => void
}) {
  const records = useItemDatabaseStore((state) => state.records)
  const art = resolveItemArt(catalogOffer.templateId, records)
  const upgrade = shopUpgradeItems[catalogOffer.templateId.toLowerCase()]

  if (mcpOffer) {
    return (
      <StoreTile
        actions={{
          handlePurchase: onPurchase,
          purchasingOfferId,
        }}
        offer={mcpOffer}
        records={records}
      />
    )
  }

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-muted/25">
      <Artboard className="aspect-[4/5]" rarity={art.rarity}>
        {catalogOffer.imageUrl || art.imgUrl ? (
          <img
            alt=""
            className="absolute inset-0 size-full object-contain p-3 pb-16"
            loading="lazy"
            onError={hideBrokenImage}
            src={
              upgrade?.imageUrl ||
              catalogOffer.imageUrl ||
              art.largeImgUrl ||
              art.imgUrl
            }
          />
        ) : (
          <PackageOpen
            aria-hidden="true"
            className="absolute inset-0 m-auto size-16 text-white/40"
          />
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pb-4 pt-12 text-white">
          <p className="mb-2 text-caption text-white/70">
            {formatLimits(catalogOffer)}
          </p>
          <p
            className="line-clamp-2 text-title font-bold leading-snug"
            title={catalogOffer.name}
          >
            {catalogOffer.name}
          </p>
        </div>
      </Artboard>
      <div className="flex flex-1 flex-col gap-3 p-3">
        <p className="flex items-center justify-center gap-2">
          {catalogOffer.currencyImageUrl && (
            <img
              alt=""
              className="size-6 object-contain"
              loading="lazy"
              onError={hideBrokenImage}
              src={catalogOffer.currencyImageUrl}
            />
          )}
          <span className="figure text-display-sm font-bold">
            {catalogOffer.price.toLocaleString()}
          </span>
          <span className="text-xs text-muted-foreground">
            {catalogOffer.currencyLabel}
          </span>
        </p>
        {catalogOffer.description && (
          <p
            className="line-clamp-2 text-xs text-muted-foreground"
            title={catalogOffer.description}
          >
            {catalogOffer.description}
          </p>
        )}
        <p className="mt-auto text-center text-caption text-muted-foreground">
          {hasAccount
            ? 'View only · unavailable for this account'
            : 'Choose an account to buy'}
        </p>
      </div>
    </article>
  )
}
