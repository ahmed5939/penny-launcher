import type { AccountData, AccountDataRecord } from '../../../types/accounts'
import type { QuestsPayload } from '../../../kernel/core/quests'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useData } from './-hooks'

const hooks = vi.hoisted(() => ({
  slot: 0,
  values: [] as Array<unknown>,
  deps: [] as Array<Array<unknown> | undefined>,
  effects: [] as Array<() => void>,
  cleanups: [] as Array<(() => void) | undefined>,
}))
const data = vi.hoisted(() => ({
  accounts: {} as AccountDataRecord,
  selected: {} as Record<string, Array<string>>,
}))
const actions = vi.hoisted(() => ({
  addAccount: vi.fn((id: string, config?: { templateId: string }) => {
    data.selected = {
      ...data.selected,
      [id]: config ? [...(data.selected[id] ?? []), config.templateId] : [],
    }
  }),
  removeAccount: vi.fn((id: string) => { delete data.selected[id] }),
  updateAccount: vi.fn(),
}))

// Exercise effect dependencies across renders without a browser or live IPC.
vi.mock('react', () => ({
  useRef: (initial: unknown) => {
    const slot = hooks.slot++
    return hooks.values[slot] ??= { current: initial }
  },
  useState: (initial: unknown) => {
    const slot = hooks.slot++
    hooks.values[slot] ??= initial
    return [hooks.values[slot], (update: (value: unknown) => unknown) => {
      hooks.values[slot] = update(hooks.values[slot])
    }]
  },
  useCallback: (callback: unknown, deps: Array<unknown>) => {
    const slot = hooks.slot++
    if (!hooks.deps[slot] || deps.some((dep, i) => !Object.is(dep, hooks.deps[slot]![i]))) {
      hooks.values[slot] = callback
      hooks.deps[slot] = deps
    }
    return hooks.values[slot]
  },
  useMemo: (compute: () => unknown) => compute(),
  useEffect: (effect: () => (() => void) | void, deps: Array<unknown>) => {
    const slot = hooks.slot++
    if (hooks.deps[slot] && deps.every((dep, i) => Object.is(dep, hooks.deps[slot]![i]))) return
    hooks.deps[slot] = deps
    hooks.effects.push(() => {
      hooks.cleanups[slot]?.()
      hooks.cleanups[slot] = effect() || undefined
    })
  },
}))
vi.mock('../../../hooks/accounts', () => ({
  useGetAccounts: () => ({ accountList: data.accounts, accountsArray: Object.values(data.accounts) }),
}))
vi.mock('../../../hooks/stw-operations/urns', () => ({
  useGetAutoPinUrnData: () => ({ selectedAccounts: { ...data.selected } }),
  useGetAutoPinUrnActions: () => actions,
}))
vi.mock('../../../bootstrap/components/load-item-database', () => ({ useRequestItemDatabase: vi.fn() }))
vi.mock('../../../state/items/database', () => ({
  useItemDatabaseStore: () => ({}),
  getItemRecord: () => null,
}))
vi.mock('../../../lib/utils', () => ({ parseCustomDisplayName: (account: AccountData) => account.displayName }))
vi.mock('../../../lib/validations/properties', () => ({ checkIfCustomDisplayNameIsValid: () => false }))

const account = { accountId: 'A', displayName: 'Account A' } as AccountData
const payload: QuestsPayload = {
  accountId: 'A', rerolls: 0,
  quests: [{ itemId: 'quest', templateId: 'Quest:daily_test', state: 'Active', pinned: false, objectives: [] }],
}

/** The reply to the n-th quest request, carrying its request id. */
function reply(api: ReturnType<typeof stubApi>, n: number, extra: Partial<QuestsPayload> = {}) {
  return api.responseQuests.mock.calls[0][0]({
    ...payload, requestId: api.requestQuests.mock.calls[n][1] as string, ...extra,
  })
}

function render() {
  hooks.slot = 0
  const result = useData()
  hooks.effects.splice(0).forEach((effect) => effect())
  return result
}

function stubApi() {
  const api = {
    notificationAutoPinUrnsData: vi.fn<(callback: (value: { quests: Record<string, Array<string>> }) => Promise<void>) => { removeListener: ReturnType<typeof vi.fn> }>()
      .mockReturnValue({ removeListener: vi.fn() }),
    responseQuests: vi.fn<(callback: (value: QuestsPayload) => Promise<void>) => { removeListener: ReturnType<typeof vi.fn> }>()
      .mockReturnValue({ removeListener: vi.fn() }),
    autoPinUrnsRequestData: vi.fn(), requestQuests: vi.fn(),
    autoPinUrnsAdd: vi.fn(), autoPinUrnsRemove: vi.fn(), autoPinUrnsUpdate: vi.fn(),
  }
  vi.stubGlobal('window', { electronAPI: api })
  return api
}

