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
      version: 12,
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
      version: 11,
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

it('loads current quest text, Codex entries and shop items alongside legacy rows', async () => {
  vi.useFakeTimers()
  mocks.readFile.mockRejectedValue(new Error('No cache'))
  const files: Record<string, unknown> = {
    'Quest.json': {
      'Quest:Achievement_BuildStructures': {
        ItemName: 'Talented Builder',
        ItemDescription: 'Complete this quest to earn a banner.',
        Objectives: [{ BackendName: 'build_any_structure', Description: 'Build Structures', Count: 500000 }],
      },
    },
    'Hero.json': {
      'Hero:HID_Commando_007_R_T01': { ItemName: 'Support Specialist Hawk', SubType: 'Soldier' },
    },
    'Schematic.json': {
      'Schematic:SID_Assault_ArtDeco_SR_Crystal_T04': {
        ItemName: 'The Floor Flusher',
        Category: 'Ranged',
        CraftingRecipe: { Cost: { 'Ingredient:ingredient_crystal_quartz': 13 } },
      },
    },
    'Ammo.json': {
      'Ammo:Heavy': { ItemName: 'Ammo: Heavy Bullets' },
      'Ammo:Light': { DisplayName: 'Ammo: Light Bullets', Description: 'Legacy' },
    },
  }
  mocks.get.mockImplementation(async (url: string) => ({
    data: files[url.split('/').pop()!] ?? {},
  }))

  const { ItemDatabase } = await import('./item-database')
  const { records, total } = await ItemDatabase.snapshot()
  expect(total).toBe(5)
  expect(records['quest:achievement_buildstructures']).toMatchObject({
    name: 'Talented Builder',
    description: 'Complete this quest to earn a banner.',
    objectives: [{ backendName: 'build_any_structure', description: 'Build Structures', count: 500000 }],
  })
  expect(records['hero:hid_commando_007_r_t01'].name).toBe('Support Specialist Hawk')
  expect(records['schematic:sid_assault_artdeco_sr_crystal_t04']).toMatchObject({
    name: 'The Floor Flusher',
    category: 'Ranged',
    craftingCost: { 'Ingredient:ingredient_crystal_quartz': 13 },
  })
  expect(records['ammo:heavy'].name).toBe('Heavy Bullets')
  expect(records['ammo:light']).toMatchObject({ name: 'Light Bullets', description: 'Legacy' })
})
