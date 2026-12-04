import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs, Tab } from '../components/ui/Tabs'
import { Button } from '../components/ui/Button'
import { InkIcons } from '../components/InkIcons'
import { DeckListCard } from '../components/DeckListCard'
import { InkMetaTab, InkMatrixTab, ConversionTab } from '../components/InkPairStats'
import { useCards } from '../hooks/useCards'
import { useTournamentLiveUpdates } from '../hooks/useTournamentLiveUpdates'
import { buildCardIndex, toSimpleName } from '../lib/cardAnalysis'
import {
  fetchEventDetails, getTournamentStructure, fetchAllStandings, fetchAllRoundMatches,
  fetchAllRegistrations, fetchDeck, mapWithConcurrency, matchResultForPlayer,
} from '../lib/tournamentApi'
import { WORLDS_EVENT_ID, WORLDS_FORMATS, WORLDS_PHOTO_IDS, swissRecords, deckSummary, withDeckInks, cardUsage, deckField } from '../lib/worldsHub'

const RPH_URL = `https://tcg.ravensburgerplay.com/events/${WORLDS_EVENT_ID}`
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

function PlayerDetail({ entry, decks, matches, cardIndex }) {
  const id = entry.player.id
  const rounds = matches.filter((m) => m.player_match_relationships.some((r) => r.player?.id === id))
  const formatOf = (m) => WORLDS_FORMATS.find((f) => f.phases.includes(m.phase_name))?.label
  return (
    <div className="space-y-4">
      {rounds.length > 0 && (
        <table className="text-sm">
          <tbody>
            {rounds.map((m) => {
              const r = matchResultForPlayer(m, id)
              return (
                <tr key={m.id}>
                  <td className="pr-4 text-gray-500">R{m.round_number}</td>
                  <td className="pr-4 text-gray-500">{formatOf(m)}</td>
                  <td className={`pr-4 font-semibold ${r.result === 'WIN' ? 'text-green-700' : r.result === 'LOSS' ? 'text-red-600' : 'text-gray-600'}`}>{r.result} {r.score}</td>
                  <td className="text-gray-900">vs {r.opponent}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {WORLDS_FORMATS.map((f) => {
          const deck = decks.byFormat[f.key].get(String(id))
          if (!deck) return <p key={f.key} className="text-sm text-gray-500">No {f.label} deck submitted.</p>
          return (
            <DeckListCard
              key={f.key}
              title={<span className="inline-flex items-center gap-2">{f.label} <InkIcons colors={deck.inks} size={18} /></span>}
              entries={deck.cards.map((c) => ({ key: c.name, name: c.name, count: c.count, card: cardIndex.get(toSimpleName(c.name)) ?? null }))}
            />
          )
        })}
      </div>
    </div>
  )
}

function StandingsTab({ rows, decks, matches, cardIndex }) {
  const [open, setOpen] = useState(null)
  return (
    <div className="border border-gray-200 rounded-lg overflow-x-auto">
      <table className="w-full text-sm min-w-[640px]">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="text-left px-4 py-2">#</th>
            <th className="text-left px-4 py-2">Player</th>
            <th className="text-right px-4 py-2">Record</th>
            <th className="text-right px-4 py-2">Pts</th>
            {WORLDS_FORMATS.map((f) => <th key={f.key} className="text-left px-4 py-2" title={`Deck inks and record in the ${f.label} Swiss rounds`}>{f.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((entry) => {
            const id = entry.player.id
            const parts = swissRecords(matches, id)
            return (
              <Fragment key={id}>
                <tr className="border-t border-gray-100 cursor-pointer hover:bg-gray-50" onClick={() => setOpen(open === id ? null : id)}>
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
                    <td colSpan={4 + WORLDS_FORMATS.length} className="px-4 py-4">
                      <PlayerDetail entry={entry} decks={decks} matches={matches} cardIndex={cardIndex} />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// The field from the decklists alone, before the format's first round.
function DeckFieldTable({ decks }) {
  const rows = deckField(decks)
  return (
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
  )
}

// Every card in the format, by how many decks run it; with a Top 8, how many
// of the Top 8's decks do.
function TopCardsTab({ decks, top8Decks }) {
  const rows = useMemo(() => cardUsage(decks), [decks])
  const top8 = useMemo(() => top8Decks && new Map(cardUsage(top8Decks).map((r) => [r.name, r.decks])), [top8Decks])
  return (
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
          {rows.map((r) => (
            <tr key={r.name} className="border-t border-gray-100">
              <td className="px-4 py-2 text-gray-900">{r.name}</td>
              <td className="px-4 py-2 text-right font-mono text-gray-900">{r.decks}</td>
              <td className="px-4 py-2 text-right font-mono text-gray-600">{pct(r.decks, decks.length)}</td>
              <td className="px-4 py-2 text-right font-mono text-gray-600">{(r.copies / r.decks).toFixed(1)}</td>
              {top8 && <td className="px-4 py-2 text-right font-mono text-gray-900">{top8.get(r.name) ?? 0}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// One format's decklists, grouped by inks, most-played combination first.
function DecklistsTab({ format, decks, names, cardIndex }) {
  const groups = deckField([...decks.values()])
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="flex items-center gap-2 font-display uppercase tracking-wide text-gray-900 mb-3">
            <InkIcons colors={g.inks} size={20} /> <span className="capitalize">{g.inks.join(' / ')}</span>
            <span className="text-gray-400 font-mono text-sm">{g.players}</span>
          </h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[...decks].filter(([, d]) => d.inks.join('/') === g.key).map(([id, d]) => (
              <DeckListCard
                key={`${format}-${id}`}
                title={names.get(id)}
                entries={d.cards.map((c) => ({ key: c.name, name: c.name, count: c.count, card: cardIndex.get(toSimpleName(c.name)) ?? null }))}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export function WorldsHubPage() {
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards ?? []), [cards])
  const [decks, setDecks] = useState(null)
  const [live, setLive] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('standings')
  const [format, setFormat] = useState('core')

  useEffect(() => {
    loadDecks().then(setDecks).catch((e) => setError(e.message))
  }, [])
  const refresh = useCallback(() => loadLive().then(setLive).catch((e) => setError(e.message)), [])
  useEffect(() => { refresh() }, [refresh])
  const liveStatus = useTournamentLiveUpdates(WORLDS_EVENT_ID, refresh)

  const fmt = WORLDS_FORMATS.find((f) => f.key === format)
  const formatDecks = decks?.byFormat[format]
  const inksById = useMemo(() => new Map([...(formatDecks ?? [])].map(([id, d]) => [id, d.inks])), [formatDecks])
  const inkedMatches = useMemo(() => (live ? withDeckInks(live.matches, inksById) : []), [live, inksById])
  const formatMatches = useMemo(() => inkedMatches.filter((m) => fmt.phases.includes(m.phase_name)), [inkedMatches, fmt])
  // The Top 8: whoever plays in the bracket, once it is paired.
  const top8Ids = useMemo(() => {
    const bracket = live?.matches.filter((m) => m.phase_name === live.structure.eliminationPhaseName) ?? []
    return bracket.length ? new Set(bracket.flatMap((m) => m.player_match_relationships.map((r) => String(r.player?.id)))) : null
  }, [live])
  const names = useMemo(() => new Map((decks?.roster ?? []).map((e) => [String(e.player.id), e.user_event_status.best_identifier])), [decks])

  const rows = live?.standings ?? decks?.roster ?? []
  const cutsDecided = live?.structure.cuts.some((c) => c.fromRoundId)
  const progress = live?.structure.activeRoundNumber ? `Round ${live.structure.activeRoundNumber} of ${live.structure.totalSwissRounds} Swiss` : 'Not started yet'

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Worlds 2026 Hub"
        description={<>Disney Lorcana World Championship: live standings, every player's Core, Infinity and Super Sealed decklist, and the meta by format. {progress}{liveStatus === 'connected' && ' · Live'}.</>}
        actions={<Button href={RPH_URL}>Play Hub ↗</Button>}
      />
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      <Tabs className="mb-4">
        {[['standings', 'Standings'], ['meta', 'Metagame'], ['matrix', 'Matchups'], ['conversion', 'Conversion'], ['cards', 'Top Cards'], ['decks', 'Decklists']].map(([key, label]) => (
          <Tab key={key} active={tab === key} onClick={() => setTab(key)}>{label}</Tab>
        ))}
      </Tabs>
      {tab !== 'standings' && <div className="mb-4"><FormatPicker format={format} onChange={setFormat} /></div>}

      {!decks || !live ? (
        <p className="text-sm text-gray-500">Loading standings and 114 decklists…</p>
      ) : (
        <>
          {tab === 'standings' && <StandingsTab rows={rows} decks={decks} matches={live.matches} cardIndex={cardIndex} />}
          {tab === 'meta' && (formatMatches.length
            ? <InkMetaTab allMatches={formatMatches} structure={live.structure} standings={live.standings} />
            : <DeckFieldTable decks={[...formatDecks.values()]} />)}
          {tab === 'matrix' && (formatMatches.length
            ? <InkMatrixTab allMatches={formatMatches} structure={live.structure} standings={live.standings} />
            : <p className="text-sm text-gray-500">Matchups fill in once {fmt.label}'s first round is reported.</p>)}
          {tab === 'conversion' && (cutsDecided
            ? <ConversionTab allMatches={inkedMatches} structure={live.structure} />
            : <p className="text-sm text-gray-500">Conversion to the Top 8 shows once the last Swiss round's standings are in. Pick a format to see the Top 8 by that format's decks.</p>)}
          {tab === 'cards' && (
            <TopCardsTab
              decks={[...formatDecks.values()]}
              top8Decks={top8Ids && [...formatDecks].filter(([id]) => top8Ids.has(id)).map(([, d]) => d)}
            />
          )}
          {tab === 'decks' && <DecklistsTab format={format} decks={formatDecks} names={names} cardIndex={cardIndex} />}
        </>
      )}
    </div>
  )
}
