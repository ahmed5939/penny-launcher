import type { AccountData } from '../../types/accounts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildSpriteCollection,
  parseRelicId,
  prettifyFamily,
  variantLabel,
} from './sprite-collection'
import { Sprites } from './sprites'
import { SpriteHistory } from './sprite-history'
import { spriteModules } from '../../config/fortnite/sprite-modules'

const mock = vi.hoisted(() => ({
  send: vi.fn(),
  record: vi.fn(),
  getSpriteCatalog: vi.fn(),
  getSpriteInventory: vi.fn(),
}))

vi.mock('../startup/accounts', () => ({
  AccountsManager: { getAccountById: () => undefined },
}))
vi.mock('../startup/windows/main', () => ({
  MainWindow: {
    instance: { isDestroyed: () => false, webContents: { send: mock.send } },
  },
}))
vi.mock('../runtime-log', () => ({
  RuntimeLog: { error: vi.fn(), info: vi.fn() },
}))
vi.mock('./authentication', () => ({
  Authentication: { verifyAccessToken: async () => 'test-only-token' },
}))
vi.mock('./locker', () => ({ eosToken: async () => 'test-only-eos-token' }))
vi.mock('./sprite-history', () => ({
  SpriteHistory: {
    record: mock.record,
    catalogueStatus: async () => null,
    observeCatalogue: async () => undefined,
    setCatalogueVersion: vi.fn(),
  },
}))
vi.mock('../../services/endpoints/sprites', () => ({
  getSpriteCatalog: mock.getSpriteCatalog,
  getSpriteInventory: mock.getSpriteInventory,
}))
vi.mock('../../services/config/sprites', async () => ({
  spriteModules: (await import('../../config/fortnite/sprite-modules'))
    .spriteModules,
  spriteModuleId: '70329e8f-f377-4a73-90cf-76b7ace87a07',
  spriteModuleVersion: '13',
}))

const data = {
  families: {
    Water: {
      name: 'Water',
      rarity: 'rare',
      season: 'c7s3',
      ability: 'Replenishes shields while in water.',
      icons: {
        base: 'https://example.test/water.webp',
        gold: 'https://example.test/water-gold.webp',
      },
    },
    Klombo: {
      name: 'Klombo',
      rarity: 'mythic',
      season: 'c7s4',
      ability: 'Grants a random item at each level.',
      icons: { base: 'https://example.test/klombo.webp' },
    },
  },
}

const catalog = {
  Water_Variant_Base: {
    templateId: 'ExtractableRelic:water_variant_base',
    attributes: { bIsStarter: true, summonCost: 100 },
  },
  Water_Variant_Gold: {
    templateId: 'ExtractableRelic:water_variant_gold',
    attributes: { bIsStarter: false, summonCost: 2700 },
  },
  Water_Variant_Galaxy: {
    attributes: { summonCost: 2700 },
  },
  Klombo_Variant_A: {
    attributes: { summonCost: 2000 },
  },
  Klombo_Variant_CheatMaster: {
    attributes: { summonCost: 2400 },
  },
  BushRangerSprite_Variation_A: {
    attributes: { summonCost: 100 },
  },
  Secret_Variant_A: {
    _private: true,
  },
  Currency_ExtractionPoints: {
    attributes: {},
  },
}

const inventory = {
  inventory: [
    {
      moduleId: '70329e8f-f377-4a73-90cf-76b7ace87a07',
      counts: {
        Water_Variant_Base: 2,
        Water_Variant_Gold: 2,
        Water_Variant_Galaxy: 1,
        Klombo_Variant_A: 2,
        Currency_ExtractionPoints: 4200,
      },
      entitlementMetadata: {
        Water_Variant_Base: '{"xp":15000,"ml":true}',
        Water_Variant_Gold: '{"xp":300,"ml":0}',
        Klombo_Variant_A: 'not json',
      },
      metadata: '{"StarterRelic":"Water_Variant_Base","EquippedVariant":"Water_Variant_Gold"}',
    },
  ],
}

