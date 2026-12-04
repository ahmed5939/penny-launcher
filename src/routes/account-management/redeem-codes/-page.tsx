import type { ChipTone } from '../../../components/page'

import { UpdateIcon } from '@radix-ui/react-icons'
import { ArrowRight, Check, ListChecks, Ticket, Trash2, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useEffect, useMemo, useState } from 'react'

import { Button } from '../../../components/ui/button'
import { Textarea } from '../../../components/ui/textarea'
import {
  Chip,
  Callout,
  EmptyState,
  PageHeader,
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeader,
  ProgressBar,
  StatRow,
  StatTile,
} from '../../../components/page'

import {
  RedeemCodesData,
  RedeemCodesStatus,
} from '../../../state/management/redeem-code'

import { useGetAccounts } from '../../../hooks/accounts'
import { useRedeemCodesData } from './-hooks'

import { parseRedeemCodes } from '../../../lib/parsers/texts'
import { parseCustomDisplayName } from '../../../lib/utils'

export function RouteComponent() {
  const { t } = useTranslation(['sidebar', 'account-management'])

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Ticket}
        section={t('account-management.title')}
        title={t('account-management.options.redeem-codes')}
        description="Redeem your codes on every account in the title-bar scope."
      />
      <Content />
    </div>
  )
}

/**
 * Confirm the accounts before spending codes (§7).
 */
