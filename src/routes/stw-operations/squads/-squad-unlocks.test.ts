import type { SquadsPayload } from '../../../kernel/core/squads'

import { describe, expect, it, vi } from 'vitest'

import { survivorSquads } from '../../../config/constants/fortnite/squads'
import { Squads } from '../../../kernel/core/squads'
import { planAutoFill } from './-squad-model'

const mock = vi.hoisted(() => ({ query: vi.fn(), assign: vi.fn(), send: vi.fn() }))

vi.mock('../../../services/endpoints/mcp', () => ({
  getQueryProfile: mock.query,
  setAssignWorkerToSquadBatch: mock.assign,
}))
vi.mock('../../../kernel/core/authentication', () => ({
  Authentication: { verifyAccessToken: async () => 'token' },
}))
vi.mock('../../../kernel/startup/windows/main', () => ({
  MainWindow: { instance: { webContents: { send: mock.send } } },
}))

const account = { accountId: 'test', deviceId: 'device', displayName: 'Test', secret: 'test' }
const scouting = 'Squad_Attribute_Scavenging_ScoutingParty'
const emt = 'Squad_Attribute_Medicine_EMTSquad'
const allIds = survivorSquads.map((squad) => squad.id)

async function readProfile(items: Record<string, unknown>): Promise<SquadsPayload> {
  mock.query.mockResolvedValue({ data: { profileChanges: [{ profile: { items } }] } })
  await Squads.request(account)
  const payload = mock.send.mock.lastCall?.[1]
  expect(payload.errorMessage).toBeUndefined()
  return payload
}

describe('survivor squad unlocks', () => {
  it('sends only the two support slots unlocked by Stonewood 1 in an all-squads batch', async () => {
    const worker = { templateId: 'Worker:workerbasic_sr_t01' }
    const { survivors, unlockedSlots } = await readProfile({
      reward: { templateId: 'HomebaseNode:QuestReward_Stonewood_Squad_SSD1', quantity: 1 },
      lead: { templateId: 'Worker:managerexplorer_sr_t01' },
      first: worker,
      second: worker,
      third: worker,
    })

    const plan = planAutoFill(survivors, allIds, unlockedSlots)
    await Squads.assign(account, plan.assignments)

    expect(mock.assign).toHaveBeenCalledWith(expect.objectContaining({
      characterIds: ['first', 'second'],
      squadIds: [scouting, scouting],
      slotIndices: [1, 2],
    }))
  })

  it('combines rewards with occupied slots without opening gaps or locked squads', async () => {
    const { unlockedSlots } = await readProfile({
      occupied: {
        templateId: 'Worker:workerbasic_sr_t01',
        attributes: { squad_id: emt.toLowerCase(), squad_slot_idx: 7 },
      },
      emtReward: { templateId: 'HomebaseNode:questreward_stonewood_squad_ssd5', quantity: 1 },
      unrelated: { templateId: 'HomebaseNode:questreward_expedition_truck', quantity: 1 },
      inactive: { templateId: 'HomebaseNode:questreward_stonewood_squad_ssd1', quantity: 0 },
    })

    expect(unlockedSlots[emt]).toEqual([0, 1, 2, 3, 7])
    expect(unlockedSlots[scouting]).toEqual([])
  })

  it('opens all 64 slots with the six squad rewards from each zone', async () => {
    const items = Object.fromEntries(
      ['stonewood', 'plankerton', 'cannyvalley', 'twinepeaks'].flatMap((zone) =>
        Array.from({ length: 6 }, (_, i) => {
          const templateId = `HomebaseNode:questreward_${zone}_squad_ssd${i + 1}`
          return [templateId, { templateId, quantity: 1 }]
        })
      )
    )
    const { unlockedSlots } = await readProfile(items)

    for (const id of allIds) {
      expect(unlockedSlots[id]).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    }
  })
})
