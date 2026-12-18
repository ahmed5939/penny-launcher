import { supportsLocalGame } from '../../config/platform'
import { pageTabSearch } from '../../lib/navigation/page-tabs'
import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { Route as RootRoute } from '../__root'

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: '/settings',
  validateSearch: pageTabSearch(
    supportsLocalGame ? ['app', 'overlay', 'menu', 'accounts'] : ['app', 'menu', 'accounts'],
    'app'
  ),
  component: lazyRouteComponent(() => import('./-page'), 'RouteComponent'),
})
