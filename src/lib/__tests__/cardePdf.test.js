import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { decklistsFromPdf } from '../cardePdf'

// Two decks drawn with ReportLab in the layout of carde.io's decklists PDF:
// a title that looks like a card line ("4 Aces"), an accented name, curly
// apostrophes, and a name the PDF cut short with an ellipsis.
const pdf = readFileSync(new URL('./fixtures/carde-decklists.pdf', import.meta.url))
const CARDS = [
  { fullName: "Darkwing Duck & Launchpad - St. Canard's Finest" },
  { fullName: 'Tod - All Alone' },
]

describe('decklistsFromPdf', () => {
  it('reads one list per page, the cards under the header rule only', async () => {
    expect(await decklistsFromPdf(pdf, CARDS)).toBe([
      '4 Tod - All Alone',
      '3 Héctor Rivera - Street Musician',
      '1 I Find ’Em, I Flatten ’Em',
      "2 Darkwing Duck & Launchpad - St. Canard's Finest",
      '',
      '4 Rafiki - Mystical Fighter',
      '2 Not A Card - Nope',
    ].join('\n'))
  })

  it('throws on a PDF with no decklists', async () => {
    await expect(decklistsFromPdf(new TextEncoder().encode('%PDF-1.3\n%%EOF'), CARDS)).rejects.toThrow('No decklists found in this file')
  })
})

// The entry both upload points call (Field Breakdown, the Stream Overlay panel).
describe('decklistsFromFile', () => {
  it('reads a .pdf upload as the PDF', async () => {
    const { decklistsFromFile } = await import('../cardeExport')
    const file = new File([pdf], 'Event - decklists.PDF')
    expect((await decklistsFromFile(file, CARDS)).split('\n\n')).toHaveLength(2)
  })
})
