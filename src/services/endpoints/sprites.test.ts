import { beforeEach, describe, expect, it, vi } from 'vitest'
import { spriteModules } from '../../config/fortnite/sprite-modules'
import seasonalInventory from '../../kernel/core/__fixtures__/sprite-season-inventory.json'
import { getSpriteCatalog, getSpriteInventory } from './sprites'

const mock = vi.hoisted(() => ({ inventory: vi.fn(), catalog: vi.fn() }))
vi.mock('../config/base-game', () => ({ baseGameService: { get: mock.catalog } }))
vi.mock('../config/sprites', async () => ({
  spriteInventoryService: { get: mock.inventory },
  spriteModules: (await import('../../config/fortnite/sprite-modules')).spriteModules,
}))

beforeEach(() => { mock.inventory.mockReset(); mock.catalog.mockReset() })

describe('seasonal sprite reads', () => {
  it('requests every seasonal module explicitly and preserves all returned ownership', async () => {
    mock.inventory.mockImplementation(async (_url, config) => ({ data: {
      inventory: seasonalInventory.inventory.filter((m) => config.params.moduleFilters === `${m.moduleId}:*`),
    } }))
    const response = await getSpriteInventory({ accountId: 'test-account', accessToken: 'test-eos' })
    expect(mock.inventory).toHaveBeenCalledTimes(3)
    expect(mock.inventory.mock.calls.map(([, c]) => c.params.moduleFilters))
      .toEqual(spriteModules.map((m) => `${m.id}:*`))
    expect(response.data.inventory).toEqual(seasonalInventory.inventory)
    expect(response.data.requestedModuleIds).toEqual(spriteModules.map((m) => m.id))
    // The fixture account has nothing in Ch. 7 S4; an empty answer is empty.
    expect(response.data.emptyModuleIds).toEqual([spriteModules[1].id])
  })

  it('reads a season that answers 404 as empty and keeps the other seasons', async () => {
    mock.inventory.mockImplementation(async (_url, config) => {
      if (config.params.moduleFilters.startsWith(spriteModules[0].id)) {
        throw { response: { status: 404 } }
      }
      return { data: {
        inventory: seasonalInventory.inventory.filter((m) => config.params.moduleFilters === `${m.moduleId}:*`),
      } }
    })
    const response = await getSpriteInventory({ accountId: 'test-account', accessToken: 'test-eos' })
    expect(response.data.emptyModuleIds).toEqual([spriteModules[0].id, spriteModules[1].id])
    expect(response.data.inventory).toEqual(
      seasonalInventory.inventory.filter((m) => m.moduleId !== spriteModules[0].id))
  })

  it('reports a failed current-season read instead of returning all current sprites as missing', async () => {
    mock.inventory.mockImplementation(async (_url, config) => {
      if (config.params.moduleFilters.startsWith(spriteModules[2].id)) throw new Error('Current season unavailable')
      return { data: { inventory: [] } }
    })
    await expect(getSpriteInventory({ accountId: 'test-account', accessToken: 'test-eos' }))
      .rejects.toThrow('Current season unavailable')
  })

  it('rejects malformed successful payloads rather than treating them as empty inventories', async () => {
    mock.inventory.mockResolvedValue({ data: {} })
    await expect(getSpriteInventory({ accountId: 'test-account', accessToken: 'test-eos' }))
      .rejects.toThrow('unreadable sprite inventory')
  })

  it('reads one season\'s catalogue at the version asked for', async () => {
    mock.catalog.mockResolvedValue({ data: { CoinPile_Variant_LiquidGold: { attributes: { summonCost: 1000 } } } })
    const response = await getSpriteCatalog({ accessToken: 'test-game', moduleId: spriteModules[2].id, version: 3 })
    expect(mock.catalog.mock.calls.map(([url]) => url)).toEqual([
      `/extractablerelics/${spriteModules[2].id}/3/getBackendCatalog/`])
    expect(Object.keys(response.data)).toEqual(['CoinPile_Variant_LiquidGold'])
  })
})
