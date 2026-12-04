import { beforeEach, describe, expect, it, vi } from 'vitest'
import { spriteModules } from '../../config/fortnite/sprite-modules'
import seasonalInventory from '../../kernel/core/__fixtures__/sprite-season-inventory.json'
import { getSpriteCatalog, getSpriteInventory } from './sprites'

const mock = vi.hoisted(() => ({ inventory: vi.fn(), catalog: vi.fn() }))
vi.mock('../config/base-game', () => ({ baseGameService: { get: mock.catalog } }))
vi.mock('../config/sprites', async () => ({
  spriteInventoryService: { get: mock.inventory },
  spriteModules: (await import('../../config/fortnite/sprite-modules')).spriteModules,
  spriteModuleId: '70329e8f-f377-4a73-90cf-76b7ace87a07',
  spriteModuleVersion: '13',
}))

beforeEach(() => { mock.inventory.mockReset(); mock.catalog.mockReset() })

describe('seasonal sprite reads', () => {
  it('requests every seasonal module explicitly and preserves all returned ownership', async () => {
    mock.inventory.mockImplementation((_url, config) => ({ data: {
      inventory: seasonalInventory.inventory.filter((m) => config.params.moduleFilters === `${m.moduleId}:*`),
    } }))
    const response = await getSpriteInventory({ accountId: 'test-account', accessToken: 'test-eos' })
    expect(mock.inventory).toHaveBeenCalledTimes(3)
    expect(mock.inventory.mock.calls.map(([, c]) => c.params.moduleFilters))
      .toEqual(spriteModules.map((m) => `${m.id}:*`))
    expect(response.data.inventory).toEqual(seasonalInventory.inventory)
    expect(response.data.requestedModuleIds).toEqual(spriteModules.map((m) => m.id))
  })

  it('reports a failed current-season read instead of returning all current sprites as missing', async () => {
    mock.inventory.mockImplementation((_url, config) => {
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

  it('merges seasonal summon costs rather than only reading the original catalogue', async () => {
    mock.catalog.mockImplementation((url: string) => ({ data: url.includes(spriteModules[2].id)
      ? { CoinPile_Variant_LiquidGold: { attributes: { summonCost: 1000 } } }
      : { Spitfire_Variation_A: { attributes: { summonCost: 100 } } },
    }))
    const response = await getSpriteCatalog({ accessToken: 'test-game' })
    expect(mock.catalog.mock.calls.map(([url]) => url)).toEqual(spriteModules.map((m) =>
      `/extractablerelics/${m.id}/${m.catalogVersion}/getBackendCatalog/`))
    expect(Object.keys(response.data)).toEqual(['Spitfire_Variation_A', 'CoinPile_Variant_LiquidGold'])
  })
})