describe('parseRelicId', () => {
  it('splits family from treatment and normalises the base spellings', () => {
    expect(parseRelicId('Water_Variant_Base')).toEqual({
      family: 'Water',
      variant: 'base',
    })
    expect(parseRelicId('Klombo_Variant_A')).toEqual({
      family: 'Klombo',
      variant: 'base',
    })
    expect(parseRelicId('BurntPeanut_Variation_A')).toEqual({
      family: 'BurntPeanut',
      variant: 'base',
    })
    expect(parseRelicId('SleepySprite_Variant_Galactic')).toEqual({
      family: 'SleepySprite',
      variant: 'galaxy',
    })
    expect(parseRelicId('Klombo_Variant_CheatMaster')).toEqual({
      family: 'Klombo',
      variant: 'cheatmaster',
    })
  })

  it('treats an id with no separator as a base relic of its own family', () => {
    expect(parseRelicId('Mystery')).toEqual({
      family: 'Mystery',
      variant: 'base',
    })
  })
})

describe('labels', () => {
  it('names treatments the way the game does', () => {
    expect(variantLabel('candy')).toBe('Gummy')
    expect(variantLabel('cheatmaster')).toBe('Cheat Master')
    expect(variantLabel('shiny')).toBe('Shiny')
  })

  it('makes a readable name from an unknown family id', () => {
    expect(prettifyFamily('BushRangerSprite')).toBe('Bush Ranger')
    expect(prettifyFamily('CosmicThunderDoubleJumpSprite')).toBe(
      'Cosmic Thunder Double Jump'
    )
    expect(prettifyFamily('8BitBlaster')).toBe('8 Bit Blaster')
  })
})