beforeEach(() => {
  hooks.slot = 0
  hooks.values.length = hooks.deps.length = hooks.effects.length = hooks.cleanups.length = 0
  data.accounts = { A: account }
  data.selected = {}
  vi.clearAllMocks()
})
afterEach(() => {
  hooks.cleanups.forEach((cleanup) => cleanup?.())
  vi.unstubAllGlobals()
})

describe('Auto-Pin quest loading', () => {
  it('keeps one request and subscription through roster updates, then preserves loaded quests and pins', async () => {
    const api = stubApi()
    render()
    await api.notificationAutoPinUrnsData.mock.calls[0][0]({ quests: { A: ['Quest:daily_test'] } })
    render()
    expect(api.requestQuests).toHaveBeenCalledTimes(1)

    // Authentication can update the roster while the quest request is pending.
    data.accounts = { A: { ...account, accessToken: 'refreshed' } }
    render()
    expect(api.requestQuests).toHaveBeenCalledTimes(1)
    await reply(api, 0)
    expect(render().questLists.A.status).toBe('ready')

    data.accounts = { A: { ...account, displayName: 'Renamed' } }
    const result = render()
    expect(result.questLists.A.status).toBe('ready')
    expect(result.selectedAccounts.A).toEqual(['Quest:daily_test'])
    expect(api.autoPinUrnsRequestData).toHaveBeenCalledTimes(1)
    expect(api.notificationAutoPinUrnsData).toHaveBeenCalledTimes(1)
    expect(api.responseQuests).toHaveBeenCalledTimes(1)
    expect(api.requestQuests).toHaveBeenCalledTimes(1)
  })

  it('waits for the account roster when saved pins arrive first', async () => {
    const api = stubApi()
    data.accounts = {}
    render()
    await api.notificationAutoPinUrnsData.mock.calls[0][0]({ quests: { A: [] } })
    render()
    expect(api.requestQuests).not.toHaveBeenCalled()
    data.accounts = { A: account }
    render()
    expect(api.requestQuests).toHaveBeenCalledWith(account, expect.any(String))
    expect(api.autoPinUrnsRequestData).toHaveBeenCalledTimes(1)
  })

  it('keeps errors stable and retries explicitly with the latest account credentials', async () => {
    const api = stubApi()
    data.selected = { A: [] }
    render()
    await reply(api, 0, { errorMessage: 'Offline' })
    data.accounts = { A: { ...account, accessToken: 'latest' } }
    const result = render()
    expect(result.questLists.A).toEqual({ status: 'error', message: 'Offline' })
    expect(api.requestQuests).toHaveBeenCalledTimes(1)
    result.retry('A')
    expect(api.requestQuests).toHaveBeenLastCalledWith(data.accounts.A, expect.any(String))
    expect(render().questLists.A.status).toBe('loading')
    await reply(api, 1)
    expect(render().questLists.A.status).toBe('ready')
    expect(api.requestQuests).toHaveBeenCalledTimes(2)
  })

  it('drops replies for removed accounts and loads again after re-adding', async () => {
    const api = stubApi()
    data.selected = { A: [] }
    render().handleRemoveAccount('A')()
    await reply(api, 0)
    expect(render().questLists.A).toBeUndefined()
    render().onSelectItem('A')
    render()
    expect(api.requestQuests).toHaveBeenCalledTimes(2)
    expect(render().questLists.A.status).toBe('loading')
  })

  it('takes only the newest request\'s reply after a remove and re-add, in either order', async () => {
    const api = stubApi()
    data.selected = { A: [] }
    render().handleRemoveAccount('A')()
    render().onSelectItem('A')
    render()
    expect(api.requestQuests).toHaveBeenCalledTimes(2)

    // The new request answers first; the old one fails afterwards.
    await reply(api, 1)
    expect(render().questLists.A.status).toBe('ready')
    await reply(api, 0, { errorMessage: 'Stale failure' })
    expect(render().questLists.A.status).toBe('ready')
  })

  it('ignores replies to requests another page made', async () => {
    const api = stubApi()
    data.selected = { A: [] }
    render()
    await api.responseQuests.mock.calls[0][0]({ ...payload, errorMessage: 'Not ours' })
    expect(render().questLists.A.status).toBe('loading')
  })
})
