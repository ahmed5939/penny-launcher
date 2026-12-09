import { recordAutomationHistory } from './automation-history'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutoExpeditionsData } from './auto-expeditions'
vi.mock('./automation-history', () => ({ recordAutomationHistory: vi.fn() }))
vi.mock('./automation-rewards', () => ({ AutomationRewards: { withAccount: (_id: string, work: () => Promise<unknown>) => work() } }))
const mock = vi.hoisted(() => ({ data: {} as AutoExpeditionsData, board: vi.fn(), query: vi.fn(), collect: vi.fn(), recycle: vi.fn(), start: vi.fn() }))
vi.mock('../runtime-log', () => ({ RuntimeLog: { info: vi.fn(), error: vi.fn() } }))
vi.mock('../core/expeditions', () => ({ Expeditions: { getExpeditions: mock.board } }))
vi.mock('../core/authentication', () => ({ Authentication: { verifyAccessToken: vi.fn(async () => 'test-token') } }))
vi.mock('./accounts', () => ({ AccountsManager: { getAccounts: () => new Map([['a', { accountId: 'a' }], ['b', { accountId: 'b' }]]) } }))
vi.mock('./notifications', () => ({ NativeNotifications: { send: vi.fn() } }))
vi.mock('./data-directory', () => ({ DataDirectory: {
  getAutoExpeditionsFile: async () => structuredClone(mock.data),
  updateAutoExpeditionsFile: async (data: AutoExpeditionsData) => { mock.data = structuredClone(data) },
} }))
vi.mock('../../services/endpoints/mcp', () => ({ getQueryProfile: mock.query, setCollectExpedition: mock.collect, setRecycleItemBatch: mock.recycle, setStartExpedition: mock.start, setClaimCollectedResources: vi.fn() }))
import { AutoExpeditions } from './auto-expeditions'
const profile = (items: object) => ({ data: { profileChanges: [{ profile: { items } }] } })
describe('automatic expedition lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    AutoExpeditions.stop()
    mock.data = { a: { enabled: true, rewardTypes: ['Materials'], recycleBelow: 'Rare', notificationsEnabled: false } }
    mock.board.mockReset().mockResolvedValue({ slots: [] })
    mock.board.mockResolvedValueOnce({ slots: [{ state: 'ready', itemId: 'e', templateId: 'Expedition:expedition_supplyrun_short_t01' }] })
    mock.query.mockReset().mockResolvedValue(profile({ reward: { templateId: 'Worker:worker_r_t01', quantity: 1 } }))
    mock.query.mockResolvedValueOnce(profile({}))
    mock.collect.mockReset().mockResolvedValue({ data: { notifications: [{ bExpeditionSucceeded: true, expeditionRewards: [{ itemType: 'Worker:worker_r_t01', quantity: 1, itemGuid: 'reward' }] }] } })
    mock.recycle.mockReset().mockRejectedValue(new Error('Recycling rejected'))
    mock.start.mockReset()
  })
  afterEach(() => {
    AutoExpeditions.stop()
    vi.useRealTimers()
  })
  it('retains confirmed collection and quantities when recycling fails', async () => {
    const result = await AutoExpeditions.run('a')
    expect(recordAutomationHistory).toHaveBeenLastCalledWith(expect.objectContaining({ accountId: 'a', source: 'Auto-expeditions', outcome: 'error', rewards: { 'Worker:worker_r_t01': 1 } }))
    expect(result.collected).toBe(1)
    expect(result.success).toBe(false)
    expect(mock.data.a.history).toHaveLength(1)
    expect(mock.data.a.history?.[0]).toMatchObject({ action: 'collected', success: true, recyclingError: 'Recycling rejected', rewardItems: [{ quantity: 1 }] })
  })
  it('does not recycle or count an unconfirmed collection', async () => {
    mock.collect.mockResolvedValue({ data: { notifications: [] } })
    const result = await AutoExpeditions.run('a')
    expect(result.collected).toBe(0)
    expect(result.success).toBe(false)
    expect(mock.recycle).not.toHaveBeenCalled()
  })
  it('records failed expeditions without recycling', async () => {
    mock.collect.mockResolvedValue({ data: { notifications: [{ bExpeditionSucceeded: false }] } })
    await AutoExpeditions.run('a')
    expect(mock.data.a.history?.[0].success).toBe(false)
    expect(mock.recycle).not.toHaveBeenCalled()
  })
  it('preserves a disable and another account settings during collection', async () => {
    mock.collect.mockImplementationOnce(async () => {
      await AutoExpeditions.update('a', { enabled: false })
      await AutoExpeditions.update('b', { enabled: false, rewardTypes: ['Heroes'] })
      return { data: { notifications: [{ bExpeditionSucceeded: true }] } }
    })
    await AutoExpeditions.run('a')
    expect(mock.data.a.enabled).toBe(false)
    expect(mock.data.b.rewardTypes).toEqual(['Heroes'])
    expect(mock.recycle).not.toHaveBeenCalled()
    expect(mock.start).not.toHaveBeenCalled()
  })
  it('automatically collects returned expeditions on scheduled ticks after sending', async () => {
    vi.useFakeTimers()
    const base = new Date('2026-12-09T00:00:00.000Z')
    vi.setSystemTime(base)
    const endTime = new Date(base.getTime() + 10 * 60 * 1000).toISOString()
    mock.data = { a: { enabled: true, rewardTypes: ['Materials'], recycleBelow: 'off', notificationsEnabled: false } }
    mock.board.mockReset()
      .mockResolvedValueOnce({ slots: [{
        state: 'available', itemId: 'exp-1', templateId: 'Expedition:expedition_supplyrun_short_t01',
        name: 'Supply Run', durationMinutes: 10, criteria: [], suggestedSquadId: 'Squad_1',
        suggestedHeroIds: ['hero-1'], targetPower: 10, suggestedPower: 12, tier: 1,
      }] })
      .mockResolvedValueOnce({ slots: [{
        state: 'in-flight', itemId: 'exp-1', templateId: 'Expedition:expedition_supplyrun_short_t01',
        name: 'Supply Run', endTime,
      }] })
      .mockResolvedValueOnce({ slots: [{
        state: 'ready', itemId: 'exp-1', templateId: 'Expedition:expedition_supplyrun_short_t01',
        name: 'Supply Run', endTime,
      }] })
      .mockResolvedValue({ slots: [] })
    mock.start.mockResolvedValue({ data: { profileChanges: [{ changeType: 'itemAdded' }] } })
    mock.query.mockReset().mockResolvedValue(profile({}))

    await AutoExpeditions.ensureStarted(['a'])
    expect(mock.start).toHaveBeenCalledTimes(1)
    expect(mock.collect).not.toHaveBeenCalled()
    expect(mock.data.a.nextRunAt).toBe(new Date(base.getTime() + 12 * 60 * 1000).toISOString())

    AutoExpeditions.start()
    await vi.advanceTimersByTimeAsync(13 * 60 * 1000)

    expect(mock.collect).toHaveBeenCalledTimes(1)
    expect(mock.data.a.lastCollected).toBe(1)
    expect(mock.data.a.history?.some((entry) => entry.action === 'collected' && entry.expeditionId === 'exp-1')).toBe(true)
  })
  it('collects ready expeditions in ensureStarted even when another expedition is in-flight', async () => {
    const future = new Date(Date.now() + 30 * 60 * 1000).toISOString()
    mock.data = {
      a: { enabled: true, rewardTypes: ['Materials'], recycleBelow: 'off', notificationsEnabled: false, nextRunAt: future },
    }
    mock.board.mockReset()
      .mockResolvedValueOnce({ slots: [
        { state: 'in-flight', itemId: 'e-flight', templateId: 'Expedition:expedition_supplyrun_short_t01', endTime: future },
        { state: 'ready', itemId: 'e-ready', templateId: 'Expedition:expedition_supplyrun_short_t01' },
      ] })
      .mockResolvedValueOnce({ slots: [
        { state: 'in-flight', itemId: 'e-flight', templateId: 'Expedition:expedition_supplyrun_short_t01', endTime: future },
        { state: 'ready', itemId: 'e-ready', templateId: 'Expedition:expedition_supplyrun_short_t01' },
      ] })
      .mockResolvedValue({ slots: [
        { state: 'in-flight', itemId: 'e-flight', templateId: 'Expedition:expedition_supplyrun_short_t01', endTime: future },
      ] })

    await AutoExpeditions.ensureStarted(['a'])

    expect(mock.collect).toHaveBeenCalledTimes(1)
    expect(mock.data.a.lastCollected).toBe(1)
  })
  it('skips ensureStarted when nextRunAt is future, nothing is ready, and one is in-flight', async () => {
    const future = new Date(Date.now() + 30 * 60 * 1000).toISOString()
    mock.data = {
      a: { enabled: true, rewardTypes: ['Materials'], recycleBelow: 'off', notificationsEnabled: false, nextRunAt: future },
    }
    mock.board.mockReset().mockResolvedValueOnce({
      slots: [{ state: 'in-flight', itemId: 'e-flight', templateId: 'Expedition:expedition_supplyrun_short_t01', endTime: future }],
    })

    await AutoExpeditions.ensureStarted(['a'])

    expect(mock.collect).not.toHaveBeenCalled()
    expect(mock.query).not.toHaveBeenCalled()
  })
  it('preserves earlier collections and handles invalid endTime when a later start fails', async () => {
    mock.data = { a: { enabled: true, rewardTypes: ['Materials'], recycleBelow: 'off', notificationsEnabled: false } }
    mock.board.mockReset()
      .mockResolvedValueOnce({ slots: [
        { state: 'ready', itemId: 'e-ready', templateId: 'Expedition:expedition_supplyrun_short_t01' },
      ] })
      .mockResolvedValueOnce({ slots: [
        { state: 'in-flight', itemId: 'e-bad-time', templateId: 'Expedition:expedition_supplyrun_short_t01', endTime: 'invalid-date' },
        {
          state: 'available', itemId: 'e-avail', templateId: 'Expedition:expedition_supplyrun_short_t01',
          name: 'Supply Run', durationMinutes: 10, criteria: [], suggestedSquadId: 'Squad_1',
          suggestedHeroIds: ['hero-1'], targetPower: 10, suggestedPower: 12, tier: 1,
        },
      ] })
    mock.start.mockRejectedValueOnce({ response: { data: { errorMessage: 'Squad busy' } } })

    const result = await AutoExpeditions.run('a')

    expect(result.collected).toBe(1)
    expect(result.success).toBe(false)
    expect(result.errors).toEqual(['Squad busy'])
    expect(mock.data.a.lastCollected).toBe(1)
    expect(mock.data.a.lastError).toBe('Squad busy')
    expect(mock.data.a.history?.map((entry) => entry.action)).toEqual(['collected', 'start-error'])
  })
})