describe('buildSpriteCollection', () => {
  const collection = buildSpriteCollection(catalog, inventory, data)

  it('keeps every public catalogue relic and drops currency and private ones', () => {
    expect(collection.totalVariants).toBe(6)
    expect(
      collection.families.flatMap((family) =>
        family.variants.map((item) => item.relicId)
      )
    ).not.toContain('Secret_Variant_A')
  })

  it('sorts families rarest first and treatments in game order', () => {
    expect(collection.families.map((family) => family.name)).toEqual([
      'Klombo',
      'Water',
      'Bush Ranger',
    ])
    expect(
      collection.families[1].variants.map((item) => item.variant)
    ).toEqual(['base', 'gold', 'galaxy'])
  })

  it('reads ownership, xp, mastery and the equipped relic from the inventory', () => {
    /* Counts are states: 2 = owned, 1 = lost in the field, absent = never. */
    const water = collection.families.find((family) => family.name === 'Water')
    const [base, gold, galaxy] = water?.variants ?? []

    expect(base).toMatchObject({
      status: 'owned',
      owned: true,
      xp: 15000,
      mastered: true,
      equipped: false,
      starter: true,
      summonCost: 100,
      iconFile: 'https://example.test/water.webp',
    })
    expect(gold).toMatchObject({
      status: 'owned',
      owned: true,
      xp: 300,
      mastered: false,
      equipped: true,
      iconFile: 'https://example.test/water-gold.webp',
    })
    expect(galaxy).toMatchObject({
      status: 'lost',
      owned: false,
      lost: true,
      xp: null,
      mastered: false,
      /* No galaxy art in the data — the base picture stands in. */
      iconFile: 'https://example.test/water.webp',
    })
    expect(water?.ownedCount).toBe(2)
    expect(water?.lostCount).toBe(1)
    expect(water?.complete).toBe(false)
  })

  it('survives unparseable entitlement metadata', () => {
    const klombo = collection.families.find(
      (family) => family.name === 'Klombo'
    )

    expect(klombo?.variants[0]).toMatchObject({
      status: 'owned',
      owned: true,
      xp: null,
      mastered: false,
    })
  })

  it('falls back to a made-up name when the data file has no entry', () => {
    const bush = collection.families.find(
      (family) => family.family === 'BushRangerSprite'
    )

    expect(bush?.variants[0].status).toBe('missing')
    expect(bush).toMatchObject({
      name: 'Bush Ranger',
      rarity: 'common',
      iconFile: null,
    })
    expect(bush?.variants[0].resolved).toBe(false)
  })

  it('totals the collection', () => {
    expect(collection).toMatchObject({
      ownedVariants: 3,
      lostVariants: 1,
      masteredVariants: 1,
      spriteDust: 4200,
      equippedRelicId: 'Water_Variant_Gold',
    })
  })

  it('unions bundled treatments the live catalogue lacks', () => {
    /* Live getBackendCatalog only lists what is summonable right now. */
    const partial = {
      Water_Variant_Base: { attributes: { summonCost: 100 } },
    }
    const built = buildSpriteCollection(partial, null, data)
    const water = built.families.find((family) => family.name === 'Water')

    expect(built.totalVariants).toBe(3)
    expect(water?.variants.map((item) => item.variant)).toEqual([
      'base',
      'gold',
    ])

    const gold = water?.variants[1]

    expect(gold).toMatchObject({
      relicId: 'Water_Variant_Gold',
      summonCost: null,
      iconFile: 'https://example.test/water-gold.webp',
    })
  })

  it('matches inventory by creature and treatment, not raw id spelling', () => {
    const built = buildSpriteCollection(
      { Water_Variant_Gold: { attributes: { summonCost: 2700 } } },
      {
        inventory: [
          {
            counts: { Water_Variation_Gold: 2 },
            entitlementMetadata: { Water_Variation_Gold: '{"xp":9,"ml":1}' },
            metadata: '{"EquippedVariant":"Water_Variation_Gold"}',
          },
        ],
      },
      data
    )
    const gold = built.families
      .flatMap((family) => family.variants)
      .find((item) => item.relicId === 'Water_Variant_Gold')

    expect(gold).toMatchObject({
      owned: true,
      mastered: true,
      equipped: true,
      xp: 9,
    })
  })

  it('reads leftover XP with no count as a lost sprite', () => {
    /* Losing a relic clears its count but the XP entitlement survives. */
    const built = buildSpriteCollection(
      { Klombo_Variant_A: { attributes: { summonCost: 2000 } } },
      {
        inventory: [
          {
            counts: {},
            entitlementMetadata: { Klombo_Variant_A: '{"xp":500,"ml":0}' },
          },
        ],
      },
      data
    )
    const klombo = built.families
      .flatMap((family) => family.variants)
      .find((item) => item.relicId === 'Klombo_Variant_A')

    expect(klombo).toMatchObject({
      status: 'lost',
      lost: true,
      owned: false,
      xp: 500,
    })
    expect(built.lostVariants).toBe(1)
  })

  it('treats a missing inventory as an empty collection', () => {
    const empty = buildSpriteCollection(catalog, null, data)

    expect(empty.ownedVariants).toBe(0)
    expect(empty.lostVariants).toBe(0)
    expect(empty.spriteDust).toBeNull()
    expect(empty.equippedRelicId).toBeNull()
    expect(empty.totalVariants).toBe(6)
  })

  it('keeps owned relics that only the inventory knows about', () => {
    const built = buildSpriteCollection(
      {},
      {
        inventory: [
          {
            counts: { NewSprite_Variant_Gold: 2 },
            entitlementMetadata: {
              NewSprite_Variant_Gold: '{"xp":25,"ml":0}',
            },
          },
        ],
      },
      data
    )
    const newSprite = built.families.find(
      (family) => family.family === 'NewSprite'
    )?.variants[0]

    expect(newSprite).toMatchObject({
      relicId: 'NewSprite_Variant_Gold',
      variant: 'gold',
      status: 'owned',
      xp: 25,
      resolved: false,
    })
    expect(built.ownedVariants).toBe(1)
  })
})

