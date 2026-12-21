import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchPublicTable, subscribeToTable, logStreamEvent } from '../lib/streamTables'
import { rowToState, timerRemainingMs, formatClock, casterPoints, buildPlayerCard, playerRounds } from '../lib/streamOverlay'
import { fetchEventDetails, fetchAllRoundMatches, fetchDeck } from '../lib/tournamentApi'
import { fetchPlayerTournamentHistory, fetchHeadToHead } from '../lib/tournamentHistoryApi'
import { parseDeckList } from '../lib/parseDeckList'
import { deckSummary } from '../lib/worldsHub'
import { buildCardIndex, deckCardEntries } from '../lib/cardAnalysis'
import { useCards } from '../hooks/useCards'
import { CardGrid } from '../components/CardGrid'
import { ordinal } from '../lib/resultsArchive'
import { useDisqualifiedPlayers } from '../hooks/useDisqualifiedPlayers'
import { InkIcon } from '../components/InkIcons'

// Caster notes for one stream table: the same public row the OBS view
// renders, laid out to read from a second screen — each player's talking
// points, archive finishes and decklist on their own side, the head-to-head
// and the round's results from the other tables between, the live score,
// and the standings snapshot across the bottom. Follows the row's
// broadcasts, so a new pairing or a sent standings snapshot shows up by
// itself. Unguarded like the view: casters have no session, and the link
// carries only the table id, so it can't change anything.
//
// Without a table, `?p1=<id>&n1=<name>&r1=<record>&i1=<ink,ink>&p2=…&event=<name>` (the
// link on each Tournament Lookup match row) shows the same notes for any
// pairing from the archive alone: no clock, score, results or standings.
//
// Both modes show each player's rounds at the Play Hub event (`eid`, or the
// table's linked event), fetched again whenever the table's round changes,
// and each decklist as card images: the table's pasted lists, or in the
// matchup mode the Play Hub decks `d1`/`d2` (the Worlds Hub's links carry them).
export function StreamOverlayNotesPage() {
  const [searchParams] = useSearchParams()
  const tableId = searchParams.get('table') ?? ''
  const id1 = searchParams.get('p1')
  const disqualifications = useDisqualifiedPlayers()
  const id2 = searchParams.get('p2')
  const matchup = Boolean(!tableId && id1 && id2)
  const [row, setRow] = useState(null)
  const [error, setError] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards ?? []), [cards])
  const deckIds = [searchParams.get('d1'), searchParams.get('d2')]
  const deckKey = deckIds.join('|')
  const [playHubDecks, setPlayHubDecks] = useState(null) // { key, lists } | { key, error }
  useEffect(() => {
    const ids = deckKey.split('|')
    if (!matchup || ids.every((id) => !id)) return
    Promise.all(ids.map((id) => (id ? fetchDeck(id).then((d) => deckSummary(d).cards) : null)))
      .then((lists) => setPlayHubDecks({ key: deckKey, lists }))
      .catch((e) => setPlayHubDecks({ key: deckKey, error: e.message }))
  }, [matchup, deckKey])

  useEffect(() => {
    if (!matchup) return
    Promise.all([fetchPlayerTournamentHistory(id1), fetchPlayerTournamentHistory(id2), fetchHeadToHead(id1, id2)])
      .then(([historyA, historyB, headToHead]) => setRow({ player_card: buildPlayerCard({ histories: [historyA, historyB], headToHead, playerIds: [id1, id2] }) }))
      .catch(e => setError(e.message))
  }, [matchup, id1, id2])

  useEffect(() => {
    if (matchup) return
    fetchPublicTable(tableId).then(setRow).catch(e => { setError(e.message); logStreamEvent(tableId, 'notes', 'load_failed', e.message) })
    return subscribeToTable(tableId, 'notes', setRow)
  }, [tableId, matchup])

  // Player ids come from the archive card (buildPlayerCard), which mirrors with a side swap.
  const roundsEventId = matchup ? searchParams.get('eid') : row?.rph_event_id
  const roundsKey = [roundsEventId, ...(matchup ? [id1, id2] : row?.player_card?.players.map(p => p.playerId) ?? []), row?.round].join('|')
  const [rounds, setRounds] = useState(null) // { key, lists } | { key, error }
  useEffect(() => {
    const [eventId, ...rest] = roundsKey.split('|')
    const ids = rest.slice(0, 2)
    if (!eventId || ids.length < 2 || ids.some(id => !id)) return
    let cancelled = false
    fetchEventDetails(eventId)
      .then(details => fetchAllRoundMatches(eventId, details))
      .then(matches => { if (!cancelled) setRounds({ key: roundsKey, lists: ids.map(id => playerRounds(matches, id)) }) })
      .catch(e => { if (!cancelled) setRounds({ key: roundsKey, error: e.message }) })
    return () => { cancelled = true }
  }, [roundsKey])
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  if (!row) {
    return <div className="h-screen grid place-items-center font-display text-2xl uppercase tracking-widest text-gray-500 text-center px-6">{error ?? (matchup ? 'Loading the archive…' : 'Loading the stream table…')}</div>
  }

  const state = matchup
    ? { eventName: searchParams.get('event'), players: [1, 2].map(n => ({ name: searchParams.get(`n${n}`) ?? '', record: searchParams.get(`r${n}`) ?? '', inks: (searchParams.get(`i${n}`) ?? '').split(',').filter(Boolean) })) }
    : rowToState(row)
  const { players } = state
  const card = row.player_card
  const names = players.map(p => p.name)
  const standings = row.standings
  const results = row.results
  const eventRounds = rounds?.key === roundsKey ? rounds : null
  const hubDecks = playHubDecks?.key === deckKey ? playHubDecks : null
  const decklists = matchup ? hubDecks?.lists ?? [null, null] : players.map((p) => (p.decklist ? parseDeckList(p.decklist) : null))
  const onStream = r => [r.p1, r.p2].some(n => n && names.includes(n))

  return (
    <div className="min-h-screen bg-paper text-gray-900 px-6 py-5">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b-2 border-gray-900 pb-3">
        <h1 className="text-3xl">Caster notes</h1>
        <span className="font-display uppercase tracking-wide text-gray-600">{[state.eventName, state.round, state.note].filter(Boolean).join(' · ')}</span>
        {!matchup && (
          <span className={`ml-auto font-display uppercase tracking-widest text-sm ${state.mode === 'break' ? 'text-gray-500' : 'text-emerald-700'}`}>
            {state.mode === 'break' ? 'Break' : 'Live'} · {formatClock(timerRemainingMs(state, now))} left
          </span>
        )}
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[1fr_300px_1fr] gap-6">
        {players.map((p, i) => (
          <div key={i} className={i === 1 ? 'lg:order-3' : ''}>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-3xl uppercase tracking-wide">{p.name || `Player ${i + 1}`}</h2>
              <span className="text-lg text-gray-600 tabular-nums">{p.record}</span>
              <span className="flex gap-1">{p.inks.map(ink => <InkIcon key={ink} color={ink} size={22} />)}</span>
            </div>
            {card && (
              <div className="text-sm text-gray-600">
                {card.players[i].majorsPlayed} majors · {card.players[i].dlcs} DLC{card.players[i].dlcs === 1 ? '' : 's'} · {card.players[i].championships} championship{card.players[i].championships === 1 ? '' : 's'} · {card.players[i].topCutCount} top cut{card.players[i].topCutCount === 1 ? '' : 's'} · {card.players[i].dayTwoCount} Day 2{card.players[i].dayTwoCount === 1 ? '' : 's'}
                {disqualifications?.has(String(card.players[i].playerId)) && (
                  <span className="text-red-700"> · {disqualifications.get(String(card.players[i].playerId)).length} disqualification{disqualifications.get(String(card.players[i].playerId)).length === 1 ? '' : 's'}</span>
                )}
              </div>
            )}

            <h3 className="mt-4 font-display uppercase tracking-wider text-xs text-gray-500">Talking points</h3>
            {card ? (
              <ul className="mt-1 space-y-1.5 text-[15px] leading-snug">
                {casterPoints(card, i, names).map(t => <li key={t} className="pl-3 border-l-2 border-forge">{t}</li>)}
              </ul>
            ) : <p className="mt-1 text-sm text-gray-500">No archive data for this pairing.</p>}

            {eventRounds?.error && <p className="mt-4 text-sm text-gray-500">Rounds at this event unavailable: {eventRounds.error}</p>}
            {eventRounds?.lists?.[i].length > 0 && (
              <>
                <h3 className="mt-4 font-display uppercase tracking-wider text-xs text-gray-500">Rounds at this event</h3>
                <table className="mt-1 w-full text-sm">
                  <tbody>
                    {eventRounds.lists[i].map(r => (
                      <tr key={r.round} className="border-b border-gray-200">
                        <td className="py-1 pr-2 text-gray-500 tabular-nums w-10">R{r.round}</td>
                        <td className="py-1 pr-2">
                          <span className="inline-flex items-center gap-1.5">
                            {r.opponent}
                            {r.inks.map(ink => <InkIcon key={ink} color={ink} size={14} />)}
                          </span>
                        </td>
                        <td className={`py-1 pr-2 text-xs font-semibold uppercase tracking-wider whitespace-nowrap ${r.result === 'WIN' ? 'text-green-700' : r.result === 'LOSS' ? 'text-red-700' : 'text-gray-500'}`}>{r.result}</td>
                        <td className="py-1 text-right tabular-nums text-gray-500 whitespace-nowrap">{r.score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {card && card.players[i].finishes.length > 0 && (
              <>
                <h3 className="mt-4 font-display uppercase tracking-wider text-xs text-gray-500">Finishes in the archive</h3>
                <table className="mt-1 w-full text-sm">
                  <tbody>
                    {card.players[i].finishes.map((f, j) => (
                      <tr key={j} className="border-b border-gray-200">
                        <td className="py-1 pr-2 text-gray-500 tabular-nums w-12">{f.year ?? ''}</td>
                        <td className="py-1 pr-2">{f.event}</td>
                        <td className="py-1 pr-2 whitespace-nowrap tabular-nums">{ordinal(f.rank)}{f.players ? ` of ${f.players}` : ''}</td>
                        <td className="py-1 text-xs uppercase tracking-wider text-forge-ink whitespace-nowrap">
                          {[f.side && 'Side event', f.tier === 'cut' && (f.topCutSize ? `Top ${f.topCutSize}` : 'Top cut'), f.tier === 'day2' && 'Day 2'].filter(Boolean).join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {hubDecks?.error && <p className="mt-4 text-sm text-gray-500">Decklists unavailable: {hubDecks.error}</p>}
            {decklists[i] && (
              <>
                <h3 className="mt-4 font-display uppercase tracking-wider text-xs text-gray-500">Decklist</h3>
                <CardGrid entries={deckCardEntries(decklists[i], cardIndex)} className="mt-1 grid grid-cols-4 xl:grid-cols-5 gap-2" />
              </>
            )}
          </div>
        ))}

        <div className="lg:order-2 lg:border-x border-gray-200 lg:px-5">
          <h3 className="font-display uppercase tracking-wider text-xs text-gray-500">Head to head in the archive</h3>
          {card ? (
            <>
              <div className="mt-1 font-display text-4xl tabular-nums">{card.headToHead.wins[0]} – {card.headToHead.wins[1]}</div>
              <div className="text-sm text-gray-600">
                {card.headToHead.wins[0] === card.headToHead.wins[1]
                  ? (card.headToHead.wins[0] + card.headToHead.draws === 0 ? 'First meeting' : 'Series tied')
                  : `${names[card.headToHead.wins[0] > card.headToHead.wins[1] ? 0 : 1]} leads`}
                {card.headToHead.draws > 0 && ` · ${card.headToHead.draws} draw${card.headToHead.draws === 1 ? '' : 's'}`}
              </div>
              <div className="mt-2 space-y-2 text-sm">
                {card.headToHead.matches.map((m, j) => (
                  <div key={j}>
                    <div>{m.event}{m.year ? ` ${m.year}` : ''} · {m.phase}</div>
                    <div className="text-gray-600">{m.winner === null ? 'Draw' : `${names[m.winner]} won${m.score ? ` ${m.score}` : ''}`}</div>
                  </div>
                ))}
              </div>
            </>
          ) : <p className="mt-1 text-sm text-gray-500">No pairing with archive data yet.</p>}

          {results && results.matches.length > 0 && (
            <>
              <h3 className="mt-6 font-display uppercase tracking-wider text-xs text-gray-500">
                {results.round} · {results.matches.filter(m => m.done).length} of {results.matches.length} reported
              </h3>
              <table className="mt-1 w-full text-sm">
                <tbody>
                  {results.matches.map((m, j) => (
                    <tr key={j} className={`border-b border-gray-200 ${onStream(m) ? 'bg-forge-soft' : ''}`}>
                      <td className="py-1 pr-2 text-gray-500 tabular-nums w-6">{m.table ?? ''}</td>
                      <td className={`py-1 pr-2 ${m.winner === 0 ? 'font-semibold' : m.winner === 1 ? 'text-gray-500' : ''}`}>{m.p1}</td>
                      <td className={`py-1 pr-2 ${m.winner === 1 ? 'font-semibold' : m.winner === 0 ? 'text-gray-500' : ''}`}>{m.bye ? 'Bye' : m.p2}</td>
                      <td className="py-1 text-right tabular-nums text-gray-500 whitespace-nowrap">{m.score ?? (m.bye ? '' : m.done ? 'Draw' : '…')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-xs text-gray-500 mt-1">From Play Hub, refreshed by the control panel</div>
            </>
          )}

          {!matchup && (
            <>
              <h3 className="mt-6 font-display uppercase tracking-wider text-xs text-gray-500">Table</h3>
              <div className="mt-1 text-sm">
                {players.map((p, i) => <div key={i}>{p.name || `Player ${i + 1}`}: {p.lore} lore, {p.gameWins} game win{p.gameWins === 1 ? '' : 's'}</div>)}
              </div>
              <div className="text-xs text-gray-500 mt-1">Follows the stream table live</div>
            </>
          )}
        </div>
      </div>

      {standings && (
        <div className="mt-8 border-t-2 border-gray-900 pt-3">
          <h3 className="font-display uppercase tracking-wider text-xs text-gray-500">Standings after {standings.round} · {standings.players} players</h3>
          <div className="mt-1 columns-2 lg:columns-4 gap-x-8 text-sm">
            {standings.rows.map(r => (
              <div key={r.rank} className={`flex gap-2 py-1 border-b border-gray-200 break-inside-avoid ${names.includes(r.name) ? 'font-semibold' : ''}`}>
                <span className="text-gray-500 tabular-nums w-6">{r.rank}</span>
                <span className="flex-1 truncate">{r.name}</span>
                <span className="tabular-nums whitespace-nowrap">{r.record}</span>
                <span className="tabular-nums text-gray-500 w-6 text-right">{r.points ?? ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
