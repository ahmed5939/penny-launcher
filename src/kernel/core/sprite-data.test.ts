import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import data from '../../data/sprites.json'
import { buildSpriteCollection, parseRelicId, selectSpriteSeason, variantLabel } from './sprite-collection'
import seasonalInventory from './__fixtures__/sprite-season-inventory.json'
import { spriteModules } from '../../config/fortnite/sprite-modules'
import type { SpriteInventoryResponse } from '../../types/services/sprites'

describe('current sprite catalogue', () => {
  it('reads the real seasonal response shape: 58 owned current sprites and one lost', () => {
    // Sanitized Epic response: account ids removed, XP cleared and Dust changed.
    // The legacy module alone only contains the starter Fire sprite.
    // JSON imports infer optional undefined keys across heterogeneous modules;
    // the wire format uses independent Record<string, number> maps.
    const collection = buildSpriteCollection({}, seasonalInventory as unknown as SpriteInventoryResponse)
    const current = selectSpriteSeason(collection, 'c7ms')
    expect(current).toMatchObject({
      totalVariants: 59, ownedVariants: 58, lostVariants: 1, spriteDust: 12345,
    })
    expect(current.families.find((f) => f.family === 'WhiteTiger')?.variants
      .find((v) => v.variant === 'cursed')).toMatchObject({ status: 'lost', owned: false })
    expect(selectSpriteSeason(collection, 'c7s3')).toMatchObject({ ownedVariants: 1, spriteDust: 10 })
    expect(selectSpriteSeason(collection, 'c7s4').spriteDust).toBeNull()
    expect(collection.spriteDust).toBe(12345)
    expect(collection.ownedVariants).toBe(59)
  })

  it('counts a season that answered 404 as holding no Dust, not an unknown balance', () => {
    const current = spriteModules.find((m) => m.season === data.currentSeason)!
    const collection = buildSpriteCollection({}, {
      inventory: [],
      requestedModuleIds: spriteModules.map((m) => m.id),
      emptyModuleIds: [current.id],
    })
    expect(collection.spriteDust).toBe(0)
    expect(collection.spriteDustSeason).toBe(data.currentSeason)

    // An answered module that lists no Dust holds none, rather than "unknown".
    expect(buildSpriteCollection({}, {
      inventory: [{ moduleId: current.id, counts: { CoinPile_Variant_A: 2 } }],
      requestedModuleIds: [current.id],
    }).spriteDust).toBe(0)
  })

  it('takes the equipped sprite from the current season, where None means nothing', () => {
    // The fixture's old module still names its starter; the current one says None.
    const collection = buildSpriteCollection({}, seasonalInventory as unknown as SpriteInventoryResponse)
    expect(collection.equippedRelicId).toBeNull()

    const current = spriteModules.find((m) => m.season === data.currentSeason)!
    const older = spriteModules.find((m) => m.season !== data.currentSeason)!
    expect(buildSpriteCollection({}, { inventory: [
      { moduleId: older.id, metadata: '{"EquippedVariant":"Spitfire_Variation_A"}' },
      { moduleId: current.id, metadata: '{"EquippedVariant":"CoinPile_Variant_A"}' },
    ] }).equippedRelicId).toBe('CoinPile_Variant_A')
    expect(buildSpriteCollection({}, { inventory: [
      { moduleId: older.id, metadata: '{"EquippedVariant":"Spitfire_Variation_A"}' },
    ] }).equippedRelicId).toBe('Spitfire_Variation_A')
    // A newer season's explicit None is an unequip, even without current metadata.
    expect(buildSpriteCollection({}, { inventory: [
      { moduleId: spriteModules[0].id, metadata: '{"EquippedVariant":"Spitfire_Variation_A"}' },
      { moduleId: spriteModules[1].id, metadata: '{"EquippedVariant":"None"}' },
      { moduleId: current.id, counts: {} },
    ] }).equippedRelicId).toBeNull()
  })

  it('files a sprite the bundled data lacks under the season that returned it', () => {
    const current = spriteModules.find((m) => m.season === data.currentSeason)!
    const collection = buildSpriteCollection({
      Unreleased_Variant_A: { attributes: { summonCost: 300 }, _season: 'c7s4' },
    }, { inventory: [{
      moduleId: current.id,
      counts: { Brandnew_Variant_A: 2 },
    }] })
    expect(selectSpriteSeason(collection, data.currentSeason).families
      .map((f) => f.family)).toContain('Brandnew')
    expect(selectSpriteSeason(collection, 'c7s4').families
      .map((f) => f.family)).toEqual(expect.arrayContaining(['Unreleased']))
  })

  it('lists the 17 Treasure Hunters sprites and all 59 released forms', () => {
    const collection = buildSpriteCollection({}, null)
    const current = collection.families.filter((f) => f.season === data.currentSeason)
    expect(current).toHaveLength(17)
    expect(current.flatMap((f) => f.variants)).toHaveLength(59)
    expect(current.map((f) => f.name)).toEqual(expect.arrayContaining([
      'Halfpeel\'d', 'Mini Miku', 'Squiplash', 'Sir Oscar the Second', 'Zee',
    ]))
    expect(current.find((f) => f.name === 'Zee')?.variants).toHaveLength(1)
  })

  it('matches live LiquidGold and Jeweled IDs to the bundled Gold and Fortune forms', () => {
    const collection = buildSpriteCollection({
      CoinPile_Variant_LiquidGold: { attributes: { summonCost: 2000 } },
      CoinPile_Variant_Jeweled: { attributes: { summonCost: 1000 } },
    }, { inventory: [{
      counts: { CoinPile_Variant_LiquidGold: 2, CoinPile_Variant_Jeweled: 2 },
      entitlementMetadata: { CoinPile_Variant_LiquidGold: '{"xp":500,"ml":true}' },
      metadata: '{"EquippedVariant":"CoinPile_Variant_LiquidGold"}',
    }] })
    const family = collection.families.find((f) => f.family === 'CoinPile')!
    expect(family.variants).toHaveLength(4)
    expect(family.ownedCount).toBe(2)
    expect(family.variants.find((v) => v.variant === 'gold')).toMatchObject({
      variantLabel: 'Gold', owned: true, equipped: true, mastered: true, summonCost: 2000,
    })
    expect(family.variants.find((v) => v.variant === 'fortune')).toMatchObject({
      variantLabel: 'Fortune', owned: true, summonCost: 1000,
    })
  })

  it('preserves historical family keys while recognising the game-file IDs', () => {
    expect(parseRelicId('JonesySprite_Variant_A')).toEqual({ family: 'Jonesy', variant: 'base' })
    expect(parseRelicId('KlomboSprite_Variant_Hacker')).toEqual({ family: 'Klombo', variant: 'hacker' })
    expect(variantLabel('hacker')).toBe('Loot Hacker')
    expect(variantLabel('reaper')).toBe('Bounty Hunter')
    expect(variantLabel('tricktreat')).toBe('Trick or Treat')
    const collection = buildSpriteCollection({}, { inventory: [{ counts: {
      JonesySprite_Variant_A: 2, Jonesy_Variant_A: 2,
    } }] })
    expect(collection.families.find((f) => f.family === 'Jonesy')?.ownedCount).toBe(1)
  })

  it('bundles an image and a matching exact backend ID for every released form', () => {
    for (const [family, info] of Object.entries(data.families)) {
      for (const [variant, filename] of Object.entries(info.icons)) {
        expect(existsSync(path.resolve('assets/images/sprites', filename)), filename).toBe(true)
        const relicId = (info.relicIds as Record<string, string>)[variant]
        expect(parseRelicId(relicId), relicId).toEqual({ family, variant })
      }
    }
  })

  it('keeps the exact LiquidGold backend ID when the live catalogue is unavailable', () => {
    const family = buildSpriteCollection({}, null).families.find((f) => f.family === 'CoinPile')!
    expect(family.variants.find((v) => v.variant === 'gold')?.relicId).toBe('CoinPile_Variant_LiquidGold')
  })
})
