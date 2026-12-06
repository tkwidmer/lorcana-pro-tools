import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs, Tab } from '../components/ui/Tabs'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { InkIcon, InkIcons } from '../components/InkIcons'
import { winrateCellColor } from '../lib/statColors'
import { DeckListCard, DeckActions } from '../components/DeckListCard'
import { CardGrid } from '../components/CardGrid'
import { InkMetaTab, InkMatrixTab, ConversionTab } from '../components/InkPairStats'
import { useCards } from '../hooks/useCards'
import { useTournamentLiveUpdates } from '../hooks/useTournamentLiveUpdates'
import { ShareDownloadLink } from '../components/ShareDownloadLink'
import { MatchesTab } from '../components/MatchesTab'
import { EliminationBracket } from '../components/EliminationBracket'
import { usePairingBadges } from '../hooks/usePairingBadges'
import { renderDeckFieldShareImage, renderArchetypeShareImage, renderArchetypeMatrixShareImage, shareFilename } from '../lib/tournamentLookupShareImage'
import { casterNotesPath } from '../lib/streamOverlay'
import { renderTeamsShareImage } from '../lib/tournamentLookupShareImage'
import { fetchTeams } from '../lib/tournamentHistoryApi'
import { teamsAtEvent, topTeamsByBestPlacement } from '../lib/teams'
import { TeamLogo } from '../components/TeamLogo'
import { buildCardIndex, toSimpleName, deckCardEntries } from '../lib/cardAnalysis'
import {
  fetchEventDetails, getTournamentStructure, fetchAllStandings, fetchAllRoundMatches,
  fetchAllRegistrations, fetchDeck, mapWithConcurrency, matchResultForPlayer,
  formatTiebreakers, liveStandings,
} from '../lib/tournamentApi'
import { fetchStats } from '../lib/duelsApi'
import { resolveColors, VALID_INKS } from '../lib/inkColors'
import { WORLDS_EVENT_ID, WORLDS_FORMATS, WORLDS_PHOTO_IDS, swissRecords, deckStats, CURVE_LABELS, deckSummary, withDeckInks, cardUsage, deckField, WORLDS_TOP_CUT, cutLine, deckArchetypes, archetypeField, archetypeMatrix, hasFinishedRound, finalResult } from '../lib/worldsHub'

