import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Input } from '../ui/Field'
import { Tabs, Tab } from '../ui/Tabs'
import { InkIcons } from '../InkIcons'
import { InkToggles } from '../InkToggles'
import { DqBadge } from '../PlayerTags'
import { DeckView } from '../DeckTabs'
import { LiveRoundNote } from './LiveRoundNote'
import { formatRecord } from '../../lib/resultsArchive'
import { TIEBREAKER_ABBR, formatTiebreakers, matchResultForPlayer, matchesPlayerName, recordLookup } from '../../lib/tournamentStandings'
import { WORLDS_EVENT_ID, WORLDS_FORMATS, WORLDS_PHOTO_IDS, WORLDS_TOP_CUT, hasInks, swissRecords, withDeckInks } from '../../lib/worldsHub'
import { deckInksById, formatOfMatch, worldsNotesPath } from '../../lib/worldsMatches'

function Tile({ label, children }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 min-w-[8rem]">
      <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</div>
      <div className="mt-1 flex items-center gap-2 text-2xl font-display text-gray-900">{children}</div>
    </div>
  )
}

// A deep-linked player's row scrolls into view once, on the first load.
let scrolledToPlayer = false
const scrollToOnce = (el) => {
  if (el && !scrolledToPlayer) {
    scrolledToPlayer = true
    el.scrollIntoView({ block: 'start' })
  }
}

