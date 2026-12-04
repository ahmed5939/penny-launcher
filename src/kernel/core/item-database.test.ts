import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  readFile: vi.fn(),
  send: vi.fn(),
  get: vi.fn(),
}))
vi.mock('axios', () => ({ default: { get: mocks.get } }))
vi.mock('node:fs/promises', () => ({
  readFile: mocks.readFile,
  mkdir: vi.fn(),
  writeFile: vi.fn(),
}))
vi.mock('../runtime-log', () => ({ RuntimeLog: { error: vi.fn() } }))
vi.mock('../startup/data-directory', () => ({
  DataDirectory: { getDataDirectoryPath: () => '/cache' },
}))
vi.mock('../startup/windows/main', () => ({
  MainWindow: { instance: { webContents: { send: mocks.send } } },
}))
beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
})
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

it('shares concurrent reads, reuses warm data, then releases it and reloads from disk', async () => {
  vi.useFakeTimers()
  mocks.readFile.mockResolvedValue(
    JSON.stringify({
      version: 11,
      fetchedAt: new Date().toISOString(),
      records: { example: {} },
      ratings: {},
      alterationPools: {},
    }),
  )
  const { ItemDatabase } = await import('./item-database')
  await Promise.all([ItemDatabase.request(), ItemDatabase.request()])
  expect(mocks.readFile).toHaveBeenCalledTimes(1)
  await ItemDatabase.request()
  expect(mocks.readFile).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60_000)
  await ItemDatabase.request()
  expect(mocks.readFile).toHaveBeenCalledTimes(2)
  expect(mocks.send.mock.calls.at(-1)?.[1].total).toBe(1)
})

it('refreshes the previous cache and downloads permanent shop upgrade names and loadout artwork', async () => {
  vi.useFakeTimers()
  mocks.readFile.mockResolvedValue(
    JSON.stringify({
      version: 10,
      fetchedAt: new Date().toISOString(),
      records: { stale: {} },
    }),
  )
  mocks.get.mockImplementation(async (url: string) => ({
    data: url.endsWith('/Token.json')
      ? {
          'Token:accountinventorybonus': {
            DisplayName: 'Armory Slot',
            Rarity: 'Legendary',
          },
        }
      : url.endsWith('/CampaignHeroLoadout.json')
        ? {
            'CampaignHeroLoadout:purchaseabledefaultloadout': {
              DisplayName: 'Hero Loadout',
              ImagePaths: {
                SmallPreview:
                  'ExportedImages\\T-Icon-NewLoadoutConfiguration-64x.png',
                LargePreview:
                  'ExportedImages\\T-Icon-NewLoadoutConfiguration-128x.png',
              },
            },
          }
        : {},
  }))
  const { ItemDatabase } = await import('./item-database')
  await ItemDatabase.request()
  const payload = mocks.send.mock.calls.at(-1)?.[1]
  expect(payload.records.stale).toBeUndefined()
  expect(payload.records['token:accountinventorybonus'].name).toBe(
    'Armory Slot',
  )
  expect(
    payload.records['campaignheroloadout:purchaseabledefaultloadout'],
  ).toMatchObject({
    name: 'Hero Loadout',
    image: 'T-Icon-NewLoadoutConfiguration-64x.png',
    largeImage: 'T-Icon-NewLoadoutConfiguration-128x.png',
  })
})