describe('Sprites.request', () => {
  const account = {
    accountId: 'account-1',
    displayName: 'Tester',
  } as AccountData

  beforeEach(() => {
    mock.send.mockClear()
    mock.record.mockClear()
    mock.getSpriteCatalog.mockReset()
    mock.getSpriteInventory.mockReset()
    vi.mocked(SpriteHistory.setCatalogueVersion).mockClear()
  })

  it('sends no collection when the inventory cannot be read', async () => {
    mock.getSpriteCatalog.mockResolvedValue({ data: catalog })
    mock.getSpriteInventory.mockRejectedValue(new Error('Inventory is down'))

    await Sprites.request(account, true)

    expect(mock.send.mock.calls[0][1]).toMatchObject({
      accountId: 'account-1',
      collection: null,
      errorMessage: 'Collection: Inventory is down',
    })
    expect(mock.record).not.toHaveBeenCalled()
  })

  it('keeps every season a read answered when another season held nothing', async () => {
    mock.getSpriteCatalog.mockResolvedValue({ data: catalog })
    mock.getSpriteInventory.mockResolvedValue({
      data: { ...inventory, emptyModuleIds: [spriteModules[1].id] },
    })

    await Sprites.request(account, true)

    const payload = mock.send.mock.calls[0][1]
    expect(payload.errorMessage).toBeUndefined()
    expect(payload.collection.ownedVariants).toBe(3)
    expect(mock.record).toHaveBeenCalledTimes(1)
  })

  it('keeps the other seasons\' summon costs when one season\'s catalogue fails', async () => {
    mock.getSpriteCatalog.mockImplementation(
      async ({ moduleId }: { moduleId: string }) => {
        if (moduleId === spriteModules[2].id) {
          throw new Error('Season catalogue is down')
        }

        return {
          data: moduleId === spriteModules[0].id ? catalog : {},
        }
      }
    )
    mock.getSpriteInventory.mockResolvedValue({ data: inventory })

    await Sprites.request(account, true)

    const payload = mock.send.mock.calls[0][1]
    expect(payload.errorMessage).toBe(
      'Could not read the Treasure Hunters catalogue — try Refresh.'
    )
    const water = payload.collection.families.find(
      (family: { family: string }) => family.family === 'Water'
    )
    expect(water.variants[0].summonCost).toBe(100)
  })

  it('probes again on a later read when a probe failed for another reason', async () => {
    const moved = spriteModules[1]
    let probeDown = true
    const requested: Array<string> = []

    mock.getSpriteCatalog.mockImplementation(
      async ({ moduleId, version }: { moduleId: string; version: number }) => {
        if (moduleId !== moved.id) return { data: {} }
        requested.push(`${version}`)
        if (version === moved.catalogVersion) throw { response: { status: 404 } }
        if (probeDown) throw new Error('timeout')
        return { data: { Klombo_Variant_A: { attributes: { summonCost: 2000 } } } }
      }
    )
    mock.getSpriteInventory.mockResolvedValue({ data: inventory })

    await Sprites.request(account, true)
    probeDown = false
    requested.length = 0
    await Sprites.request(account, true)

    expect(requested).toEqual([`${moved.catalogVersion}`, `${moved.catalogVersion + 1}`])
    // An older season moving is logged, not bannered.
    expect(SpriteHistory.setCatalogueVersion).not.toHaveBeenCalled()
  })

  it('does not warn about a season whose catalogue Epic answers 4xx for', async () => {
    mock.getSpriteCatalog.mockImplementation(
      async ({ moduleId }: { moduleId: string }) => {
        if (moduleId === spriteModules[0].id) throw { response: { status: 404 } }
        return { data: moduleId === spriteModules[2].id ? catalog : {} }
      }
    )
    mock.getSpriteInventory.mockResolvedValue({ data: inventory })

    await Sprites.request(account, true)

    expect(mock.send.mock.calls[0][1].errorMessage).toBeUndefined()
  })

  describe('when the moved season\'s probe cannot finish', () => {
    const moved = spriteModules[2]
    const state = Sprites as unknown as {
      catalog: unknown
      catalogVersions: Map<string, number>
      probedModules: Set<string>
    }
    let probeDown = true
    let calls = 0

    beforeEach(() => {
      state.catalog = null
      probeDown = true
      calls = 0
      mock.getSpriteCatalog.mockImplementation(
        async ({ moduleId, version }: { moduleId: string; version: number }) => {
          calls++
          if (moduleId !== moved.id) return { data: moduleId === spriteModules[0].id ? catalog : {} }
          if (version === moved.catalogVersion) throw { response: { status: 404 } }
          if (probeDown) throw new Error('timeout')
          return { data: { CoinPile_Variant_A: { attributes: { summonCost: 500 } } } }
        }
      )
      mock.getSpriteInventory.mockResolvedValue({ data: inventory })
    })

    // Session state: put the season back for the tests that follow.
    afterEach(() => {
      state.catalog = null
      state.catalogVersions.set(moved.id, moved.catalogVersion)
      state.probedModules.delete(moved.id)
    })

    it('warns, does not cache, and a later ordinary read finds the moved version', async () => {
      await Sprites.request(account, true)
      expect(mock.send.mock.calls[0][1].errorMessage).toBe(
        'Could not read the Treasure Hunters catalogue — try Refresh.'
      )

      probeDown = false
      calls = 0
      mock.send.mockClear()
      await Sprites.request(account, false)
      expect(calls).toBeGreaterThan(0)
      expect(mock.send.mock.calls[0][1].errorMessage).toBeUndefined()
    })

    it('shares one probe between overlapping reads, so neither caches a partial catalogue', async () => {
      await Promise.all([Sprites.request(account, false), Sprites.request(account, false)])

      // Both reads warn; neither treats the in-flight probe as a retirement.
      for (const [, payload] of mock.send.mock.calls) {
        expect(payload.errorMessage).toContain(
          'Could not read the Treasure Hunters catalogue — try Refresh.'
        )
      }
      expect(mock.send).toHaveBeenCalledTimes(2)
      // One probe of the moved season, not two.
      const probes = mock.getSpriteCatalog.mock.calls.filter(
        ([{ moduleId, version }]) => moduleId === moved.id && version !== moved.catalogVersion
      )
      expect(probes).toHaveLength(4)

      probeDown = false
      calls = 0
      await Sprites.request(account, false)
      expect(calls).toBeGreaterThan(0)
    })
  })

  it('probes newer versions of only the season whose catalogue moved', async () => {
    const moved = spriteModules[2]
    const requested: Array<string> = []

    mock.getSpriteCatalog.mockImplementation(
      async ({ moduleId, version }: { moduleId: string; version: number }) => {
        requested.push(`${moduleId}@${version}`)

        if (moduleId === moved.id && version === moved.catalogVersion) {
          throw { response: { status: 404 } }
        }

        if (moduleId === moved.id && version !== moved.catalogVersion + 2) {
          throw { response: { status: 404 } }
        }

        return {
          data:
            moduleId === moved.id
              ? { CoinPile_Variant_A: { attributes: { summonCost: 500 } } }
              : {},
        }
      }
    )
    mock.getSpriteInventory.mockResolvedValue({ data: inventory })

    await Sprites.request(account, true)

    expect(requested.filter((id) => id.startsWith(moved.id))).toEqual([
      `${moved.id}@${moved.catalogVersion}`,
      `${moved.id}@${moved.catalogVersion + 1}`,
      `${moved.id}@${moved.catalogVersion + 2}`,
    ])
    expect(
      requested.filter((id) => id.startsWith(spriteModules[0].id))
    ).toEqual([`${spriteModules[0].id}@13`])

    mock.send.mockClear()
    requested.length = 0
    await Sprites.request(account, true)

    expect(requested).toContain(`${moved.id}@${moved.catalogVersion + 2}`)
    expect(SpriteHistory.setCatalogueVersion).toHaveBeenCalledWith(
      moved.catalogVersion + 2, expect.stringContaining('moved')
    )
  })

  it('keeps the collection when only the catalogue cannot be read', async () => {
    mock.getSpriteCatalog.mockRejectedValue(new Error('Catalogue is down'))
    mock.getSpriteInventory.mockResolvedValue({ data: inventory })

    await Sprites.request(account, true)

    expect(mock.send.mock.calls[0][1]).toMatchObject({
      collection: { ownedVariants: 3 },
      errorMessage: 'Catalogue: Catalogue is down',
    })
    expect(mock.record).toHaveBeenCalledTimes(1)
  })
})
