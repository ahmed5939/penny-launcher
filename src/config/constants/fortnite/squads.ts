/**
 * The eight survivor squads, and the slots each one has.
 *
 * Ids and slot semantics are from the Fortnite endpoint documentation
 * (`AssignWorkerToSquadBatch`): slot 0 is always the squad leader, slots 1–7
 * are the support survivors.
 *
 * @see https://github.com/LeleDerGrasshalmi/FortniteEndpointsDocumentation
 */

export const squadSlotCount = 8

export const squadLeaderSlotIndex = 0

export type SquadDefinition = {
  id: string
  label: string
  /** Which of the four homebase attributes this squad feeds. */
  attribute: 'arms' | 'medicine' | 'scavenging' | 'synthesis'
  /** Storm Shield reward suffix → the exact slot indices it opens. */
  slotUnlocks: Record<string, Array<number>>
}

/**
 * HomebaseNode:questreward_* items in the campaign profile. Scouting Party
 * starts with supports 1 and 2 before the lead becomes available.
 * @see https://github.com/PegLegFN/PegLegResources/blob/major/GameAssets/NamedItems/HomebaseNode.json
 * @see https://github.com/PegLegFN/PegLeg/blob/HEAD/Scenes/Desktop/Views/desktopSurvivorLoadoutView.tscn
 */
export const survivorSquads: Array<SquadDefinition> = [
  {
    id: 'Squad_Attribute_Medicine_EMTSquad',
    label: 'EMT Squad',
    attribute: 'medicine',
    slotUnlocks: {
      stonewood_squad_ssd5: [0, 1, 2, 3],
      cannyvalley_squad_ssd3: [4, 5, 6],
      cannyvalley_squad_ssd6: [7],
    },
  },
  {
    id: 'Squad_Attribute_Arms_FireTeamAlpha',
    label: 'Fire Team Alpha',
    attribute: 'arms',
    slotUnlocks: {
      stonewood_squad_ssd4: [0, 1, 2, 3],
      cannyvalley_squad_ssd2: [4, 5, 6],
      cannyvalley_squad_ssd5: [7],
    },
  },
  {
    id: 'Squad_Attribute_Scavenging_Gadgeteers',
    label: 'Gadgeteers',
    attribute: 'scavenging',
    slotUnlocks: {
      plankerton_squad_ssd1: [0, 1, 2],
      plankerton_squad_ssd5: [3],
      twinepeaks_squad_ssd1: [4, 5, 6],
      twinepeaks_squad_ssd5: [7],
    },
  },
  {
    id: 'Squad_Attribute_Synthesis_CorpsofEngineering',
    label: 'Corps of Engineering',
    attribute: 'synthesis',
    slotUnlocks: {
      stonewood_squad_ssd6: [0, 1, 2, 3],
      cannyvalley_squad_ssd4: [4, 5, 6],
      cannyvalley_squad_ssd6: [7],
    },
  },
  {
    id: 'Squad_Attribute_Medicine_TrainingTeam',
    label: 'Training Team',
    attribute: 'medicine',
    slotUnlocks: {
      plankerton_squad_ssd3: [0, 1, 2],
      plankerton_squad_ssd6: [3],
      twinepeaks_squad_ssd3: [4, 5, 6],
      twinepeaks_squad_ssd6: [7],
    },
  },
  {
    id: 'Squad_Attribute_Arms_CloseAssaultSquad',
    label: 'Close Assault Squad',
    attribute: 'arms',
    slotUnlocks: {
      plankerton_squad_ssd2: [0, 1, 2],
      plankerton_squad_ssd5: [3],
      twinepeaks_squad_ssd2: [4, 5, 6],
      twinepeaks_squad_ssd5: [7],
    },
  },
  {
    id: 'Squad_Attribute_Scavenging_ScoutingParty',
    label: 'Scouting Party',
    attribute: 'scavenging',
    slotUnlocks: {
      stonewood_squad_ssd1: [1, 2],
      stonewood_squad_ssd2: [0],
      stonewood_squad_ssd3: [3],
      cannyvalley_squad_ssd1: [4, 5, 6],
      cannyvalley_squad_ssd5: [7],
    },
  },
  {
    id: 'Squad_Attribute_Synthesis_TheThinkTank',
    label: 'The Think Tank',
    attribute: 'synthesis',
    slotUnlocks: {
      plankerton_squad_ssd4: [0, 1, 2],
      plankerton_squad_ssd6: [3],
      twinepeaks_squad_ssd4: [4, 5, 6],
      twinepeaks_squad_ssd6: [7],
    },
  },
]

export const squadLabelsById = survivorSquads.reduce(
  (accumulator, squad) => {
    accumulator[squad.id] = squad.label

    return accumulator
  },
  {} as Record<string, string>
)

/**
 * Which F.O.R.T. stat each attribute feeds. Scavenging (Gadgeteers, Scouting
 * Party) is Resistance and Synthesis (Corps of Engineering, The Think Tank)
 * is Tech — the attribute names read the other way round, which is how the
 * squads page once had them swapped.
 */
export const squadAttributeStats = {
  arms: 'offense',
  medicine: 'fortitude',
  scavenging: 'resistance',
  synthesis: 'technology',
} as const satisfies Record<SquadDefinition['attribute'], string>

/** The lead job that doubles a lead's power in each squad, as the profile spells it. */
export const squadLeadJobs: Record<string, string> = {
  Squad_Attribute_Arms_CloseAssaultSquad: 'IsMartialArtist',
  Squad_Attribute_Arms_FireTeamAlpha: 'IsSoldier',
  Squad_Attribute_Medicine_EMTSquad: 'IsDoctor',
  Squad_Attribute_Medicine_TrainingTeam: 'IsTrainer',
  Squad_Attribute_Scavenging_Gadgeteers: 'IsGadgeteer',
  Squad_Attribute_Scavenging_ScoutingParty: 'IsExplorer',
  Squad_Attribute_Synthesis_CorpsofEngineering: 'IsEngineer',
  Squad_Attribute_Synthesis_TheThinkTank: 'IsInventor',
}
