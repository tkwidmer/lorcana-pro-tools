import { describe, it, expect } from 'vitest'
import { parseNotes, wrapSelection, insertLink, bulletLines } from '../noteMarkup'

describe('parseNotes', () => {
  it('keeps line breaks in a paragraph and splits paragraphs on a blank line', () => {
    expect(parseNotes('one\ntwo\n\nthree')).toEqual([
      { type: 'p', lines: [['one'], ['two']] },
      { type: 'p', lines: [['three']] },
    ])
  })

  it('groups "- " lines into a list, apart from the text around them', () => {
    expect(parseNotes('Mulligans\n- keep\n- ship\nafter')).toEqual([
      { type: 'p', lines: [['Mulligans']] },
      { type: 'ul', items: [['keep'], ['ship']] },
      { type: 'p', lines: [['after']] },
    ])
  })

  it('parses bold, italic and nesting', () => {
    expect(parseNotes('a **b *c* e** d')[0].lines[0]).toEqual([
      'a ',
      { type: 'strong', children: ['b ', { type: 'em', children: ['c'] }, ' e'] },
      ' d',
    ])
  })

  it('links marked text and bare addresses, leaving trailing punctuation out', () => {
    expect(parseNotes('see [game 2](https://duels.ink/replay/abc) and https://duels.ink/replay/xyz.')[0].lines[0]).toEqual([
      'see ',
      { type: 'link', href: 'https://duels.ink/replay/abc', text: 'game 2' },
      ' and ',
      { type: 'link', href: 'https://duels.ink/replay/xyz', text: 'https://duels.ink/replay/xyz' },
      '.',
    ])
  })

  it('never links a non-http address or passes markup through', () => {
    expect(parseNotes('[x](javascript:alert(1)) <b>hi</b>')[0].lines[0]).toEqual(['[x](javascript:alert(1)) <b>hi</b>'])
  })

  it('is empty for blank text', () => {
    expect(parseNotes(' \n\n')).toEqual([])
  })
})

describe('toolbar edits', () => {
  it('wraps the selection and keeps it selected', () => {
    expect(wrapSelection('a word here', 2, 6, '**', 'bold text')).toEqual({ text: 'a **word** here', start: 4, end: 8 })
  })

  it('inserts a selected placeholder when nothing is selected', () => {
    expect(wrapSelection('ab', 1, 1, '*', 'italic text')).toEqual({ text: 'a*italic text*b', start: 2, end: 13 })
  })

  it('makes the selection a link and selects the address', () => {
    const out = insertLink('see replay', 4, 10)
    expect(out.text).toBe('see [replay](https://)')
    expect(out.text.slice(out.start, out.end)).toBe('https://')
  })

  it('bullets every line the selection touches, once', () => {
    expect(bulletLines('x\none\n- two\nthree', 4, 17).text).toBe('x\n- one\n- two\n- three')
  })
})