const RPH_URL = `https://tcg.ravensburgerplay.com/events/${WORLDS_EVENT_ID}`
// Tiebreaker column heads; formatTiebreakers() gives the full names (titles).
const TIEBREAKER_ABBR = { opponent_match_win_percentage: 'OMW', game_win_percentage: 'GW', opponent_game_win_percentage: 'OGW' }
const record = ({ wins, losses, draws }) => `${wins}-${losses}${draws ? `-${draws}` : ''}`
const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(0)}%` : '—')

// Every player's submitted deck in each format: the three events'
// registrations, then each deck_id's list.
async function loadDecks() {
  const regs = await Promise.all(WORLDS_FORMATS.map((f) => fetchAllRegistrations(f.eventId)))
  const jobs = WORLDS_FORMATS.flatMap((f, i) =>
    regs[i].filter((r) => r.deck_id).map((r) => ({ format: f.key, id: String(r.user.id), deckId: r.deck_id })))
  const fetched = await mapWithConcurrency(jobs, 8, (j) => fetchDeck(j.deckId))
  const byFormat = Object.fromEntries(WORLDS_FORMATS.map((f) => [f.key, new Map()]))
  jobs.forEach((j, i) => byFormat[j.format].set(j.id, deckSummary(fetched[i])))
  // Before round 1 has standings, the roster in the standings row shape.
  const roster = regs[0]
    .map((r) => ({
      rank: null,
      player: { id: r.user.id, best_identifier: r.user.best_identifier },
      user_event_status: { best_identifier: r.best_identifier },
      match_record: '0-0-0',
      match_points: 0,
    }))
    .sort((a, b) => a.user_event_status.best_identifier.localeCompare(b.user_event_status.best_identifier))
  return { roster, byFormat }
}

async function loadLive() {
  const details = await fetchEventDetails(WORLDS_EVENT_ID)
  const structure = getTournamentStructure(details)
  const [standings, matches] = await Promise.all([
    structure.currentRoundId ? fetchAllStandings(structure.currentRoundId, WORLDS_EVENT_ID) : null,
    fetchAllRoundMatches(WORLDS_EVENT_ID, details),
  ])
  // Top 32 is a DLC's Nationals line; Worlds has only its Top 8.
  return { structure: { ...structure, cuts: structure.cuts.filter((c) => !c.optional) }, standings, matches }
}

function FormatPicker({ format, onChange }) {
  return (
    <div className="flex gap-1">
      {WORLDS_FORMATS.map((f) => (
        <Button key={f.key} size="sm" variant={f.key === format ? 'primary' : 'secondary'} onClick={() => onChange(f.key)}>
          {f.label}
        </Button>
      ))}
    </div>
  )
}

const deckEntries = (deck, cardIndex) => deckCardEntries(deck.cards, cardIndex)

// Caster notes for a Worlds match, with both players' decks for the format that round plays.
const worldsNotesPath = (p1, p2, match, decks, recordOf) => {
  const byId = decks.byFormat[WORLDS_FORMATS.find((f) => f.phases.includes(match.phase_name)).key]
  return casterNotesPath(p1, p2, recordOf, 'Disney Lorcana World Championship 2026', WORLDS_EVENT_ID,
    [p1, p2].map((r) => byId.get(String(r.player.id))?.id))
}

function Tile({ label, children }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 min-w-[8rem]">
      <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</div>
      <div className="mt-1 flex items-center gap-2 text-2xl font-display text-gray-900">{children}</div>
    </div>
  )
}

function CostCurve({ curve }) {
  const max = Math.max(...curve, 1)
  return (
    <div className="flex items-end gap-2 h-28">
      {curve.map((n, i) => (
        <div key={CURVE_LABELS[i]} className="flex-1 flex flex-col items-center justify-end h-full">
          <span className="text-xs font-mono text-gray-700">{n || ''}</span>
          <div className="w-full max-w-12 bg-forge rounded-t" style={{ height: `${(n / max) * 70}%`, minHeight: 2 }} />
          <span className="text-xs text-gray-500 mt-1">{CURVE_LABELS[i]}</span>
        </div>
      ))}
    </div>
  )
}

function DeckView({ deck, cardIndex }) {
  const [view, setView] = useState('cards')
  const entries = deckEntries(deck, cardIndex)
  const stats = deckStats(entries)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-500">
        <span><b className="text-gray-900">{stats.cards}</b> cards</span>
        <span><b className="text-gray-900">{stats.inkable}</b> inkable</span>
        {stats.avgCost != null && <span>avg cost <b className="text-gray-900">{stats.avgCost.toFixed(2)}</b></span>}
        {Object.entries(stats.kinds).filter(([, n]) => n).map(([k, n]) => <span key={k}>{k} <b className="text-gray-900">{n}</b></span>)}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant={view === 'cards' ? 'primary' : 'secondary'} onClick={() => setView('cards')}>Cards</Button>
        <Button size="sm" variant={view === 'list' ? 'primary' : 'secondary'} onClick={() => setView('list')}>List</Button>
        {view === 'cards' && <DeckActions entries={entries} />}
      </div>
      <CostCurve curve={stats.curve} />
      {view === 'cards' ? <CardGrid entries={entries} /> : <div className="max-w-md"><DeckListCard title="Decklist" entries={entries} /></div>}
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
  const rounds = matches.filter((m) => m.player_match_relationships.some((r) => r.player?.id === id))
  const formatOf = (m) => WORLDS_FORMATS.find((f) => f.phases.includes(m.phase_name))
  // Caster notes for one round, each side with the deck inks of that round's format.
  const notesPath = (m) => {
    const inks = new Map([...decks.byFormat[formatOf(m).key]].map(([pid, d]) => [pid, d.inks]))
    const [p1, p2] = withDeckInks([m], inks)[0].player_match_relationships
    return worldsNotesPath(p1, p2, m, decks, recordOf)
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-6">
        {WORLDS_PHOTO_IDS.has(id) && <img src={`/worlds/cards/${id}.jpg`} alt="" className="h-64 rounded-lg" />}
        <div className="space-y-3">
          <div>
            <h2 className="font-display text-3xl uppercase tracking-wide text-gray-900">{entry.user_event_status.best_identifier}</h2>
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
                {parts[f.key] ? record(parts[f.key]) : '0-0'}
                <InkIcons colors={decks.byFormat[f.key].get(String(id))?.inks ?? []} size={18} />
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
                  <td className="pr-4 text-gray-500">{formatOf(m).label}</td>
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
              <InkIcons colors={decks.byFormat[f.key].get(String(id))?.inks ?? []} size={16} /> {f.label}
            </Tab>
          ))}
        </Tabs>
        {deck ? <DeckView key={format} deck={deck} cardIndex={cardIndex} /> : <p className="text-sm text-gray-500">No deck submitted.</p>}
      </div>
    </div>
  )
}

function StandingsTab({ rows, decks, matches, cardIndex, open, setOpen, format, setFormat, search, onSearchChange, inks, onInksChange, tiebreakers, cut, liveRound }) {
  const tiebreakerCols = formatTiebreakers({}, tiebreakers).ordered
  const term = search.trim().toLowerCase()
  // The ink filter looks at the constructed decks only: Super Sealed decks run three inks or more.
  const shown = rows.filter((entry) =>
    (!term || [entry.user_event_status.best_identifier, entry.player.best_identifier].some((n) => n?.toLowerCase().includes(term))) &&
    (!inks.length || ['core', 'infinity'].some((f) => hasInks(decks.byFormat[f].get(String(entry.player.id)), inks))))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search players" className="max-w-xs" />
        <InkToggles inks={inks} onChange={onInksChange} />
        <span className="text-xs text-gray-500">Filters by Core and Infinity decks</span>
      </div>
      {liveRound && (
        <p className="text-sm text-forge-ink">
          Live: {liveRound.reported} of {liveRound.total} round {liveRound.round} results in. Points, tiebreakers and ranks are recalculated from them; Play Hub publishes its standings when the round ends.
        </p>
      )}
      <div className="border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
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
                          ? <img src={`/worlds/photos/${id}.jpg`} alt="" className="h-10 w-10 rounded-full object-cover" />
                          : <div className="h-10 w-10 rounded-full bg-gray-100" />}
                        <div>
                          <div className="font-medium text-gray-900">{entry.user_event_status.best_identifier}</div>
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
                          {parts[f.key] && <span className="font-mono text-gray-700">{record(parts[f.key])}</span>}
                        </div>
                      </td>
                    ))}
                  </tr>
                  {open === id && (
                    <tr className="bg-gray-50">
                      <td colSpan={5 + WORLDS_FORMATS.length} className="px-4 py-4">
                        <PlayerPanel entry={entry} total={rows.length} decks={decks} matches={matches} cardIndex={cardIndex} format={format} setFormat={setFormat} tiebreakers={tiebreakers}
                          recordOf={(pid) => rows.find((e) => String(e.player.id) === String(pid))?.match_record ?? ''} />
                      </td>
                    </tr>
                  )}
                  {entry.rank === WORLDS_TOP_CUT && (
                    <tr className="border-t-2 border-forge">
                      <td colSpan={5 + WORLDS_FORMATS.length} className="px-4 py-1.5 text-xs font-display uppercase tracking-wide text-forge-ink">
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
            {!shown.length && <tr><td colSpan={5 + WORLDS_FORMATS.length} className="px-4 py-6 text-center text-gray-500">No player matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// The field from the decklists alone, before the format's first round.
function DeckFieldTable({ decks, structure }) {
  const rows = deckField(decks)
  return (
    <div className="space-y-3">
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left px-4 py-2">Inks</th>
              <th className="text-right px-4 py-2">Players</th>
              <th className="text-right px-4 py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-gray-100">
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-2">
                    <InkIcons colors={r.inks} size={18} />
                    <span className="capitalize text-gray-900 font-medium">{r.inks.join(' / ')}</span>
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-gray-900">{r.players}</td>
                <td className="px-4 py-2.5 text-right font-mono text-gray-600">{pct(r.players, decks.length)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
          From the {decks.length} submitted decklists. Records and win rates appear once this format's first round is reported.
        </p>
      </div>
      <ShareDownloadLink render={(video) => renderDeckFieldShareImage({ rows, structure, video })} filename={shareFilename(structure, `${structure.gameplayFormat.toLowerCase().replace(/ /g, '-')}-field`)} />
    </div>
  )
}

// Both players' decks for the format a pairing's round plays, side by side.
function PairingDecks({ players, format, decks, archetypes, names, cardIndex }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {players.map((p) => {
        const id = String(p.player.id)
        const deck = decks.byFormat[format].get(id)
        return (
          <div key={id}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div>
                <Link to={`?player=${id}&format=${format}`} className="font-medium text-gray-900 hover:text-forge-ink">{names.get(id) ?? p.user_event_status.best_identifier}</Link>
                {archetypes?.[format]?.get(id) && <div className="text-xs text-gray-500">{archetypes[format].get(id)}</div>}
              </div>
              {deck && <DeckActions entries={deckEntries(deck, cardIndex)} />}
            </div>
            {deck ? <CardGrid entries={deckEntries(deck, cardIndex)} small /> : <p className="text-sm text-gray-500">No decklist submitted.</p>}
          </div>
        )
      })}
    </div>
  )
}

// The format's decks by duels.ink archetype (Deck Doctor's match: at least
// half the list shared with the archetype's average build), with each
// archetype's record against the others.
function ArchetypeTable({ rows, total, structure, showWinRate }) {
  return (
    <div className="space-y-3">
    <div className="border border-gray-200 rounded-lg overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="text-left px-4 py-2">Archetype</th>
            <th className="text-right px-4 py-2">Players</th>
            <th className="text-right px-4 py-2">Share</th>
            <th className="text-right px-4 py-2" title="Finished matches against other archetypes (mirrors left out)">Record</th>
            <th className="text-right px-4 py-2">Win %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-gray-100">
              <td className="px-4 py-2.5">
                <span className="inline-flex items-center gap-2">
                  <InkIcons colors={r.inks} size={18} />
                  {r.name
                    ? <span className="text-gray-900 font-medium">{r.name}</span>
                    : <span className="text-gray-500"><span className="capitalize">{r.inks.join('/')}</span>, no archetype</span>}
                </span>
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-900">{r.players}</td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-600">{pct(r.players, total)}</td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-700">{r.wins + r.losses + r.draws ? `${r.wins}-${r.losses}-${r.draws}` : '—'}</td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-900">{showWinRate && r.wins + r.losses ? pct(r.wins, r.wins + r.losses) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
        Each decklist matched to duels.ink's named archetypes by overlap with the archetype's average build; under 50% overlap is no archetype.
        {!showWinRate && ' Win % shows once a round of this format is complete.'}
      </p>
    </div>
      <ShareDownloadLink render={(video) => renderArchetypeShareImage({ rows, structure, showWinRate, video })} filename={shareFilename(structure, `${structure.gameplayFormat.toLowerCase().replace(/ /g, '-')}-archetypes`)} />
    </div>
  )
}

// Row archetype's record against each column archetype, the column names
// rotated to run upward; win rates (draws left out) once a round is complete.
function ArchetypeMatrix({ rows, cells, showWinRate, structure }) {
  const label = (r) => r.name ?? `${r.inks.join('/')}, no archetype`
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-gray-200 rounded-lg">
        <table className="text-xs border-separate border-spacing-0.5">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left align-bottom text-gray-500 font-normal">Archetype</th>
              <th className="px-2 py-1 text-right align-bottom text-gray-500 font-normal">Win %</th>
              <th className="px-2 py-1 pr-4 text-right align-bottom text-gray-500 font-normal">Record</th>
              {rows.map((c) => (
                <th key={c.key} className="px-1 pt-2 pb-1 align-bottom font-normal">
                  <div className="flex flex-col items-center gap-1.5">
                    {/* Rotated a quarter turn left, so the name reads upward. */}
                    <span className={`[writing-mode:vertical-rl] rotate-180 whitespace-nowrap ${c.name ? 'text-gray-900 font-medium' : 'text-gray-500'}`}>{label(c)}</span>
                    <InkIcons colors={c.inks} size={14} className="justify-center" />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th className="px-2 py-1 text-left font-normal whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <InkIcons colors={row.inks} size={16} />
                    <span className={row.name ? 'text-gray-900 font-medium' : 'text-gray-500'}>{label(row)}</span>
                    <span className="font-mono text-gray-400">{row.players}</span>
                  </span>
                </th>
                <td className="px-2 py-1 text-right font-mono font-semibold text-gray-900">{showWinRate && row.wins + row.losses ? pct(row.wins, row.wins + row.losses) : '—'}</td>
                <td className="px-2 py-1 pr-4 text-right font-mono text-gray-600 whitespace-nowrap">{record(row)}</td>
                {rows.map((col) => {
                  const rec = cells.get(`${row.key}|${col.key}`)
                  const mirror = row.key === col.key
                  const decided = rec && rec.wins + rec.losses
                  const wr = decided ? (rec.wins / decided) * 100 : null
                  return (
                    <td
                      key={col.key}
                      title={rec ? `${label(row)} vs ${label(col)}: ${record(rec)}` : undefined}
                      className={`w-14 h-10 text-center rounded ${!rec ? 'bg-gray-50' : mirror || !showWinRate || wr == null ? 'bg-gray-100' : winrateCellColor(wr)}`}
                    >
                      {rec && (
                        <>
                          <div className="font-mono font-semibold text-gray-900">{mirror ? '—' : showWinRate && wr != null ? `${Math.round(wr)}%` : record(rec)}</div>
                          <div className="text-[10px] text-gray-500">{rec.wins + rec.losses + rec.draws}</div>
                        </>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">
        Each cell is the row archetype's record against the column archetype, with the number of finished matches below; the diagonal counts mirrors. Win % and Record are each archetype's matches against the others (mirrors left out). {showWinRate ? 'Win rates leave draws out. Small samples swing hard.' : 'Win rates show once a round of this format is complete.'}
      </p>
      <ShareDownloadLink render={(video) => renderArchetypeMatrixShareImage({ rows, cells, structure, showWinRate, video })} filename={shareFilename(structure, `${structure.gameplayFormat.toLowerCase().replace(/ /g, '-')}-archetype-matchups`)} />
    </div>
  )
}

// Ink pairs / Archetypes, on Metagame and Decklists; deep-linked as ?by=archetype.
function GroupBySwitch({ value, onChange, className = '' }) {
  return (
    <div className={`flex gap-1 ${className}`}>
      <Button size="sm" variant={value === 'inks' ? 'primary' : 'secondary'} onClick={() => onChange('inks')}>Ink pairs</Button>
      <Button size="sm" variant={value === 'archetype' ? 'primary' : 'secondary'} onClick={() => onChange('archetype')}>Archetypes</Button>
    </div>
  )
}

// One toggle per ink; `inks` is the selection, deep-linked as ?ink=.
function InkToggles({ inks, onChange }) {
  return (
    <div className="flex gap-1">
      {VALID_INKS.map((ink) => (
        <button
          key={ink}
          type="button"
          aria-pressed={inks.includes(ink)}
          onClick={() => onChange(inks.includes(ink) ? inks.filter((i) => i !== ink) : [...inks, ink])}
          className={`p-1 rounded border-2 transition-opacity ${inks.includes(ink) ? 'border-forge bg-forge-soft' : 'border-transparent opacity-40 hover:opacity-80'}`}
        >
          <InkIcon color={ink} size={24} label={ink.charAt(0).toUpperCase() + ink.slice(1)} />
        </button>
      ))}
    </div>
  )
}

const hasInks = (deck, inks) => !!deck && inks.every((i) => deck.inks.includes(i))

// Every card in the format, by how many decks run it; with a Top 8, how many
// of the Top 8's decks do.
function TopCardsTab({ decks, top8Decks, cardIndex, search, onSearchChange, inks, onInksChange }) {
  const rows = useMemo(() => cardUsage(decks).map((r) => ({ ...r, inks: resolveColors([cardIndex.get(toSimpleName(r.name))?.color]) })), [decks, cardIndex])
  const top8 = useMemo(() => top8Decks && new Map(cardUsage(top8Decks).map((r) => [r.name, r.decks])), [top8Decks])
  const term = search.trim().toLowerCase()
  const shown = rows.filter((r) => (!term || r.name.toLowerCase().includes(term)) && (!inks.length || r.inks.some((i) => inks.includes(i))))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search cards" className="max-w-xs" />
        <InkToggles inks={inks} onChange={onInksChange} />
      </div>
      <div className="border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left px-4 py-2">Card</th>
              <th className="text-right px-4 py-2">Decks</th>
              <th className="text-right px-4 py-2">Share</th>
              <th className="text-right px-4 py-2" title="Average copies in the decks that run it">Avg copies</th>
              {top8 && <th className="text-right px-4 py-2">Top 8 decks</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.name} className="border-t border-gray-100">
                <td className="px-4 py-2 text-gray-900"><span className="inline-flex items-center gap-2"><InkIcons colors={r.inks} size={16} />{r.name}</span></td>
                <td className="px-4 py-2 text-right font-mono text-gray-900">{r.decks}</td>
                <td className="px-4 py-2 text-right font-mono text-gray-600">{pct(r.decks, decks.length)}</td>
                <td className="px-4 py-2 text-right font-mono text-gray-600">{(r.copies / r.decks).toFixed(1)}</td>
                {top8 && <td className="px-4 py-2 text-right font-mono text-gray-900">{top8.get(r.name) ?? 0}</td>}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={top8 ? 5 : 4} className="px-4 py-6 text-center text-gray-500">No card in this format matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// One format's decklists, grouped by inks, most-played combination first.
// Grouped by inks, or with `groupBy` 'archetype' (Core and Infinity, once the
// archetypes are matched) by archetype, unmatched decks by their inks.
function DecklistsTab({ format, decks: allDecks, names, cardIndex, archetypes, groupBy, onGroupByChange, search, onSearchChange, inks, onInksChange }) {
  const term = search.trim().toLowerCase()
  const decks = new Map([...allDecks].filter(([id, d]) => (!term || names.get(id)?.toLowerCase().includes(term)) && hasInks(d, inks)))
  const hasArchetypes = !!WORLDS_FORMATS.find((f) => f.key === format).queue
  const byArchetype = groupBy === 'archetype' && !!archetypes
  const groupOf = (id, d) => (byArchetype ? archetypes.get(id) ?? `other:${d.inks.join('/')}` : d.inks.join('/'))
  const groups = byArchetype ? archetypeField(decks, archetypes, []) : deckField([...decks.values()])
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        {hasArchetypes && <GroupBySwitch value={groupBy} onChange={onGroupByChange} />}
        <Input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search players" className="max-w-xs" />
        <InkToggles inks={inks} onChange={onInksChange} />
      </div>
      {hasArchetypes && groupBy === 'archetype' && !archetypes && <p className="text-sm text-gray-500">Matching decks to duels.ink archetypes…</p>}
      {!groups.length && <p className="text-sm text-gray-500">No deck matches.</p>}
      {groups.map((g) => (
        <details key={g.key} open className="group">
          <summary className="cursor-pointer list-none">
            <h2 className="inline-flex items-center gap-2 font-display uppercase tracking-wide text-gray-900 hover:text-forge-ink">
              <span className="text-gray-400 text-sm w-3 transition-transform group-open:rotate-90">▶</span>
              <InkIcons colors={g.inks} size={20} /> <span>{byArchetype ? g.name ?? `${g.inks.join(' / ')} · no archetype` : g.inks.join(' / ')}</span>
              <span className="text-gray-400 font-mono text-sm">{g.players}</span>
            </h2>
          </summary>
          <div className="grid gap-6 xl:grid-cols-2 mt-3">
            {[...decks].filter(([id, d]) => groupOf(id, d) === g.key).map(([id, d]) => (
              <div key={`${format}-${id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div>
                    <Link to={`?player=${id}&format=${format}`} className="font-medium text-gray-900 hover:text-forge-ink">{names.get(id)}</Link>
                    {!byArchetype && archetypes?.get(id) && <div className="text-xs text-gray-500">{archetypes.get(id)}</div>}
                  </div>
                  <DeckActions entries={deckEntries(d, cardIndex)} />
                </div>
                <CardGrid entries={deckEntries(d, cardIndex)} small />
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  )
}

