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

describe('parseNotes edge cases', () => {
  const line = (text) => parseNotes(text)[0].lines[0]

  it('leaves unclosed marks and a lone asterisk as typed', () => {
    expect(line('**never closed')).toEqual(['**never closed'])
    expect(line('3 * 4')).toEqual(['3 * 4'])
    expect(line('a ** b')).toEqual(['a ** b'])
  })

  it('formats inside a bullet and keeps a "-" without a space as text', () => {
    expect(parseNotes('- **keep** it\n-not a bullet')).toEqual([
      { type: 'ul', items: [[{ type: 'strong', children: ['keep'] }, ' it']] },
      { type: 'p', lines: [['-not a bullet']] },
    ])
  })

  it('starts a new list after a blank line', () => {
    expect(parseNotes('- a\n\n- b').map(b => b.items.length)).toEqual([1, 1])
  })

  it('links http and https only, wherever they sit in the line', () => {
    expect(line('http://a.co then ftp://b.co')).toEqual([{ type: 'link', href: 'http://a.co', text: 'http://a.co' }, ' then ftp://b.co'])
    expect(line('(https://a.co/x)')).toEqual(['(', { type: 'link', href: 'https://a.co/x', text: 'https://a.co/x' }, ')'])
  })

  it('keeps a query string and fragment in a bare link', () => {
    const href = 'https://duels.ink/replay/abc?turn=4&p=2#log'
    expect(line(`see ${href}, then`)).toEqual(['see ', { type: 'link', href, text: href }, ', then'])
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

  it('wraps at the very start and end of the text', () => {
    expect(wrapSelection('word', 0, 4, '*', 'x')).toEqual({ text: '*word*', start: 1, end: 5 })
  })

  it('links a placeholder when nothing is selected', () => {
    const out = insertLink('', 0, 0)
    expect(out.text).toBe('[link text](https://)')
    expect(out.text.slice(out.start, out.end)).toBe('https://')
  })

  it('bullets the caret line and keeps the caret where it was in the text', () => {
    expect(bulletLines('one\ntwo', 5, 5)).toEqual({ text: 'one\n- two', start: 7, end: 7 })
    expect(bulletLines('', 0, 0).text).toBe('- ')
  })

  it('what the toolbar writes is what parseNotes reads', () => {
    const bold = wrapSelection('keep this hand', 5, 9, '**', 'x').text
    expect(parseNotes(bold)[0].lines[0]).toEqual(['keep ', { type: 'strong', children: ['this'] }, ' hand'])
    const link = insertLink('replay', 0, 6).text.replace('https://', 'https://duels.ink/replay/a')
    expect(parseNotes(link)[0].lines[0]).toEqual([{ type: 'link', href: 'https://duels.ink/replay/a', text: 'replay' }])
    expect(parseNotes(bulletLines('a\nb', 0, 3).text)).toEqual([{ type: 'ul', items: [['a'], ['b']] }])
  })
})
