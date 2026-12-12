import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { roomFromPdf, pdfName } from '../cardePdf'
import { roomFromFile } from '../cardeExport'

// Two decks drawn with ReportLab in the layout of carde.io's decklists PDF:
// a title that looks like a card line ("4 Aces"), an accented name, curly
// apostrophes, a name the PDF cut short with an ellipsis, and a player whose
// name has emoji, which carde.io draws as ZapfDingbats squares.
const pdf = readFileSync(new URL('./fixtures/carde-decklists.pdf', import.meta.url))
const CARDS = [
  { fullName: "Darkwing Duck & Launchpad - St. Canard's Finest" },
  { fullName: 'Tod - All Alone' },
]

describe('roomFromPdf', () => {
  it('reads the event and, per page, the player and the cards under the header rule', async () => {
    expect(await roomFromPdf(pdf, CARDS)).toEqual({
      event: 'Fixture Event',
      decks: [
        { player: 'Player One', list: ['4 Tod - All Alone', '3 Héctor Rivera - Street Musician', '1 I Find ’Em, I Flatten ’Em', "2 Darkwing Duck & Launchpad - St. Canard's Finest"].join('\n') },
        { player: 'TSD_��Two (P2)�', list: '4 Rafiki - Mystical Fighter\n2 Not A Card - Nope' },
      ],
    })
  })

  it('throws on a PDF with no decklists', async () => {
    await expect(roomFromPdf(new TextEncoder().encode('%PDF-1.3\n%%EOF'), CARDS)).rejects.toThrow('No decklists found in this file')
  })
})

describe('pdfName', () => {
  it('spells a Play Hub name as the PDF does: one U+FFFD per character WinAnsi lacks', () => {
    expect(pdfName('TSD_☠️Two (P2)🐄')).toBe('TSD_��Two (P2)�')
    expect(pdfName('Max “littlei999” Wendt é')).toBe('Max “littlei999” Wendt é')
  })
})

// The entry both upload points call (Field Breakdown, the Stream Overlay panel).
describe('roomFromFile', () => {
  it('reads a .pdf upload as the PDF', async () => {
    const room = await roomFromFile(new File([pdf], 'Event - decklists.PDF'), CARDS)
    expect(room.decks.map((d) => d.player)).toEqual(['Player One', 'TSD_��Two (P2)�'])
  })

  it('reads a JSON export as lists without an event or players', async () => {
    const json = JSON.stringify({ decklists: [{ sections: [{ section_key: 'main', cards: [{ name: 'Tod', quantity: 4 }] }] }, { sections: [{ section_key: 'main', cards: [{ name: 'Nope', quantity: 2 }] }] }] })
    expect(await roomFromFile(new File([json], 'decklists.json'), [{ name: 'Tod', fullName: 'Tod - All Alone', color: 'Emerald' }])).toEqual({
      event: '',
      decks: [{ player: '', list: '4 Tod - All Alone' }, { player: '', list: '2 Nope' }],
    })
  })
})