// Team Tracker teams with a player at Worlds, ranked like Tournament Lookup's
// Teams tab (teamsAtEvent(): combined match points); a team opens to its
// players with their deck inks per format, each linking to their drill-in.
function TeamsTab({ standings, decks, structure }) {
  const [teams, setTeams] = useState(null)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null)
  useEffect(() => {
    fetchTeams().then((data) => setTeams(data.teams.filter((t) => !t.disbandedOn))).catch((e) => setError(e.message))
  }, [])
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!teams) return <p className="text-sm text-gray-500">Loading teams…</p>
  const rows = teamsAtEvent(teams, standings, WORLDS_TOP_CUT)
  const top = topTeamsByBestPlacement(rows)
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        Every <Link to="/teams" className="text-forge-ink hover:underline">Team Tracker</Link> team with a player at Worlds,
        by combined match points. Tap a team to see its players.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 py-10 text-center border border-dashed border-gray-300 rounded-lg bg-white">No Team Tracker team has a player at Worlds.</p>
      ) : (
        <div className="border border-gray-200 rounded-lg overflow-x-auto bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2 w-12">#</th>
                <th className="text-left px-4 py-2">Team</th>
                <th className="text-right px-4 py-2">Players</th>
                <th className="text-right px-4 py-2">Record</th>
                <th className="text-right px-4 py-2">Pts</th>
                <th className="text-right px-4 py-2">Best</th>
                <th className="text-right px-4 py-2">In top {WORLDS_TOP_CUT}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <Fragment key={row.slug}>
                  <tr onClick={() => setOpen(open === row.slug ? null : row.slug)} className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer">
                    <td className="px-4 py-2.5 text-gray-500 font-medium">{i + 1}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-2 font-medium text-gray-900">
                        <TeamLogo name={row.name} logoUrl={row.logoUrl} size="h-6 w-6" className="text-[10px]" />
                        {row.name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.inEvent}<span className="text-gray-400"> / {row.rosterSize}</span></td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-900">{row.summary.wins}-{row.summary.losses}-{row.summary.draws}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{row.points}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.summary.bestRank === null ? '—' : `#${row.summary.bestRank}`}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.summary.inCut}</td>
                  </tr>
                  {open === row.slug && (
                    <tr className="bg-gray-50">
                      <td colSpan={7} className="px-4 py-3">
                        <table className="w-full text-sm">
                          <thead className="text-xs uppercase tracking-wide text-gray-500">
                            <tr>
                              <th className="text-left px-2 py-1">#</th>
                              <th className="text-left px-2 py-1">Player</th>
                              <th className="text-right px-2 py-1">Record</th>
                              {WORLDS_FORMATS.map((f) => <th key={f.key} className="text-left px-2 py-1">{f.label}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {[...row.entries].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity)).map((e) => (
                              <tr key={e.player.id} className="border-t border-gray-200">
                                <td className="px-2 py-1.5 font-mono text-gray-700">{e.rank ?? '—'}</td>
                                <td className="px-2 py-1.5">
                                  <Link to={`/worlds?player=${e.player.id}`} className="font-medium text-gray-900 hover:text-forge-ink hover:underline">{e.user_event_status.best_identifier}</Link>
                                  {e.user_event_status.registration_status === 'DROPPED' && <span className="ml-2 text-xs text-gray-400">dropped</span>}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-gray-900">{e.record}</td>
                                {WORLDS_FORMATS.map((f) => (
                                  <td key={f.key} className="px-2 py-1.5"><InkIcons colors={decks?.byFormat[f.key].get(String(e.player.id))?.inks ?? []} size={16} /></td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {top.length > 0 && (
        <ShareDownloadLink render={(video) => renderTeamsShareImage({ rows: top, structure, video })} filename={shareFilename(structure, 'teams')} />
      )}
    </div>
  )
}

// Before the Top 8 is paired: the quarterfinals the live standings would give.
// Play Hub seeds 1v8, 2v7, 3v6, 4v5 and meets the 1v8 winner with the 4v5
// winner (checked on three finished Top 8s). Dropped players can't make it.
const QUARTERFINAL_HALVES = [[[1, 8], [4, 5]], [[2, 7], [3, 6]]]

// Confetti for the champion banner: fixed spots so it renders the same every time.
const CONFETTI = [
  [4, 8, 'bg-forge', 20], [12, 90, 'bg-amber-300', -30], [22, 5, 'bg-on-ink', 45], [33, 92, 'bg-forge', 10],
  [44, 6, 'bg-amber-200', -15], [56, 91, 'bg-forge', 35], [66, 7, 'bg-on-ink', -40], [75, 89, 'bg-amber-300', 25],
  [84, 10, 'bg-forge', -20], [90, 50, 'bg-amber-200', 50], [96, 25, 'bg-forge', -10], [95, 78, 'bg-amber-300', 15],
]

// Once the Final is reported: the champion's player card, name, Core deck and the Final's score.
function ChampionBanner({ result, names, decks }) {
  const { winnerId, loserId, score } = result
  return (
    <div className="relative overflow-hidden rounded-lg bg-ink text-on-ink mb-6 ring-1 ring-forge/60">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_50%,rgba(181,131,42,0.45),transparent_60%)]" aria-hidden="true" />
      {CONFETTI.map(([left, top, color, rotate], i) => (
        <span key={i} aria-hidden="true" className={`absolute h-3 w-1.5 rounded-sm opacity-80 ${color} ${top > 80 ? 'hidden sm:block' : ''}`}
          style={{ left: `${left}%`, top: `${top}%`, transform: `rotate(${rotate}deg)` }} />
      ))}
      <div className="relative flex flex-col sm:flex-row items-center gap-6 sm:gap-10 px-6 py-6 sm:px-10">
        {WORLDS_PHOTO_IDS.has(Number(winnerId)) && (
          <img src={`/worlds/cards/${winnerId}.jpg`} alt={names.get(winnerId)}
            className="h-56 rounded-lg ring-4 ring-forge shadow-[0_0_40px_rgba(181,131,42,0.6)] -rotate-2" />
        )}
        <div className="text-center sm:text-left">
          <div className="font-display uppercase tracking-[0.3em] text-forge text-sm">🏆 2026 World Champion</div>
          <Link to={`/worlds?player=${winnerId}`} className="block font-display uppercase tracking-wide text-5xl sm:text-6xl leading-none mt-2 hover:text-forge">
            {names.get(winnerId)}
          </Link>
          <p className="mt-4 text-on-ink/80">Won the Final {score} against {names.get(loserId)}</p>
          <p className="mt-2 flex items-center justify-center sm:justify-start gap-2 text-on-ink/80">
            Core deck <InkIcons colors={decks.byFormat.core.get(winnerId)?.inks ?? []} size={20} />
          </p>
        </div>
      </div>
    </div>
  )
}

function ProjectedBracket({ rows, decks }) {
  const seeds = rows.filter((e) => e.user_event_status.registration_status !== 'DROPPED').slice(0, WORLDS_TOP_CUT)
  if (seeds.length < WORLDS_TOP_CUT) return <p className="text-sm text-gray-500">The bracket shows once there are standings.</p>
  const seat = (n) => {
    const e = seeds[n - 1]
    return (
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="w-5 font-mono text-gray-500">{n}</span>
        <Link to={`/worlds?player=${e.player.id}`} className="flex-1 font-medium text-gray-900 hover:text-forge-ink hover:underline">{e.user_event_status.best_identifier}</Link>
        <InkIcons colors={decks.byFormat.core.get(String(e.player.id))?.inks ?? []} size={16} />
        <span className="font-mono text-gray-700">{e.match_record}</span>
      </div>
    )
  }
  return (
    <div>
      <p className="text-sm text-gray-500 mb-4">Projected from the live standings: the Top 8 isn&apos;t paired yet. Quarterfinals pair seeds 1v8, 4v5, 2v7, 3v6, and each half&apos;s winners meet in a semifinal. Inks are the Core decks the Top 8 plays.</p>
      <div className="grid gap-6 md:grid-cols-2">
        {QUARTERFINAL_HALVES.map((half, i) => (
          <div key={i} className="space-y-3">
            <div className="text-xs uppercase tracking-wide text-gray-500">Semifinal {i + 1}</div>
            {half.map(([a, b]) => (
              <div key={a} className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100 text-sm">{seat(a)}{seat(b)}</div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

const TABS = [['standings', 'Standings'], ['pairings', 'Pairings'], ['bracket', 'Bracket'], ['meta', 'Metagame'], ['matrix', 'Matchups'], ['conversion', 'Conversion'], ['cards', 'Top Cards'], ['decks', 'Decklists'], ['teams', 'Teams']]

export function WorldsHubPage() {
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards ?? []), [cards])
  const [decks, setDecks] = useState(null)
  const [live, setLive] = useState(null)
  const [error, setError] = useState(null)
  // Deep links: ?tab=, ?format= (the format picker and a player's deck tab),
  // ?player= (the Standings drill-in, by RPH user id), ?q= (Pairings search)
  // ?card= (Top Cards search), ?name= (the player search on Standings and Decklists) and ?ink= (the ink
  // filter on Standings, Pairings, Top Cards and Decklists).
  const [params, setParams] = useSearchParams()
  const setParam = (key, value, fallback) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    if (value === fallback || value === null) next.delete(key)
    else next.set(key, String(value))
    return next
  }, { replace: true })
  const tab = TABS.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'standings'
  const setTab = (key) => setParam('tab', key, 'standings')
  const format = WORLDS_FORMATS.some((f) => f.key === params.get('format')) ? params.get('format') : 'core'
  const setFormat = (key) => setParam('format', key, 'core')
  const openPlayer = params.get('player') && Number(params.get('player'))
  const setOpenPlayer = (id) => setParam('player', id, null)
  const groupBy = params.get('by') === 'archetype' ? 'archetype' : 'inks'
  const setGroupBy = (by) => setParam('by', by, 'inks')
  const searchTerm = params.get('q') ?? ''
  const setSearchTerm = (q) => setParam('q', q, '')
  const cardSearch = params.get('card') ?? ''
  const setCardSearch = (q) => setParam('card', q, '')
  const inkFilter = params.get('ink')?.split(',').filter((i) => VALID_INKS.includes(i)) ?? []
  const setInkFilter = (inks) => setParam('ink', inks.join(','), '')
  const playerSearch = params.get('name') ?? ''
  const setPlayerSearch = (q) => setParam('name', q, '')

  useEffect(() => {
    loadDecks().then(setDecks).catch((e) => setError(e.message))
  }, [])
  // Each Core and Infinity deck's duels.ink archetype: { core: Map, infinity: Map }.
  const [archetypes, setArchetypes] = useState(null)
  useEffect(() => {
    if (!decks || !cards) return
    Promise.all(WORLDS_FORMATS.filter((f) => f.queue).map(async (f) =>
      [f.key, deckArchetypes(await fetchStats({ queue: f.queue, period: 'all_time' }), decks.byFormat[f.key], cards, cardIndex)]))
      .then((entries) => setArchetypes(Object.fromEntries(entries)))
      .catch((e) => setError(e.message))
  }, [decks, cards, cardIndex])
  const refresh = useCallback(() => loadLive().then(setLive).catch((e) => setError(e.message)), [])
  useEffect(() => { refresh() }, [refresh])
  const liveStatus = useTournamentLiveUpdates(WORLDS_EVENT_ID, refresh)
  // Like Tournament Lookup: the Play Hub's Pusher channel doesn't push match
  // results, so refetch when the tab comes back into view and every 60s
  // while it's visible.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    const id = setInterval(onVisible, 60000)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(id)
    }
  }, [refresh])

  const fmt = WORLDS_FORMATS.find((f) => f.key === format)
  const formatDecks = decks?.byFormat[format]
  const inksById = useMemo(() => new Map([...(formatDecks ?? [])].map(([id, d]) => [id, d.inks])), [formatDecks])
  const inkedMatches = useMemo(() => (live ? withDeckInks(live.matches, inksById) : []), [live, inksById])
  // The share images read their format label and footer URL from the
  // structure; the main event's format is Core.
  const fmtStructure = useMemo(() => live && { ...live.structure, gameplayFormat: fmt.label, shareUrl: 'inkbornforge.com/worlds' }, [live, fmt])
  const formatMatches = useMemo(() => inkedMatches.filter((m) => fmt.phases.includes(m.phase_name)), [inkedMatches, fmt])
  // The Top 8: whoever plays in the bracket, once it is paired.
  const top8Ids = useMemo(() => {
    const bracket = live?.matches.filter((m) => live.structure.eliminationPhaseNames.includes(m.phase_name)) ?? []
    return bracket.length ? new Set(bracket.flatMap((m) => m.player_match_relationships.map((r) => String(r.player?.id)))) : null
  }, [live])
  const names = useMemo(() => new Map((decks?.roster ?? []).map((e) => [String(e.player.id), e.user_event_status.best_identifier])), [decks])

  // Standings rebuilt from every reported Swiss match (liveStandings()), so a
  // round in progress shows before Play Hub publishes it; identical to Play
  // Hub's once it does. `liveRound` says how much of the newer round is in.
  const swissMatches = useMemo(() => live?.matches.filter((m) => !live.structure.eliminationPhaseNames.includes(m.phase_name)) ?? [], [live])
  const liveRows = useMemo(() => live?.standings && liveStandings(live.standings, swissMatches), [live, swissMatches])
  const liveRound = useMemo(() => {
    const round = Math.max(0, ...swissMatches.map((m) => m.round_number))
    if (!liveRows || round <= live.structure.currentRoundNumber) return null
    const inRound = swissMatches.filter((m) => m.round_number === round)
    const reported = inRound.filter((m) => matchResultForPlayer(m, m.player_match_relationships[0].player.id).result !== 'IN PROGRESS').length
    return { round, reported, total: inRound.length }
  }, [swissMatches, liveRows, live])
  const rows = liveRows ?? decks?.roster ?? []
  // Every match with each player's inks for the format its phase plays.
  const pairingMatches = useMemo(() => (live && decks ? WORLDS_FORMATS.flatMap((f) => withDeckInks(
    live.matches.filter((m) => f.phases.includes(m.phase_name)),
    new Map([...decks.byFormat[f.key]].map(([id, d]) => [id, d.inks])),
  )) : []), [live, decks])
  const badges = usePairingBadges()
  const notesPathFor = (p1, p2, match) => worldsNotesPath(p1, p2, match, decks, (pid) => rows.find((e) => String(e.player.id) === String(pid))?.match_record ?? '')
  const cutsDecided = live?.structure.cuts.some((c) => c.fromRoundId)
  const champion = useMemo(() => live && finalResult(live.matches, live.structure.eliminationPhaseNames), [live])
  const progress = champion ? 'Final results' : live?.structure.activePhaseType === 'RANKED_SINGLE_ELIMINATION' ? 'Top 8'
    : live?.structure.activeRoundNumber ? `Round ${live.structure.activeRoundNumber} of ${live.structure.totalSwissRounds} Swiss` : 'Not started yet'

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Worlds 2026 Hub"
        description={<>Disney Lorcana World Championship: live standings, every player's Core, Infinity and Super Sealed decklist, and the meta by format. {progress}{liveStatus === 'connected' && ' · Live'}.</>}
        actions={<Button href={RPH_URL}>Play Hub ↗</Button>}
      />
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {champion && decks && <ChampionBanner result={champion} names={names} decks={decks} />}
      <Tabs className="mb-4">
        {TABS.map(([key, label]) => (
          <Tab key={key} active={tab === key} onClick={() => setTab(key)}>{label}</Tab>
        ))}
      </Tabs>
      {!['standings', 'pairings', 'bracket', 'teams'].includes(tab) && <div className="mb-4"><FormatPicker format={format} onChange={setFormat} /></div>}

      {!decks || !live ? (
        <p className="text-sm text-gray-500">Loading standings and 114 decklists…</p>
      ) : (
        <>
          {tab === 'pairings' && (
            <div className="space-y-6">
              <InkToggles inks={inkFilter} onChange={setInkFilter} />
              <MatchesTab allMatches={inkFilter.length ? pairingMatches.filter((m) => {
                const byId = decks.byFormat[WORLDS_FORMATS.find((f) => f.phases.includes(m.phase_name)).key]
                return m.player_match_relationships.some((r) => hasInks(byId.get(String(r.player?.id)), inkFilter))
              }) : pairingMatches} matchesLoading={false} favorites={{}} team={{}} badges={badges}
                searchTerm={searchTerm} onSearchChange={setSearchTerm} currentEventId={WORLDS_EVENT_ID} notesPathFor={notesPathFor}
                renderMatchDetail={(match, p1, p2) => (
                  <PairingDecks players={[p1, p2]} format={WORLDS_FORMATS.find((f) => f.phases.includes(match.phase_name)).key}
                    decks={decks} archetypes={archetypes} names={names} cardIndex={cardIndex} />
                )} />
            </div>
          )}
          {tab === 'bracket' && (top8Ids
            ? <EliminationBracket allMatches={pairingMatches} phaseNames={live.structure.eliminationPhaseNames} notesPathFor={notesPathFor} badges={badges} favorites={{}} team={{}} currentEventId={WORLDS_EVENT_ID} />
            : <ProjectedBracket rows={rows} decks={decks} />)}
          {tab === 'standings' && <StandingsTab rows={rows} decks={decks} matches={live.matches} cardIndex={cardIndex}
            open={openPlayer} setOpen={setOpenPlayer} format={format} setFormat={setFormat} search={playerSearch} onSearchChange={setPlayerSearch} inks={inkFilter} onInksChange={setInkFilter}
            tiebreakers={live.structure.tiebreakers}
            liveRound={liveRound}
            // The line is projected from whole rounds: the rebuilt standings once the newer round is fully reported.
            cut={liveRound?.reported === liveRound?.total && liveRound
              ? cutLine(liveRows, live.structure.totalSwissRounds - liveRound.round, live.structure.totalSwissRounds)
              : cutLine(live.standings, live.structure.swissRoundsRemaining, live.structure.totalSwissRounds)} />}
          {(tab === 'meta' || tab === 'matrix') && fmt.queue && <GroupBySwitch value={groupBy} onChange={setGroupBy} className="mb-4" />}
          {tab === 'meta' && fmt.queue && groupBy === 'archetype' && (archetypes
            ? <ArchetypeTable rows={archetypeField(formatDecks, archetypes[format], formatMatches)} total={formatDecks.size} structure={fmtStructure} showWinRate={hasFinishedRound(formatMatches)} />
            : <p className="text-sm text-gray-500">Matching decks to duels.ink archetypes…</p>)}
          {tab === 'meta' && (!fmt.queue || groupBy === 'inks') && (formatMatches.length
            ? <InkMetaTab allMatches={formatMatches} structure={fmtStructure} standings={live.standings} />
            : <DeckFieldTable decks={[...formatDecks.values()]} structure={fmtStructure} />)}
          {tab === 'matrix' && fmt.queue && groupBy === 'archetype' && formatMatches.length > 0 && (archetypes
            ? <ArchetypeMatrix rows={archetypeField(formatDecks, archetypes[format], formatMatches)} cells={archetypeMatrix(formatDecks, archetypes[format], formatMatches)} showWinRate={hasFinishedRound(formatMatches)} structure={fmtStructure} />
            : <p className="text-sm text-gray-500">Matching decks to duels.ink archetypes…</p>)}
          {tab === 'matrix' && (!fmt.queue || groupBy === 'inks' || !formatMatches.length) && (formatMatches.length
            ? <InkMatrixTab allMatches={formatMatches} structure={fmtStructure} standings={live.standings} />
            : <p className="text-sm text-gray-500">Matchups fill in once {fmt.label}'s first round is reported.</p>)}
          {tab === 'conversion' && (cutsDecided
            ? <ConversionTab allMatches={inkedMatches} structure={fmtStructure} />
            : <p className="text-sm text-gray-500">Conversion to the Top 8 shows once the last Swiss round's standings are in. Pick a format to see the Top 8 by that format's decks.</p>)}
          {tab === 'cards' && (
            <TopCardsTab
              decks={[...formatDecks.values()]}
              top8Decks={top8Ids && [...formatDecks].filter(([id]) => top8Ids.has(id)).map(([, d]) => d)}
              cardIndex={cardIndex}
              search={cardSearch}
              onSearchChange={setCardSearch}
              inks={inkFilter}
              onInksChange={setInkFilter}
            />
          )}
          {tab === 'teams' && <TeamsTab standings={rows} decks={decks} structure={{ ...live.structure, topCutSize: WORLDS_TOP_CUT, gameplayFormat: null, shareUrl: 'inkbornforge.com/worlds' }} />}
          {tab === 'decks' && <DecklistsTab format={format} decks={formatDecks} names={names} cardIndex={cardIndex} archetypes={archetypes?.[format]} groupBy={groupBy} onGroupByChange={setGroupBy} search={playerSearch} onSearchChange={setPlayerSearch} inks={inkFilter} onInksChange={setInkFilter} />}
        </>
      )}
      <p className="mt-8 text-xs text-gray-500">
        Player photos from <a href="https://www.instagram.com/p/DgXlYyoGQp0/" target="_blank" rel="noreferrer" className="underline hover:text-gray-900">OneMoreLore.au</a>.
      </p>
    </div>
  )
}
