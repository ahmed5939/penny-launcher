import type { DecoratedSurvivor } from './-hooks'
import type { FillPlan } from './-squad-model'
import type { ReactNode } from 'react'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../components/ui/dialog', () => {
  const passThrough = ({ children, className }: { children?: ReactNode; className?: string }) =>
    createElement('div', { className }, children)

  return {
    DialogDescription: passThrough,
    DialogFooter: passThrough,
    DialogHeader: passThrough,
    DialogTitle: passThrough,
  }
})

import { AutoFillReview } from './-auto-fill'
import { useSquads } from './-hooks'
import { SquadCard } from './-squad-card'

const emt = 'Squad_Attribute_Medicine_EMTSquad'

function ScoutingPartyCard({ indices }: { indices: Array<number> }) {
  const id = 'Squad_Attribute_Scavenging_ScoutingParty'
  const { squads, records } = useSquads(
    { accountId: 'test', survivors: [], unlockedSlots: { [id]: indices } },
    () => undefined
  )
  const squad = squads.find((entry) => entry.id === id)!

  return <SquadCard
    isAssigning={false}
    onAutoFill={vi.fn()}
    onClear={vi.fn()}
    onPick={vi.fn()}
    records={records}
    squad={squad}
  />
}

describe('squad availability', () => {
  it('disables auto-fill and shows no pickers for a locked squad', () => {
    const card = renderToStaticMarkup(<ScoutingPartyCard indices={[]} />)
    expect(card).toMatch(/<button[^>]*disabled=""/)
    expect(card).not.toContain('Pick a')
    expect(card).not.toContain('No lead')
  })

  it('offers just the two available slots when the lead is locked', () => {
    const card = renderToStaticMarkup(<ScoutingPartyCard indices={[1, 2]} />)
    expect(card).not.toContain('disabled=""')
    expect(card.match(/Pick a survivor/g)).toHaveLength(2)
    expect(card).toContain('2 empty')
    expect(card).not.toContain('Pick a lead')
    expect(card).not.toContain('No lead')
  })
})

function plan(before: number, after: number): FillPlan<DecoratedSurvivor> {
  return {
    assignments: [],
    changes: [{ before, after, moved: 1, slots: new Map(), squadId: emt }],
    moved: 1,
  }
}

function review(props: Partial<Parameters<typeof AutoFillReview>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(AutoFillReview, {
      isAssigning: false,
      onApply: () => undefined,
      onCancel: () => undefined,
      plan: plan(100, 100),
      squadIds: [emt],
      squads: [],
      ...props,
    })
  )
}

describe('auto-fill review', () => {
  it('locks Cancel while the move is running', () => {
    expect(review({ isAssigning: true })).toMatch(/<button[^>]*disabled=""[^>]*>Cancel<\/button>/)
    expect(review({ isAssigning: false })).not.toMatch(/<button[^>]*disabled=""[^>]*>Cancel<\/button>/)
  })

  it('does not colour a zero net gain as a success', () => {
    expect(review({ plan: plan(100, 100) })).toMatch(
      /F\.O\.R\.T\.\s*<span class="[^"]*text-muted-foreground[^"]*">±0<\/span>/
    )
  })

  it('colours a net gain as a success', () => {
    expect(review({ plan: plan(100, 150) })).toMatch(
      /F\.O\.R\.T\.\s*<span class="[^"]*text-success[^"]*">\+50<\/span>/
    )
  })
})
