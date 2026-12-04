import type {
  SpriteCatalogResponse,
  SpriteInventoryResponse,
} from '../../types/services/sprites'

import { baseGameService } from '../config/base-game'
import { spriteInventoryService, spriteModules } from '../config/sprites'

/**
 * One season's catalogue, with summoning costs. An ordinary eg1 token.
 *
 * Each season is its own module with its own schema version, so each is
 * read on its own: one season moving or retiring must not cost the others
 * their summon costs. The trailing slash is deliberate — it is how the
 * client requests it.
 */
export function getSpriteCatalog({
  accessToken,
  moduleId,
  version,
}: {
  accessToken: string
  moduleId: string
  version: number | string
}) {
  return baseGameService.get<SpriteCatalogResponse>(
    `/extractablerelics/${moduleId}/${version}/getBackendCatalog/`,
    { headers: { Authorization: `bearer ${accessToken}` } }
  )
}

function statusOf(error: unknown) {
  return (error as { response?: { status?: number } } | null)?.response
    ?.status
}

/**
 * The account's relic collection, across every seasonal module.
 *
 * An EOS token, not eg1 — see `eosToken` in `kernel/core/locker.ts` — and,
 * as with the locker, the gateway wants the scheme spelled `Bearer`.
 *
 * A 404 for one module is that season's answer — the account holds nothing
 * there — so it reads as an empty module and the other seasons still count.
 * Any other failure, or a body without an inventory, fails the whole read:
 * guessing "empty" there would show owned sprites as missing.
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
      spriteInventoryService
        .get<SpriteInventoryResponse>(
          `/account/${accountId}/workspace/default/linkMode/live/inventory`,
          {
            params: { moduleFilters: `${module.id}:*`, includeMetadata: true },
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        )
        .catch((error: unknown) => {
          if (statusOf(error) === 404) {
            return null
          }

          throw error
        })
    )
  )

  if (
    responses.some(
      (response) => response && !Array.isArray(response.data?.inventory)
    )
  ) {
    throw new Error('Epic returned an unreadable sprite inventory')
  }

  const answered = responses.find((response) => response !== null)

  return {
    data: {
      ...answered?.data,
      accountId,
      inventory: responses.flatMap(
        (response) => response?.data.inventory ?? []
      ),
      requestedModuleIds: spriteModules.map((module) => module.id),
      // 404, or an answer with nothing in it: the season holds nothing.
      emptyModuleIds: spriteModules
        .filter(
          (_, index) =>
            responses[index] === null ||
            responses[index].data.inventory?.length === 0
        )
        .map((module) => module.id),
    } satisfies SpriteInventoryResponse,
  }
}
