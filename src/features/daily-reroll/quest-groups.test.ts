import { describe, expect, it } from 'vitest'

import dailyTargets from '../../data/dailiy-quests.json'
import { groupDailyQuests } from './quest-groups'

const catalogue = Object.keys(dailyTargets).map((id) => ({
  templateId: `Quest:${id}`,
  name: id,
}))

describe('daily quest categories', () => {
  it('categorizes the full known catalogue exactly once without a fallback', () => {
    const groups = groupDailyQuests(catalogue)
    expect(groups.map((group) => [group.category, group.quests.length])).toEqual([
      ['Husk extermination', 12],
      ['Mission specialist', 7],
      ['Daily destroy', 9],
      ['Exploration & discovery', 6],
      ['Survivor rescue', 2],
      ['Search & loot', 2],
    ])
    expect(groups.flatMap((group) => group.quests).map((q) => q.templateId).sort())
      .toEqual(catalogue.map((q) => q.templateId).sort())
  })

  it('uses template IDs regardless of casing or translated display names', () => {
    expect(groupDailyQuests([{ templateId: 'QUEST:DAILY_DESTROYGNOMES', name: 'Nains' }])[0].category)
      .toBe('Daily destroy')
  })

  it('groups All Together Now with Party of 25 under Survivor rescue', () => {
    const allTogether = {
      templateId: 'Quest:daily_high_priority',
      name: 'All Together Now',
      objectives: [{ description: 'Save 50 Survivors', count: 50 }],
    }
    const party = { templateId: 'Quest:daily_partyof50', name: 'Party of 25' }
    expect(groupDailyQuests([party, allTogether], 'Survivor rescue')).toEqual([
      { category: 'Survivor rescue', quests: [allTogether, party] },
    ])
  })

  it('keeps unfamiliar quests visible in a final fallback category', () => {
    const unknown = { templateId: 'Quest:daily_future_quest', name: 'New daily' }
    const groups = groupDailyQuests([unknown, ...catalogue])
    expect(groups.at(-1)).toEqual({ category: 'Other daily quests', quests: [unknown] })
  })

  it('sorts names within each category without changing the source order', () => {
    const quests = [
      { templateId: 'Quest:daily_destroybears', name: 'Zebra' },
      { templateId: 'Quest:daily_destroygnomes', name: 'Apple' },
    ]
    expect(groupDailyQuests(quests)[0].quests.map((quest) => quest.name)).toEqual(['Apple', 'Zebra'])
    expect(quests[0].name).toBe('Zebra')
  })

  it('searches names and categories, omits empty groups, and handles no matches', () => {
    expect(groupDailyQuests(catalogue, '  DESTROY  ').map((group) => group.category)).toEqual(['Daily destroy'])
    expect(groupDailyQuests(catalogue, 'gnomes')[0].quests).toHaveLength(1)
    expect(groupDailyQuests(catalogue, 'Search & loot')[0].quests).toHaveLength(2)
    expect(groupDailyQuests(catalogue, 'nothing matches')).toEqual([])
    expect(groupDailyQuests([])).toEqual([])
  })
})
