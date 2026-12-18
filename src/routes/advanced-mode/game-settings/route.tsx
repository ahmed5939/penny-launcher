import { supportsLocalGame } from '../../../config/platform'
import { createRoute, lazyRouteComponent, redirect } from '@tanstack/react-router'

import { Route as RootRoute } from '../../__root'

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: '/advanced-mode/game-settings',
  beforeLoad: () => {
    if (!supportsLocalGame) throw redirect({ to: '/' })
  },
  component: lazyRouteComponent(() => import('./-page'), 'RouteComponent'),
})
