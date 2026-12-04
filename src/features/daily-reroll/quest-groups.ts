import type { DailyRerollStatus } from './policy'

type Quest = DailyRerollStatus['quests'][number]

const categories = [
  'Husk extermination',
  'Mission specialist',
  'Daily destroy',
  'Exploration & discovery',
  'Survivor rescue',
  'Search & loot',
  'Other daily quests',
] as const

type Category = (typeof categories)[number]

function questCategory(templateId: string): Category {
  const template = templateId.toLowerCase().replace(/^quest:/, '')
  if (template.startsWith('daily_huskextermination_'))
    return 'Husk extermination'
  if (template.startsWith('daily_mission_')) return 'Mission specialist'
  if (template.startsWith('daily_destroy')) return 'Daily destroy'
  if (template.startsWith('daily_discovery_') || template === 'daily_explorezones')
    return 'Exploration & discovery'
  if (template === 'daily_partyof50' || template === 'daily_high_priority')
    return 'Survivor rescue'
  if (template === 'daily_safes' || template === 'daily_treasurechests')
    return 'Search & loot'
  return 'Other daily quests'
}

/** Group by stable template IDs so translated quest names keep their category. */
export function groupDailyQuests(quests: ReadonlyArray<Quest>, search = '') {
  const query = search.trim().toLocaleLowerCase()
  const groups = new Map<Category, Quest[]>()

  for (const quest of quests) {
    const category = questCategory(quest.templateId)
    if (
      query &&
      !quest.name.toLocaleLowerCase().includes(query) &&
      !category.toLocaleLowerCase().includes(query)
    ) continue

    const group = groups.get(category) ?? []
    group.push(quest)
    groups.set(category, group)
  }

  return categories.flatMap((category) => {
    const group = groups.get(category)
    return group ? [{
      category,
      quests: group.sort((a, b) =>
        a.name.localeCompare(b.name) || a.templateId.localeCompare(b.templateId),
      ),
    }] : []
  })
}