// A player opened from Standings: photo, rank and records, each format's deck
// behind a tab, and their rounds.
function PlayerPanel({ entry, total, decks, matches, cardIndex, recordOf, format, setFormat, tiebreakers }) {
  const id = entry.player.id
  const parts = swissRecords(matches, id)
  const deck = decks.byFormat[format].get(String(id))
  const deckInks = (f) => decks.byFormat[f.key].get(String(id))?.inks ?? []
  const rounds = matches.filter((m) => m.player_match_relationships.some((r) => r.player?.id === id))
  // Caster notes for one round, each side with the deck inks of that round's format.
  const notesPath = (m) => {
    const [p1, p2] = withDeckInks([m], deckInksById(decks.byFormat[formatOfMatch(m).key]))[0].player_match_relationships
    return worldsNotesPath(p1, p2, m, decks.byFormat, recordOf)
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-6">
        {WORLDS_PHOTO_IDS.has(id) && <img src={`/worlds/cards/${id}.jpg`} alt="" className="h-64 rounded-lg" />}
        <div className="space-y-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-3xl uppercase tracking-wide text-gray-900">{entry.user_event_status.best_identifier}<DqBadge playerId={id} eventId={WORLDS_EVENT_ID} className="font-sans" /></h2>
            <div className="text-gray-500">
              Play Hub: {entry.player.best_identifier} ·{' '}
              <Link to={`/results/players/${id}`} className="text-forge-ink hover:underline">Player page: past events →</Link>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tile label="Rank">{entry.rank ?? '—'}<span className="text-base text-gray-400">/ {total}</span></Tile>
            <Tile label="Record">{entry.match_record}</Tile>
            <Tile label="Points">{entry.match_points}</Tile>
            {formatTiebreakers(entry, tiebreakers).ordered.map(({ key, value }) => (
              <Tile key={key} label={TIEBREAKER_ABBR[key] ?? key}>{value}%</Tile>
            ))}
            {WORLDS_FORMATS.map((f) => (
              <Tile key={f.key} label={f.label}>
                {parts[f.key] ? formatRecord(parts[f.key]) : '0-0'}
                <InkIcons colors={deckInks(f)} size={18} />
              </Tile>
            ))}
          </div>
        </div>
      </div>
      {rounds.length > 0 && (
        <table className="text-sm">
          <tbody>
            {rounds.map((m) => {
              const r = matchResultForPlayer(m, id)
              const opp = m.player_match_relationships.find((rel) => rel.player && rel.player.id !== id)
              return (
                <tr key={m.id}>
                  <td className="pr-4 text-gray-500">R{m.round_number}</td>
                  <td className="pr-4 text-gray-500">{formatOfMatch(m).label}</td>
                  <td className={`pr-4 font-semibold ${r.result === 'WIN' ? 'text-green-700' : r.result === 'LOSS' ? 'text-red-600' : 'text-gray-600'}`}>{r.result} {r.score}</td>
                  <td className="pr-4 text-gray-900">
                    vs {opp ? <Link to={`/results/players/${opp.player.id}`} className="hover:underline">{r.opponent}</Link> : r.opponent}
                  </td>
                  <td>{opp && <Link to={notesPath(m)} className="text-forge-ink hover:underline">Notes ↗</Link>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <div>
        <Tabs className="mb-4">
          {WORLDS_FORMATS.map((f) => (
            <Tab key={f.key} active={format === f.key} onClick={() => setFormat(f.key)}>
              <InkIcons colors={deckInks(f)} size={16} /> {f.label}
            </Tab>
          ))}
        </Tabs>
        {deck ? <DeckView key={format} deck={deck} cardIndex={cardIndex} /> : <p className="text-sm text-gray-500">No deck submitted.</p>}
      </div>
    </div>
  )
}

// The Worlds Hub's Standings tab: every player with their photo, tiebreakers
// and each format's deck inks and Swiss record; a row opens the player
// (`open`, a player id). `cut` is cutLine()'s projection for the Top 8 line.
export function WorldsStandingsTab({ rows, decks, matches, cardIndex, open, setOpen, format, setFormat, search, onSearchChange, inks, onInksChange, tiebreakers, cut, liveRound }) {
  const tiebreakerCols = formatTiebreakers({}, tiebreakers).ordered
  const term = search.trim().toLowerCase()
  const columns = 5 + WORLDS_FORMATS.length
  // The ink filter looks at the constructed decks only: Super Sealed decks run three inks or more.
  const shown = rows.filter((entry) =>
    (!term || matchesPlayerName(entry, term)) &&
    (!inks.length || ['core', 'infinity'].some((f) => hasInks(decks.byFormat[f].get(String(entry.player.id)), inks))))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search players" className="max-w-xs" />
        <InkToggles inks={inks} onChange={onInksChange} />
        <span className="text-xs text-gray-500">Filters by Core and Infinity decks</span>
      </div>
      <LiveRoundNote liveRound={liveRound} />
      <div className="border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 min-w-[640px]">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left px-4 py-2">#</th>
              <th className="text-left px-4 py-2">Player</th>
              <th className="text-right px-4 py-2">Record</th>
              <th className="text-right px-4 py-2">Pts</th>
              <th className="text-right px-4 py-2 whitespace-nowrap" title={tiebreakerCols.map(({ label }) => label).join(' / ')}>{tiebreakerCols.map(({ key }) => TIEBREAKER_ABBR[key] ?? key).join(' / ')}</th>
              {WORLDS_FORMATS.map((f) => <th key={f.key} className="text-left px-4 py-2" title={`Deck inks and record in the ${f.label} Swiss rounds`}>{f.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => {
              const id = entry.player.id
              const parts = swissRecords(matches, id)
              return (
                <Fragment key={id}>
                  <tr ref={open === id ? scrollToOnce : undefined} className="border-t border-gray-100 cursor-pointer hover:bg-gray-50" onClick={() => setOpen(open === id ? null : id)}>
                    <td className="px-4 py-2.5 font-mono text-gray-700">{entry.rank ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        {WORLDS_PHOTO_IDS.has(id)
                          ? <img src={`/worlds/photos/${id}.jpg`} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                          : <div className="h-10 w-10 shrink-0 rounded-full bg-gray-100" />}
                        <div>
                          <div className="flex items-center gap-2 font-medium text-gray-900">{entry.user_event_status.best_identifier}<DqBadge playerId={id} eventId={WORLDS_EVENT_ID} /></div>
                          <div className="text-xs text-gray-400">{entry.player.best_identifier}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-900">{entry.match_record}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-900">{entry.match_points}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-600 whitespace-nowrap">{formatTiebreakers(entry, tiebreakers).ordered.map(({ value }) => value).join(' / ')}</td>
                    {WORLDS_FORMATS.map((f) => (
                      <td key={f.key} className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <InkIcons colors={decks.byFormat[f.key].get(String(id))?.inks ?? []} size={18} />
                          {parts[f.key] && <span className="font-mono text-gray-700">{formatRecord(parts[f.key])}</span>}
                        </div>
                      </td>
                    ))}
                  </tr>
                  {open === id && (
                    <tr className="bg-gray-50">
                      <td colSpan={columns} className="px-4 py-4">
                        <PlayerPanel entry={entry} total={rows.length} decks={decks} matches={matches} cardIndex={cardIndex} format={format} setFormat={setFormat} tiebreakers={tiebreakers}
                          recordOf={recordLookup(rows)} />
                      </td>
                    </tr>
                  )}
                  {entry.rank === WORLDS_TOP_CUT && (
                    <tr className="border-t-2 border-forge">
                      <td colSpan={columns} className="px-4 py-1.5 text-xs font-display uppercase tracking-wide text-forge-ink">
                        Top {WORLDS_TOP_CUT} cut{cut && <>
                          {' · projected from live standings: '}
                          {[cut.safe && `${cut.safe} is safe`, cut.bubble && `${cut.bubble} goes to tiebreakers (about ${cut.spots} of ${cut.players})`].filter(Boolean).join(', ')}
                        </>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
            {!shown.length && <tr><td colSpan={columns} className="px-4 py-6 text-center text-gray-500">No player matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
