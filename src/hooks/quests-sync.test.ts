import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const hooks = vi.hoisted(() => ({
  slot: 0,
  values: [] as Array<unknown>,
  deps: [] as Array<Array<unknown> | undefined>,
  effects: [] as Array<() => void>,
  cleanups: [] as Array<(() => void) | undefined>,
}))

const visibility = vi.hoisted(() => ({
  visible: true,
}))

vi.mock('react', () => ({
  useRef: (initial: unknown) => {
    const slot = hooks.slot++
    return (hooks.values[slot] ??= { current: initial })
  },
  useEffect: (effect: () => (() => void) | void, deps: Array<unknown>) => {
    const slot = hooks.slot++
    if (
      hooks.deps[slot] &&
      deps.every((dep, i) => Object.is(dep, hooks.deps[slot]![i]))
    ) {
      return
    }
    hooks.deps[slot] = deps
    hooks.effects.push(() => {
      hooks.cleanups[slot]?.()
      hooks.cleanups[slot] = effect() || undefined
    })
  },
}))

vi.mock('./ui/document-visibility', () => ({
  useDocumentVisible: () => visibility.visible,
}))

import {
  accountResourceCacheId,
  clearAccountResourceCache,
  peekAccountResourceCache,
  writeAccountResourceCache,
} from '../components/page/account-resource'
import {
  registerQuestsCacheInvalidator,
  subscribeQuestsUpdated,
  useQuestsAutoRefresh,
} from './quests-sync'

function renderHook(accountId: string | null, refresh: () => void) {
  hooks.slot = 0
  useQuestsAutoRefresh(accountId, refresh)
  hooks.effects.splice(0).forEach((effect) => effect())
}

function stubApi() {
  const removeListener = vi.fn()
  const notificationQuestsUpdated = vi
    .fn<
      (
        callback: (value: { accountId: string }) => Promise<void>
      ) => { removeListener: ReturnType<typeof vi.fn> }
    >()
    .mockReturnValue({ removeListener })

  const intervals = new Set<() => void>()
  const setInterval = vi.fn((fn: () => void) => {
    intervals.add(fn)
    return fn as unknown as number
  })
  const clearInterval = vi.fn((id: number) => {
    intervals.delete(id as unknown as () => void)
  })

  vi.stubGlobal('window', {
    electronAPI: { notificationQuestsUpdated },
    setInterval,
    clearInterval,
  })

  return {
    notificationQuestsUpdated,
    removeListener,
    tickIntervals: () => {
      for (const fn of [...intervals]) fn()
    },
  }
}

describe('useQuestsAutoRefresh', () => {
  beforeEach(() => {
    hooks.slot = 0
    hooks.values.length =
      hooks.deps.length =
      hooks.effects.length =
      hooks.cleanups.length =
        0
    visibility.visible = true
    clearAccountResourceCache()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-20T23:59:30Z'))
    vi.clearAllMocks()
  })

  afterEach(() => {
    hooks.cleanups.forEach((cleanup) => cleanup?.())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('invalidates quest caches and refreshes the active account on background quest updates', async () => {
    const api = stubApi()
    const refresh = vi.fn()
    const extraInvalidator = vi.fn()
    const unregister = registerQuestsCacheInvalidator(extraInvalidator)

    writeAccountResourceCache(
      accountResourceCacheId('home.quests', 'alice'),
      'alice',
      { quests: ['old'] },
      100
    )
    writeAccountResourceCache(
      accountResourceCacheId('stw.quests', 'alice'),
      'alice',
      { quests: ['old'] },
      100
    )
    writeAccountResourceCache(
      accountResourceCacheId('home.expeditions', 'alice'),
      'alice',
      { slots: [] },
      100
    )

    renderHook('alice', refresh)
    expect(refresh).not.toHaveBeenCalled()

    // Another account updates: caches for bob invalidate, alice does not refresh.
    await api.notificationQuestsUpdated.mock.calls[0][0]({ accountId: 'bob' })
    expect(refresh).not.toHaveBeenCalled()
    expect(
      peekAccountResourceCache(
        accountResourceCacheId('home.quests', 'alice'),
        'alice'
      )
    ).toBeDefined()

    // Selected account updates: quest caches clear and mounted view refreshes.
    await api.notificationQuestsUpdated.mock.calls[0][0]({ accountId: 'alice' })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(extraInvalidator).toHaveBeenCalledWith('alice')
    expect(
      peekAccountResourceCache(
        accountResourceCacheId('home.quests', 'alice'),
        'alice'
      )
    ).toBeUndefined()
    expect(
      peekAccountResourceCache(
        accountResourceCacheId('stw.quests', 'alice'),
        'alice'
      )
    ).toBeUndefined()
    expect(
      peekAccountResourceCache(
        accountResourceCacheId('home.expeditions', 'alice'),
        'alice'
      )
    ).toBeDefined()

    unregister()
  })

  it('still clears quest caches when only the root listener is mounted', async () => {
    const api = stubApi()
    writeAccountResourceCache(
      accountResourceCacheId('home.quests', 'alice'),
      'alice',
      { quests: ['old'] },
      100
    )

    const off = subscribeQuestsUpdated(() => undefined)
    await api.notificationQuestsUpdated.mock.calls[0][0]({ accountId: 'alice' })

    expect(
      peekAccountResourceCache(
        accountResourceCacheId('home.quests', 'alice'),
        'alice'
      )
    ).toBeUndefined()

    off()
    expect(api.removeListener).toHaveBeenCalledTimes(1)
  })

  it('refreshes once when UTC midnight crosses while visible', () => {
    const api = stubApi()
    const refresh = vi.fn()

    renderHook('alice', refresh)
    api.tickIntervals()
    expect(refresh).not.toHaveBeenCalled()

    vi.setSystemTime(new Date('2026-09-21T00:00:05Z'))
    api.tickIntervals()
    expect(refresh).toHaveBeenCalledTimes(1)

    // Subsequent ticks on the same UTC day do not re-trigger.
    vi.setSystemTime(new Date('2026-09-21T00:00:35Z'))
    api.tickIntervals()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('refreshes immediately when becoming visible after a UTC day rollover', () => {
    stubApi()
    const refresh = vi.fn()

    renderHook('alice', refresh)
    visibility.visible = false
    renderHook('alice', refresh)

    vi.setSystemTime(new Date('2026-09-21T08:00:00Z'))
    visibility.visible = true
    renderHook('alice', refresh)

    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
