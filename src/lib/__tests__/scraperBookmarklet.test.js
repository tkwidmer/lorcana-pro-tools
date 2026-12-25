import { describe, it, expect } from 'vitest'
import { makeGenericBookmarkletCode, makeBookmarkletCode } from '../scraperBookmarklet'

const ORIGIN = 'https://inkbornforge.example'
// A bookmarklet is a javascript: URL; its body has to parse as a script.
const parses = (code) => { new Function(code.slice('javascript:'.length)); return true }

describe('makeGenericBookmarkletCode', () => {
  it('is a javascript: URL that parses, in both modes', () => {
    for (const newTab of [true, false]) {
      const code = makeGenericBookmarkletCode(ORIGIN, newTab)
      expect(code.startsWith('javascript:(function(){')).toBe(true)
      expect(parses(code)).toBe(true)
      expect(code).not.toContain('\n')
    }
  })

  it('opens the scraper in a new tab by default and posts the game to this origin', () => {
    const code = makeGenericBookmarkletCode(ORIGIN)
    expect(code).toBe(makeGenericBookmarkletCode(ORIGIN, true))
    expect(code).toContain(`window.open('${ORIGIN}/game-scraper?uuid='+uuid,'_blank')`)
    // Every update names its game, so the scraper keeps one game; and both sends (the ready handshake
    // and each later update) post the latest update, not the one that opened the tab.
    expect(code).toContain("window.__lorcanaMsg={type:'lorcana_game_data',uuid:uuid,game:d.game};")
    expect(code.split(`postMessage(window.__lorcanaMsg,'${ORIGIN}')`)).toHaveLength(3)
    expect(code).toContain("e.data.type==='lorcana_ready'")
    expect(code).not.toContain('window.location.href=')
  })

  it('navigates the page itself when not opening a new tab', () => {
    const code = makeGenericBookmarkletCode(ORIGIN, false)
    expect(code).toContain(`window.location.href='${ORIGIN}/game-scraper?uuid='+uuid;`)
    expect(code).not.toContain('window.open(')
    expect(code).not.toContain('postMessage')
  })

  it('reads the uuid from a spectate URL and only acts on spectator_update', () => {
    const code = makeGenericBookmarkletCode(ORIGIN)
    expect(code).toContain('match(/spectate\\/([a-f0-9-]+)/i)')
    expect(code).toContain("d.type==='spectator_update'&&d.game")
    expect(code).toContain('window.__lorcanaActive')
  })
})

describe('makeBookmarkletCode', () => {
  it('is a javascript: URL that parses and carries the uuid and origin', () => {
    const code = makeBookmarkletCode('abc-123', ORIGIN)
    expect(code.startsWith('javascript:(function(){')).toBe(true)
    expect(parses(code)).toBe(true)
    expect(code).toContain(`window.open('${ORIGIN}/game-scraper?uuid=abc-123&data='+encodeURIComponent(JSON.stringify(d.game)),'_blank')`)
  })
})