function Content() {
  const { t } = useTranslation(['account-management', 'general'])

  const {
    codes,
    isClearDisabled,
    isDisabledForm,
    isLoading,
    notifications,
    targetAccounts,

    handleClearForm,
    handleRedeem,
    handleUpdateCodes,
  } = useRedeemCodesData()
  const [armed, setArmed] = useState(false)

  const codeCount = useMemo(() => parseRedeemCodes(codes).length, [codes])
  const accountNames = targetAccounts.map((account) => parseCustomDisplayName(account))
  const accountKey = targetAccounts.map((account) => account.accountId).join()
  const confirmTarget =
    accountNames.length === 1 ? accountNames[0] : `${accountNames.length} accounts`
  const isConfirming = armed && targetAccounts.length > 0

  /* Different accounts or codes are a new question, so start over. */
  useEffect(() => {
    setArmed(false)
  }, [accountKey, codes])

  /* Disarm after a few seconds, so a stray second click later does nothing. */
  useEffect(() => {
    if (!armed) {
      return
    }

    const timer = setTimeout(() => setArmed(false), 5000)

    return () => clearTimeout(timer)
  }, [armed])

  const handleRedeemPress = () => {
    if (!armed) {
      setArmed(true)

      return
    }

    setArmed(false)
    handleRedeem()
  }

  return (
    <div className="space-y-5">
      <div className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel className="flex min-w-0 flex-col bg-card/90">
          <PanelHeader
            icon={Ticket}
            title="Enter your codes"
            description="Paste one code per line. We'll take care of the rest."
            actions={
              <Button
                onClick={() => {
                  setArmed(false)
                  handleClearForm()
                }}
                variant="ghost"
                size="sm"
                disabled={isClearDisabled}
              >
                <Trash2 aria-hidden className="size-3.5" />
                {t('redeem-codes.form.clear-button')}
              </Button>
            }
          />
          <PanelBody className="flex flex-1 flex-col gap-3">
            <label className="sr-only" htmlFor="redeem-codes">Codes to redeem, one per line</label>
            <Textarea
              id="redeem-codes"
              aria-describedby="redeem-codes-hint"
              className="min-h-52 flex-1 resize-y bg-background/70 p-4 font-mono text-sm leading-7 transition-colors focus:border-primary"
              placeholder={'XXXXX-XXXXX-XXXXX-XXXXX\nXXXXX-XXXXX-XXXXX-XXXXX\nXXXXX-XXXXX-XXXXX-XXXXX'}
              value={codes}
              onChange={handleUpdateCodes}
              disabled={isLoading}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span id="redeem-codes-hint">Hyphens are optional. Duplicate codes are skipped.</span>
              <span className="inline-flex items-center gap-1.5" role="status">
                {codeCount > 0 && <Check aria-hidden className="size-3.5 text-success" />}
                <span className="figure">{codeCount}</span> unique {codeCount === 1 ? 'code' : 'codes'}
              </span>
            </div>
          </PanelBody>
        </Panel>

        <Panel className="flex min-w-0 flex-col bg-card/90">
          <PanelHeader icon={Users} title="Ready to redeem" description="Review your selection before redeeming." />
          <PanelBody className="flex-1 space-y-5">
            <StatRow className="gap-x-8 [&>*]:min-w-0 [&>*]:flex-1">
              <StatTile label="Unique codes" value={codeCount} tone={codeCount > 0 ? 'primary' : 'default'} />
              <StatTile label={targetAccounts.length === 1 ? 'Account' : 'Accounts'} value={targetAccounts.length} />
            </StatRow>
            <div className="space-y-2.5">
              <p className="text-xs text-muted-foreground">
                {targetAccounts.length > 1 ? 'Accounts in scope' : 'Active account'}
              </p>
              {accountNames.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {accountNames.map((name, index) => (
                    <Chip className="max-w-full bg-surface/80 px-2 py-1 text-foreground" key={targetAccounts[index].accountId}>
                      <span className="truncate" title={name}>{name}</span>
                    </Chip>
                  ))}
                </div>
              ) : (
                <Callout title="Choose an account" tone="info">Select accounts in the title bar to get started.</Callout>
              )}
            </div>
            {isConfirming ? (
              <div role="status">
                <Callout title="Confirm your redemption" tone="warning">
                  Redeem these codes on <span className="break-words font-medium text-foreground">{confirmTarget}</span>? Press confirm to continue.
                </Callout>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">Codes are redeemed on every account in the title-bar scope, in rail order.</p>
            )}
          </PanelBody>
          <PanelFooter className="flex-col items-stretch">
            {isConfirming && (
              <Button
                onClick={() => setArmed(false)}
                variant="ghost"
              >
                Cancel
              </Button>
            )}
            <Button
              className="h-10 w-full"
              onClick={handleRedeemPress}
              disabled={isDisabledForm}
              aria-busy={isLoading}
              variant={isConfirming ? 'destructive' : 'default'}
            >
              {isLoading ? (
                <>
                  <UpdateIcon aria-hidden className="animate-spin" />
                  {t('redeem-codes.form.redeeming-button')}
                </>
              ) : isConfirming ? (
                t('redeem-codes.form.confirm-button', {
                  count: targetAccounts.length,
                })
              ) : (
                <>
                  {t('redeem-codes.form.redeem-button')}
                  <ArrowRight aria-hidden className="size-4" />
                </>
              )}
            </Button>
          </PanelFooter>
        </Panel>
      </div>

      <Panel className="bg-card/90">
        <PanelHeader
          compact
          icon={ListChecks}
          title="Redemption results"
          actions={notifications.length > 0 && <Chip>{isLoading ? 'In progress' : 'Complete'}</Chip>}
        />
        {notifications.length > 0 ? (
          <div className="space-y-3 p-4">
            {notifications.map((item) => (
              <ResponseItem
                data={item}
                key={item.account.accountId}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            className="border-0 bg-transparent py-8"
            icon={Ticket}
            title="Your results will appear here"
            description="Add your codes and redeem to see the status for each account."
          />
        )}
      </Panel>
    </div>
  )
}

const statusTones: Record<RedeemCodesStatus, ChipTone> = {
  [RedeemCodesStatus.ERROR]: 'danger',
  [RedeemCodesStatus.LOADING]: 'neutral',
  [RedeemCodesStatus.NOT_FOUND]: 'warning',
  [RedeemCodesStatus.OWNED]: 'success',
  [RedeemCodesStatus.SUCCESS]: 'success',
  [RedeemCodesStatus.USED]: 'warning',
}

/** One account's results: how many landed, then each code with its answer. */
function ResponseItem({ data }: { data: RedeemCodesData }) {
  const { i18n, t } = useTranslation(['general'])

  const { accountList } = useGetAccounts()

  const statusesText = useMemo(
    () => ({
      [RedeemCodesStatus.ERROR]: t('statuses.error'),
      [RedeemCodesStatus.LOADING]: t('statuses.loading'),
      [RedeemCodesStatus.NOT_FOUND]: t('statuses.not-found'),
      [RedeemCodesStatus.OWNED]: t('statuses.owned'),
      [RedeemCodesStatus.SUCCESS]: t('statuses.claimed'),
      [RedeemCodesStatus.USED]: t('statuses.used'),
    }),
    [i18n.language]
  )

  const codes = Object.values(data.codes)
  const successCounter = codes.filter((code) =>
    [RedeemCodesStatus.OWNED, RedeemCodesStatus.SUCCESS].includes(
      code.status
    )
  ).length

  return (
    <Panel className="min-w-0 bg-surface/70">
      <PanelHeader
        as="div"
        compact
        icon={Users}
        title={parseCustomDisplayName(accountList[data.account.accountId])}
        actions={
          <>
            <ProgressBar
              className="w-16"
              total={codes.length}
              value={successCounter}
            />
            <span className="figure text-xs text-muted-foreground">
              {successCounter}/{codes.length}
            </span>
          </>
        }
      />
      <ul className="divide-y divide-border/30 px-4 py-1">
        {codes.map((code, index) => (
          <li
            className="flex items-center justify-between gap-3 py-2"
            key={`${code.value}-${index}`}
          >
            <span className="min-w-0 truncate font-mono text-xs" title={code.value}>
              {code.value}
            </span>
            {code.status === RedeemCodesStatus.LOADING ? (
              <span role="status" className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                <UpdateIcon aria-hidden className="size-3.5 animate-spin" />
                {statusesText[RedeemCodesStatus.LOADING]}
              </span>
            ) : (
              <Chip tone={statusTones[code.status] ?? 'danger'}>
                {statusesText[code.status] ??
                  statusesText[RedeemCodesStatus.ERROR]}
              </Chip>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
