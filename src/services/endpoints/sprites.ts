import type {
  SpriteCatalogResponse,
  SpriteInventoryResponse,
} from '../../types/services/sprites'

import { baseGameService } from '../config/base-game'
import {
  spriteInventoryService,
  spriteModules,
  spriteModuleId,
  spriteModuleVersion,
} from '../config/sprites'

/**
 * Seasonal catalogues, with summoning costs. An ordinary eg1 token.
 *
 * The trailing slash is deliberate — it is how the client requests it.
 * `version` overrides the original module when its configured version moves.
 */
export async function getSpriteCatalog({
  accessToken,
  version = spriteModuleVersion,
}: {
  accessToken: string
  version?: number | string
}) {
  const responses = await Promise.all(
    spriteModules.map((module) =>
      baseGameService.get<SpriteCatalogResponse>(
        `/extractablerelics/${module.id}/${module.id === spriteModuleId ? version : module.catalogVersion}/getBackendCatalog/`,
        { headers: { Authorization: `bearer ${accessToken}` } }
      )
    )
  )

  return {
    ...responses[0],
    data: Object.assign({}, ...responses.map((response) => response.data)) as SpriteCatalogResponse,
  }
}

/**
 * The account's relic collection.
 *
 * An EOS token, not eg1 — see `eosToken` in `kernel/core/locker.ts` — and,
 * as with the locker, the gateway wants the scheme spelled `Bearer`.
 */
export async function getSpriteInventory({
  accessToken,
  accountId,
}: {
  accessToken: string
  accountId: string
}) {
  const responses = await Promise.all(
    spriteModules.map((module) =>
      spriteInventoryService.get<SpriteInventoryResponse>(
        `/account/${accountId}/workspace/default/linkMode/live/inventory`,
        {
          params: { moduleFilters: `${module.id}:*`, includeMetadata: true },
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      )
    )
  )

  // Do not convert a failed seasonal request into an empty collection. That
  // would label owned sprites as missing. Let the caller show the read error.
  if (responses.some((response) => !Array.isArray(response.data?.inventory))) {
    throw new Error('Epic returned an unreadable sprite inventory')
  }
  return {
    ...responses[0],
    data: {
      ...responses[0].data,
      inventory: responses.flatMap((response) => response.data.inventory ?? []),
      requestedModuleIds: spriteModules.map((module) => module.id),
    },
  }
}
