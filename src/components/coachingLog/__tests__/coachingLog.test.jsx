import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NoteText } from '../NoteText'
import { SessionView } from '../SessionView'
import { SessionList } from '../SessionList'
import { OpenActionItems } from '../OpenActionItems'
import { openActionItems } from '../../../lib/coachingLog'

// What the Coaching Log's read views put on the page, rendered to markup
// (no browser): the editor and the page's saves are checked in a browser.

const session = (over) => ({
  id: 's1', session_at: '2026-12-05T19:30:00.000Z', title: 'Mulligans vs Ruby/Amethyst', coach: 'Dana',
  notes: 'Keep a **turn-2** play', takeaways: ['Tempo first'],
  action_items: [{ text: 'Play 10 games', done: true }, { text: 'Flag inked finishers', done: false }],
  games: [], ...over,
})
const noop = () => {}

describe('NoteText', () => {
  const html = (text) => renderToStaticMarkup(<NoteText text={text} />)

  it('renders marks as elements and keeps line breaks', () => {
    const out = html('one **two** *three*\nfour\n\n- a\n- b')
    expect(out).toContain('one <strong>two</strong> <em>three</em>')
    expect(out).toContain('<br/>four')
    expect(out).toMatch(/<ul[^>]*><li>a<\/li><li>b<\/li><\/ul>/)
  })

  it('opens links in a new tab without handing over the opener', () => {
    const out = html('[game 2](https://duels.ink/replay/abc) https://duels.ink/replay/xyz')
    expect(out).toMatch(/<a href="https:\/\/duels\.ink\/replay\/abc" target="_blank" rel="noreferrer"[^>]*>game 2<\/a>/)
    expect(out).toMatch(/<a href="https:\/\/duels\.ink\/replay\/xyz"[^>]*>https:\/\/duels\.ink\/replay\/xyz<\/a>/)
  })

  // A coach link shows someone else's notes, so none of this may become markup.
  it('shows HTML and script addresses as text', () => {
    const out = html('<img src=x onerror=alert(1)> <script>alert(1)</script> [x](javascript:alert(1)) **<b>bold</b>**')
    expect(out).not.toContain('<img')
    expect(out).not.toContain('<script')
    expect(out).not.toContain('<b>')
    expect(out).not.toContain('<a ')
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(out).toContain('<strong>&lt;b&gt;bold&lt;/b&gt;</strong>')
  })

  it('cannot break out of a link address', () => {
    const out = html('https://example.com/"onmouseover="alert(1)')
    expect(out).toContain('href="https://example.com/&quot;onmouseover=&quot;alert(1"')
    expect(out).not.toContain('" onmouseover="')
  })
})

describe('SessionView', () => {
  it('shows the session with its counts, takeaways and formatted notes', () => {
    const out = renderToStaticMarkup(<SessionView session={session()} onToggle={noop} />)
    expect(out).toContain('Mulligans vs Ruby/Amethyst')
    expect(out).toContain('with Dana')
    expect(out).toContain('1 of 2 done')
    expect(out).toContain('Tempo first')
    expect(out).toContain('<strong>turn-2</strong>')
    expect(out).not.toContain('Games reviewed')
  })

  it('ticks done items and lets the owner tick the rest', () => {
    const out = renderToStaticMarkup(<SessionView session={session()} onToggle={noop} />)
    expect(out.match(/<input[^>]*type="checkbox"[^>]*>/g)).toHaveLength(2)
    expect(out.match(/<input[^>]*checked=""[^>]*>/g)).toHaveLength(1)
    expect(out).not.toContain('disabled')
  })

  it('is read-only for a coach: no onToggle disables every checkbox', () => {
    const out = renderToStaticMarkup(<SessionView session={session()} />)
    expect(out.match(/<input[^>]*disabled=""[^>]*>/g)).toHaveLength(2)
  })

  it('leaves out the sections a session does not have', () => {
    const out = renderToStaticMarkup(<SessionView session={session({ coach: '', notes: '', takeaways: [], action_items: [] })} />)
    for (const label of ['with ', 'Key takeaways', 'Action items', 'Notes']) expect(out).not.toContain(label)
  })

  it('lists attached games with their replay links', () => {
    const games = [{ kind: 'game', duels_id: 'g1', note: 'Slow hand', created_at: '2026-12-04T20:10:00Z', replay_id: 'r1', result: 'loss', opp_name: 'Inkwell_Mara', opp_colors: 'Ruby/Amethyst', decklist: null }]
    const out = renderToStaticMarkup(<SessionView session={session({ games })} />)
    expect(out).toContain('Games reviewed · 1')
    expect(out).toContain('vs Inkwell_Mara')
    expect(out).toContain('Slow hand')
    expect(out).toContain('href="https://duels.ink/replay/r1"')
  })
})

describe('SessionList', () => {
  const list = (props) => renderToStaticMarkup(
    <SessionList sessions={[]} selectedId={null} onSelect={noop} query="" onQuery={noop} empty="Nothing here" {...props} />,
  )

  it('marks the selected session and badges open action items', () => {
    const out = list({
      selectedId: 's1',
      sessions: [session(), session({ id: 's2', title: 'Done one', action_items: [{ text: 'x', done: true }] }), session({ id: 's3', title: 'No items', action_items: [] })],
    })
    expect(out.match(/aria-current="true"/g)).toHaveLength(1)
    expect(out).toMatch(/aria-current="true"[^>]*>.*?Mulligans vs Ruby\/Amethyst/)
    expect(out).toContain('1 open')
    expect(out.match(/All done/g)).toHaveLength(1)
    expect(out).not.toContain('Nothing here')
  })

  it('says why the list is empty', () => {
    expect(list({ query: 'zzz' })).toContain('Nothing here')
  })
})

describe('OpenActionItems', () => {
  const render = (sessions) => renderToStaticMarkup(<OpenActionItems groups={openActionItems(sessions)} onToggle={noop} onOpen={noop} />)

  it('lists only unticked items, under their session', () => {
    const out = render([session(), session({ id: 's2', title: 'All ticked', action_items: [{ text: 'x', done: true }] })])
    expect(out).toContain('Mulligans vs Ruby/Amethyst')
    expect(out).toContain('Flag inked finishers')
    expect(out).not.toContain('Play 10 games')
    expect(out).not.toContain('All ticked')
  })

  it('has an empty state', () => {
    expect(render([])).toContain('No open action items')
  })
})
