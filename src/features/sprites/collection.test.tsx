import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { buildSpriteCollection } from '../../kernel/core/sprite-collection'
import { CollectionTab } from './collection'

describe('sprite collection season view', () => {
  it('opens on the current 59 forms and excludes historical ownership from its counters', () => {
    const collection = buildSpriteCollection({}, { inventory: [{ counts: {
      CoinPile_Variant_LiquidGold: 2,
      Water_Variant_Gold: 2,
    } }] })
    const html = renderToStaticMarkup(createElement(CollectionTab, {
      catalogue: null, collection, errorMessage: null, isLoading: false,
    }))
    expect(html).toContain('of 59 released')
    expect(html).toContain('of 17 sprites')
    expect(html).toContain('Mini Miku')
    expect(html).toContain('Sir Oscar the Second')
    expect(html).not.toContain('Gold Water')
    expect(html).toContain('aria-label="Season"')
    expect(html).toContain('All seasons')
    expect(html).toMatch(/aria-checked="true"[^>]*>Treasure Hunters/)
  })
})
