import type { ShopActions } from './-hooks'
import type { ShopEntry, ShopView } from '../../../kernel/core/shop'
import type { SegmentedOption } from '../../../components/page'
import type { ShopTab } from '../../../state/stw-operations/shop'

import { Link } from '@tanstack/react-router'
import { Clock3, PackageOpen, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import dayjs from 'dayjs'

import { Button } from '../../../components/ui/button'
import { GoToTop } from '../../../components/go-to-top'
import {
  AccountResourceGate,
  EmptyState,
  PageHeader,
  Panel,
  PanelBody,
  PanelHeader,
  RefreshButton,
  Segmented,
  ToolBadges,
} from '../../../components/page'

import { useItemDatabaseStore } from '../../../state/items/database'
import { useRequestItemDatabase } from '../../../bootstrap/components/load-item-database'
import { useMinuteClock } from '../../-index/-home/-dashboard-hooks'
import { formatCountdown } from '../../-index/-home/-dashboard-model'

import {
  useShopActions,
  useShopCatalog,
  useShopResource,
  useShopView,
} from './-hooks'
import { ShopCatalog } from './-catalog'
import { CurrencyGlyph, LlamaShelf, StoreTile } from './-shelves'
import { shopWallet } from './-presentation'

const viewOptions: Array<SegmentedOption<ShopView>> = [
  { label: 'Account shop', value: 'account' },
  { label: 'Browse catalog', value: 'browse' },
]

const sectionOptions: Array<SegmentedOption<ShopTab>> = [
  { label: 'X-Ray Llamas', value: 'llamas' },
  { label: 'Items', value: 'items' },
]

const itemShelves = [
  {
    section: 'event',
    label: 'Event store',
    empty: 'The event store only stocks items while an event is running.',
  },
  {
    section: 'weekly',
    label: 'Weekly store',
    empty: 'No weekly store items in this rotation.',
  },
] as const

export function RouteComponent() {
  const { t } = useTranslation(['sidebar'])
  useRequestItemDatabase()

  const { updateView, view } = useShopView()
  const { followUp, resource } = useShopResource()
  const actions = useShopActions(followUp)
  const catalog = useShopCatalog(view === 'browse')
  const isBrowsing = view === 'browse'

  /** Browse leans on the account shop for its Buy buttons, so refresh both. */
  const handleRefresh = () => {
    if (isBrowsing) {
      catalog.handleLoadCatalog()
    }

    if (resource.accountId) {
      resource.refresh()
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        actions={
          <>
            <Segmented
              label="Shop view"
              onChange={updateView}
              options={viewOptions}
              value={view}
            />
            <RefreshButton
              disabled={!isBrowsing && !resource.accountId}
              loading={isBrowsing ? catalog.catalogLoading : resource.loading}
              onClick={handleRefresh}
            />
          </>
        }
        description="Discover X-Ray llamas, event favourites, and this week’s finds."
        icon={Store}
        section={t('stw-operations.title')}
        status={<ToolBadges beta />}
        title={t('stw-operations.options.shop')}
      />
      {isBrowsing ? (
        <ShopCatalog
          accountOffers={resource.data?.offers ?? null}
          actions={actions}
          catalog={catalog}
          hasAccount={resource.accountId !== null}
        />
      ) : (
        <AccountResourceGate
          icon={Store}
          loading={{
            title: 'Loading the shop…',
            description: 'Reading the current offers from Epic.',
          }}
          resource={resource}
          what="this account's shop"
        >
          {(entry) => (
            <AccountShop
              actions={actions}
              entry={entry}
              key={entry.accountId}
            />
          )}
        </AccountResourceGate>
      )}
    </div>
  )
}

function AccountShop({
  actions,
  entry,
}: {
  actions: ShopActions
  entry: ShopEntry
}) {
  const records = useItemDatabaseStore((state) => state.records)
  const { section, updateSection } = useShopView()
  const now = useMinuteClock()

  const belongsToTab = (offerSection: string, tab: ShopTab) =>
    tab === 'llamas' ? offerSection === 'llamas' : offerSection !== 'llamas'
  const offers = entry.offers.filter((offer) =>
    belongsToTab(offer.section, section),
  )
  const sectionTabs = sectionOptions.map((option) => ({
    ...option,
    label: `${option.label} · ${entry.offers.filter((offer) => belongsToTab(offer.section, option.value)).length}`,
  }))
  const msUntilRefresh = entry.expiration
    ? Date.parse(entry.expiration) - now
    : 0
  const wallet = shopWallet(section)
  const balance = entry.currencies.find(
    (currency) =>
      currency.templateId.toLowerCase() === wallet.templateId.toLowerCase(),
  )

  return (
    <>
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-card/70 p-3"
        id="shop-card"
      >
        <Segmented
          label="Shop section"
          onChange={updateSection}
          options={sectionTabs}
          value={section}
        />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-ui">
          {entry.expiration && (
            <span
              className="flex items-center gap-2 text-xs text-muted-foreground"
              title={dayjs(entry.expiration).format('MMM D, HH:mm')}
            >
              <Clock3 aria-hidden="true" className="size-3.5" />
              {msUntilRefresh > 0 ? (
                <>
                  Refreshes in{' '}
                  <span className="figure font-semibold text-foreground">
                    {formatCountdown(msUntilRefresh)}
                  </span>
                </>
              ) : (
                <span className="font-semibold text-foreground">
                  New stock — press Refresh
                </span>
              )}
            </span>
          )}
          {entry.unopenedLlamas > 0 && (
            // Choosing types, a number and recycling happens on its own page.
            <Button asChild size="sm" variant="secondary">
              <Link to="/stw-operations/open-llamas">
                <PackageOpen className="size-4" />
                Open {entry.unopenedLlamas.toLocaleString()}{' '}
                {entry.unopenedLlamas === 1 ? 'llama' : 'llamas'}
              </Link>
            </Button>
          )}
          <span
            className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-2"
            aria-label={`${wallet.label} balance: ${balance ? balance.quantity.toLocaleString() : 'unavailable'}`}
          >
            <CurrencyGlyph
              className="size-8"
              records={records}
              templateId={wallet.templateId}
              title={wallet.label}
            />
            <span className="flex flex-col">
              <span className="text-2xs font-medium text-muted-foreground">
                {wallet.label}
              </span>
              <span className="figure text-title font-bold leading-tight">
                {balance ? balance.quantity.toLocaleString() : '—'}
              </span>
            </span>
          </span>
        </div>
      </div>

      {section === 'llamas' ? (
        offers.length <= 0 ? (
          <EmptyState
            className="border-0 bg-transparent py-12"
            description="No X-Ray llamas in this rotation."
            icon={Store}
            title="Nothing on this shelf"
          />
        ) : (
          <LlamaShelf actions={actions} offers={offers} records={records} />
        )
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {itemShelves.map((shelf) => {
            const items = offers.filter(
              (offer) => offer.section === shelf.section,
            )

            return (
              <Panel key={shelf.section}>
                <PanelHeader
                  title={shelf.label}
                  actions={
                    <span className="figure text-xs text-muted-foreground">
                      {items.length} {items.length === 1 ? 'item' : 'items'}
                    </span>
                  }
                />
                {items.length > 0 ? (
                  <PanelBody className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-4">
                    {items.map((offer) => (
                      <StoreTile
                        actions={actions}
                        key={offer.offerId}
                        offer={offer}
                        records={records}
                      />
                    ))}
                  </PanelBody>
                ) : (
                  <EmptyState
                    className="border-0 bg-transparent py-12"
                    description={shelf.empty}
                    icon={Store}
                    title="Nothing on this shelf"
                  />
                )}
              </Panel>
            )
          })}
        </div>
      )}

      <GoToTop containerId="shop-card" />
    </>
  )
}
