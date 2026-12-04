import { createMemoryHistory, createRouter } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Exercise the real route lifecycle without loading the desktop UI or IPC.
vi.mock('../../__root', async () => {
  const { createRootRoute } = await import('@tanstack/react-router')
  return { Route: createRootRoute() }
})
vi.mock('./-page', () => ({
  DefendersPage: () => null,
  HeroesPage: () => null,
  SchematicsPage: () => null,
  SurvivorsPage: () => null,
}))

import { Route as RootRoute } from '../../__root'
import { Route as SchematicsRoute } from '../schematics/route'
import { Route as HeroesRoute } from '../heroes/route'
import { Route as DefendersRoute } from '../defenders/route'
import { Route as SurvivorsRoute } from '../survivors/route'
import { defaultInventoryFilters, useInventoryStore } from '../../../state/stw-operations/inventory'

const paths = [
  '/stw-operations/schematics',
  '/stw-operations/heroes',
  '/stw-operations/defenders',
  '/stw-operations/survivors',
] as const

function makeRouter() {
  return createRouter({
    routeTree: RootRoute.addChildren([
      SchematicsRoute, HeroesRoute, DefendersRoute, SurvivorsRoute,
    ]),
    history: createMemoryHistory({ initialEntries: ['/stw-operations/heroes'] }),
  })
}

beforeEach(() => {
  useInventoryStore.setState({
    filters: { ...defaultInventoryFilters, kinds: ['hero'], search: 'ninja' },
    selection: { alice: ['hero-guid'] },
  })
})

describe('inventory route loading', () => {
  it.each(paths)('preserves the visible Heroes view while preloading %s', async (to) => {
    const router = makeRouter()
    await router.load()
    const before = useInventoryStore.getState()

    await router.preloadRoute({ to })

    expect(router.state.location.pathname).toBe('/stw-operations/heroes')
    expect(useInventoryStore.getState().filters).toBe(before.filters)
    expect(useInventoryStore.getState().selection).toBe(before.selection)
  })

  it('leaves the outgoing view intact until the destination page mounts', async () => {
    const router = makeRouter()
    await router.load()
    const before = useInventoryStore.getState()

    await router.navigate({ to: '/stw-operations/schematics' })

    expect(router.state.location.pathname).toBe('/stw-operations/schematics')
    expect(useInventoryStore.getState().filters).toBe(before.filters)
    expect(useInventoryStore.getState().selection).toBe(before.selection)
  })
})
