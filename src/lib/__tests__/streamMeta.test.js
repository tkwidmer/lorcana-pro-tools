import { describe, it, expect } from 'vitest'
import { parseMeta, metaInks, metaSlices } from '../streamMeta'

describe('streamMeta', () => {
  it('parses the metagame text as counts or percentages', () => {
    expect(parseMeta('Emerald/Steel Midrange 7\nAmber/Sapphire Detectives: 5\n\nno number here\nOther 2')).toEqual({
      entries: [{ name: 'Emerald/Steel Midrange', value: 7 }, { name: 'Amber/Sapphire Detectives', value: 5 }, { name: 'Other', value: 2 }], percent: false,
    })
    expect(parseMeta('Ruby/Sapphire Pawpsicle 28%\nAmber/Steel Songs 12.5 %').percent).toBe(true)
    expect(metaInks('Emerald/Steel Midrange')).toEqual(['emerald', 'steel'])
    expect(metaInks('Amber Steel Songs')).toEqual(['amber', 'steel'])
    expect(metaInks('Pawpsicle')).toEqual([])
  })

  it('groups the lines into ink pairs, folding small pairs into Other only in a big room', () => {
    const small = metaSlices('Amber/Sapphire Detectives 3\nEmerald/Steel Midrange 4\nEmerald/Steel Touch Paradise 3\nSteel/Emerald Songs 1\nRuby/Amethyst Tempo 1', null)
    expect(small.players).toBe(12)
    expect(small.slices.map(s => [s.name, s.count, Math.round(s.share * 100), s.inks])).toEqual([
      ['Emerald / Steel', 8, 67, ['emerald', 'steel']], ['Amber / Sapphire', 3, 25, ['amber', 'sapphire']], ['Ruby / Amethyst', 1, 8, ['ruby', 'amethyst']],
    ])
    const big = metaSlices('Emerald/Steel Midrange 40\nAmber/Sapphire Detectives 15\nRuby/Amethyst Tempo 2\nPawpsicle 3', null)
    expect(big.players).toBe(60)
    expect(big.slices.map(s => [s.name, s.count])).toEqual([['Emerald / Steel', 40], ['Amber / Sapphire', 15], ['Other', 5]])
    expect(big.slices[2].inks).toEqual([])
    const pct = metaSlices('Emerald/Steel Midrange 40%\nAmber/Sapphire Detectives 35%', 120)
    expect(pct.players).toBe(120)
    expect(pct.slices.map(s => [s.name, s.count, s.share])).toEqual([['Emerald / Steel', null, 0.4], ['Amber / Sapphire', null, 0.35], ['Other', null, 0.25]])
    expect(metaSlices('', null)).toBeNull()
  })
})
