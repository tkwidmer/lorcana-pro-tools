import { useEffect, useMemo, useRef, useState } from 'react'
import { useCards } from '../hooks/useCards'
import { useNow } from '../hooks/useNow'
import { useToolUsed } from '../hooks/useToolUsed'
import { buildCardIndex } from '../lib/cardAnalysis'
import { fetchEventDetails, getTournamentStructure, fetchAllStandings, fetchAllRoundMatches, fetchRoundMatches, fetchAllRegistrations, fetchDeck } from '../lib/tournamentApi'
import { deckSummary } from '../lib/worldsHub'
import { inkPairCountLines } from '../lib/tournamentInks'
import { fetchPlayerTournamentHistory, fetchHeadToHead } from '../lib/tournamentHistoryApi'
import {
  listMyTables, createTable, updateTable, updateWhileLinked, deleteTable, adjustTable, subscribeToTable, resetLore,
  readSelectedTableId, storeSelectedTableId, logStreamEvent, failureTracker, readUploadedRoom, storeUploadedRoom,
} from '../lib/streamTables'
import {
  rowToState, swapSidesPatch, rphClockPatch, rphRoundPatch, hotkeyAction, deckInks, clearTablePatch,
  activeRoundLabel, timerFromRph, featureMatchPatch, CLEAR_FEATURED_PATCH, deckText, uploadedDecklist,
} from '../lib/streamOverlay'
import { buildStandingsSnapshot, buildBracketSnapshot, buildResultsSnapshot, buildMatchupsSnapshot } from '../lib/streamSnapshots'
import { buildPlayerCard } from '../lib/streamPlayerCard'
import { hotkeyPatch, tableLinks } from '../lib/streamPanel'
import { matchDeckList } from '../lib/decklistShared'
import { roomFromFile } from '../lib/cardeExport'
import { splitDeckLists, inkPairLines } from '../lib/fieldBreakdown'
import { StreamPairingPicker } from '../components/StreamPairingPicker'
import { ConnectedSurfaces } from '../components/streamOverlay/ConnectedSurfaces'
import { EventCard } from '../components/streamOverlay/EventCard'
import { TimerCard } from '../components/streamOverlay/TimerCard'
import { BreakScreenCard, PlayerCardCard, MatchupsCard, StandingsCard } from '../components/streamOverlay/SlotCards'
import { MetagameCard } from '../components/streamOverlay/MetagameCard'
import { PlayerEditor } from '../components/streamOverlay/PlayerEditor'
import { Kbd, Labeled, ToggleGroup } from '../components/streamOverlay/PanelFields'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input, Select } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'

// RPH's live channel doesn't broadcast reliably (see the ravensburger-tournament-api
// skill), so a linked clock is polled. The countdown stays exact between polls;
// only an organizer's start/pause/reset lags by up to this long.
const RPH_POLL_MS = 15000

// Only the columns another writer (the players' controller) changes are taken
// from broadcasts here; everything else on the panel is the owner's own typing,
// and adopting the echo of a keystroke would clobber the next one.
const SCORE_COLUMNS = ['p1_lore', 'p1_game_wins', 'p2_lore', 'p2_game_wins']
// What the panel adopts from the row's broadcasts: the scores (the controller
// writes them) and the RPH link, so a second panel follows a link made or
// cleared elsewhere instead of polling the old event. Everything else is the
// owner's own typing, and adopting the echo of a keystroke would clobber it.
const ADOPTED_COLUMNS = [...SCORE_COLUMNS, 'rph_event_id']

// A failed call on a table shows in the panel's error box and lands in the
// table's event log (`stream_events`).
function failure(setError, tableId, kind) {
  return e => { setError(e.message); logStreamEvent(tableId, 'panel', kind, e.message) }
}

// Control panel for the gameplay stream overlay. Each of the owner's tables
// is a `stream_tables` row: edits here are column writes under RLS, the
// row's trigger broadcasts every change to the OBS view and the players'
// controller, and lore / game wins go through the same atomic increment the
// controller uses. Nothing needs this tab open except the RPH clock poll.
export function StreamOverlayPage() {
  const [tables, setTables] = useState(null)
  const [tableId, setTableId] = useState(readSelectedTableId)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(null)
  const now = useNow(250)
  const [rphError, setRphError] = useState(false)
  const [rphStructure, setRphStructure] = useState(null)
  const [picker, setPicker] = useState(false)
  const [room, setRoom] = useState(readUploadedRoom)
  const [sending, setSending] = useState(null)
  const [present, setPresent] = useState([])
  // The operator's own writes only: the RPH poll writes without anyone using the panel.
  const [saved, setSaved] = useState(false)
  useToolUsed('/stream-overlay', 'table_saved', saved)
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards), [cards])

  const row = tables?.find(t => t.id === tableId) ?? tables?.[0] ?? null
  const patchLocal = (id, patch) => setTables(ts => ts.map(t => (t.id === id ? { ...t, ...patch } : t)))

  // No auto-create on first visit: an effect can run twice (StrictMode did,
  // and made two "Table 1"s), so the first table is an explicit click. The
  // cancelled flag keeps a superseded fetch from overwriting an edit made
  // before it resolved (StrictMode's second run did exactly that).
  useEffect(() => {
    let cancelled = false
    listMyTables().then(ts => { if (!cancelled) setTables(ts) }).catch(e => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (row) storeSelectedTableId(row.id)
  }, [row])

  const rowId = row?.id
  useEffect(() => {
    if (!rowId) return
    const unsubscribe = subscribeToTable(rowId, 'panel', payload => {
      patchLocal(rowId, Object.fromEntries(ADOPTED_COLUMNS.map(c => [c, payload[c]])))
    }, setPresent)
    return () => { unsubscribe(); setPresent([]) }
  }, [rowId])

  // A linked event is polled for its clock, its structure (the round,
  // field size and current round id the pairing picker and the standings
  // and bracket sends work from) and the active round's results, which go
  // on the row for the caster notes whenever they change.
  const rphEventId = row?.rph_event_id ?? null
  const lastResults = useRef(null)
  // Read by the poll without restarting it on every keystroke.
  const metaTextRef = useRef('')
  const metaText = row?.meta_text ?? ''
  useEffect(() => { metaTextRef.current = metaText }, [metaText])
  const firstRoundMeta = useRef(null)
  useEffect(() => {
    if (!rowId || !rphEventId) return
    let cancelled = false
    const pollLog = failureTracker(rowId, 'panel', 'rph_poll')
    const matchesLog = failureTracker(rowId, 'panel', 'rph_matches')
    const writeLog = failureTracker(rowId, 'panel', 'rph_write')
    const poll = () => fetchEventDetails(rphEventId)
      .then(async details => {
        if (cancelled) return
        const structure = getTournamentStructure(details)
        setRphStructure(structure)
        const patch = { ...rphClockPatch(structure), ...rphRoundPatch(structure) }
        // A failed matches fetch leaves the results as they were; the clock still lands.
        const matches = structure.activeRoundId
          ? await fetchRoundMatches(rphEventId, structure.activeRoundId).then(m => { matchesLog.ok(); return m }, e => { matchesLog.fail(e); return null })
          : null
        if (cancelled) return
        if (matches) {
          const results = buildResultsSnapshot(matches, structure)
          const key = JSON.stringify(results)
          if (key !== lastResults.current) { lastResults.current = key; patch.results = results }
        }
        // A blank Metagame card fills from round 1's pairings (the starting
        // field) on events that show players' deck inks; typed text is never
        // replaced, and clearing it refills on the next poll.
        // Round 1 is fetched once per link (a failed fetch retries next poll).
        const firstRoundId = details.tournament_phases?.[0]?.rounds?.[0]?.id
        if (!metaTextRef.current.trim() && structure.activeRoundId && firstRoundId) {
          if (!firstRoundMeta.current) {
            firstRoundMeta.current = await fetchRoundMatches(rphEventId, firstRoundId).then(inkPairCountLines, () => null)
            if (cancelled) return
          }
          if (firstRoundMeta.current?.length > 0) patch.meta_text = firstRoundMeta.current.join('\n')
        }
        if (Object.keys(patch).length > 0) {
          patchLocal(rowId, patch)
          updateWhileLinked(rowId, rphEventId, patch).then(writeLog.ok, e => { setError(e.message); writeLog.fail(e) })
        }
        pollLog.ok()
        setRphError(false)
      })
      .catch(e => { if (!cancelled) { pollLog.fail(e); setRphError(true) } })
    poll()
    // The tick comes from a worker, not setInterval: a background tab's
    // timers are throttled to about once a minute, which left the overlay
    // on 00:00 for up to a minute after the organizer started the next
    // round's clock, until the operator switched back to this tab.
    const ticker = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${RPH_POLL_MS})`], { type: 'text/javascript' })))
    ticker.onmessage = poll
    return () => { cancelled = true; ticker.terminate(); setRphStructure(null); lastResults.current = null; firstRoundMeta.current = null }
  }, [rowId, rphEventId])

  // Operator hotkeys (HOTKEYS in streamOverlay.js): scores go through the
  // same atomic RPC as the buttons and come back on the broadcast; the mode
  // flip is an optimistic column write like the Live / Break buttons.
  useEffect(() => {
    if (!row) return
    const { id, controller_key: key } = row
    const onKey = e => {
      const action = hotkeyAction(e)
      if (!action) return
      e.preventDefault()
      const patch = action.clearFeatured ? CLEAR_FEATURED_PATCH : hotkeyPatch(action, row)
      if (action.nextGame) {
        resetLore(id, key).then(() => setSaved(true)).catch(failure(setError, id, 'next_game_failed'))
      } else if (patch) {
        patchLocal(id, patch)
        updateTable(id, patch).then(() => setSaved(true)).catch(failure(setError, id, 'write_failed'))
      } else if (action.side) {
        adjustTable(id, key, action.side, action.field, action.delta).then(() => setSaved(true)).catch(failure(setError, id, 'tap_failed'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [row])

  // Optimistic local update, then the column write; a failed write surfaces.
  function write(id, patch) {
    patchLocal(id, patch)
    updateTable(id, patch).then(() => setSaved(true)).catch(failure(setError, id, 'write_failed'))
  }
  const save = patch => write(row.id, patch)
  const setField = (key, value) => save({ [key]: value })
  const keepRoom = (value) => { storeUploadedRoom(value); setRoom(value) }
  async function importDecklists(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const uploaded = await roomFromFile(file, cards)
      setField('meta_text', inkPairLines(splitDeckLists(uploaded.decks.map(d => d.list).join('\n\n')), cardIndex).join('\n'))
      // Only the PDF names its players: its room stays in this browser for Pick pairing.
      if (uploaded.event) keepRoom(uploaded)
    } catch (err) { setError(err.message) }
  }
  const adjust = (side, field, delta) => adjustTable(row.id, row.controller_key, side, field, delta).then(() => setSaved(true)).catch(failure(setError, row.id, 'tap_failed'))

  // A pairing from the picker: the feature-match patch, with the archive
  // player card when both histories and the head-to-head load (best-effort:
  // a failed archive call sends the pairing without a card).
  async function sendPairing(pairing) {
    const [a, b] = pairing.players
    const playerCard = await Promise.all([fetchPlayerTournamentHistory(a.id), fetchPlayerTournamentHistory(b.id), fetchHeadToHead(a.id, b.id)])
      .then(([historyA, historyB, headToHead]) => buildPlayerCard({ histories: [historyA, historyB], headToHead, playerIds: [String(a.id), String(b.id)] }))
      .catch(e => { logStreamEvent(row.id, 'panel', 'player_card_failed', e.message); return null })
    // Once the event publishes its decklists, each registration carries a
    // public deck_id: both decks land in the Player cards' decklists, so the
    // deck panel, featured cards and caster notes read them like pasted lists.
    // Until then, the lists come from the operator's uploaded decklists PDF.
    // ponytail: pages through every registration per send; cache per link if a big event's send feels slow.
    const decklists = rphStructure.decklistsPublished
      ? await fetchAllRegistrations(rphEventId)
        .then(regs => Promise.all([a, b].map(p => {
          const deckId = regs.find(r => String(r.user?.id) === String(p.id))?.deck_id
          return deckId ? fetchDeck(deckId).then(d => deckText(deckSummary(d).cards)) : ''
        })))
        .catch(e => { logStreamEvent(row.id, 'panel', 'decklists_failed', e.message); return undefined })
      : [a, b].map(p => uploadedDecklist(room, rphStructure.eventName, p.name))
    save(featureMatchPatch({
      // The operator's own event name wins; RPH's only fills a blank one.
      eventName: row.event_name || (rphStructure.eventName ?? ''),
      round: activeRoundLabel(rphStructure),
      // A decklist sets its player's inks, as a pasted one does; Play Hub's only without one.
      players: pairing.players.map((p, i) => {
        const inks = deckInks(matchDeckList(decklists?.[i] ?? '', cardIndex))
        return { name: p.name, record: p.record, inks: inks.length ? inks : p.inks }
      }),
      timer: timerFromRph(rphStructure),
      rphEventId,
      playerCard,
      decklists,
    }))
    setPicker(false)
  }

  async function sendStandings() {
    setSending('standings')
    try {
      save({ standings: buildStandingsSnapshot(await fetchAllStandings(rphStructure.currentRoundId), rphStructure), break_panel: 'standings' })
    } catch (e) { failure(setError, row.id, 'send_standings_failed')(e) } finally { setSending(null) }
  }

  async function sendMatchups() {
    setSending('matchups')
    try {
      const matchups = buildMatchupsSnapshot(await fetchAllRoundMatches(rphEventId, await fetchEventDetails(rphEventId)), rphStructure)
      if (!matchups) throw new Error('This event shows no deck inks on its pairings.')
      save({ matchups, break_panel: 'matchups' })
    } catch (e) { failure(setError, row.id, 'send_matchups_failed')(e) } finally { setSending(null) }
  }

  async function sendBracket() {
    setSending('bracket')
    try {
      const bracket = buildBracketSnapshot(await fetchAllRoundMatches(rphEventId, await fetchEventDetails(rphEventId)), rphStructure.eliminationPhaseNames)
      if (bracket.rounds.length === 0) throw new Error('No top-cut matches posted yet.')
      save({ bracket, break_panel: 'bracket' })
    } catch (e) { failure(setError, row.id, 'send_bracket_failed')(e) } finally { setSending(null) }
  }

  async function addTable() {
    try {
      const t = await createTable(`Table ${tables.length + 1}`)
      setSaved(true)
      setTables(ts => [...ts, t])
      setTableId(t.id)
    } catch (e) { setError(e.message) }
  }

  async function removeTable() {
    if (!window.confirm(`Delete "${row.name}"? Its OBS and controller links stop working.`)) return
    try {
      await deleteTable(row.id)
      setTables(ts => ts.filter(t => t.id !== row.id))
      setTableId(null)
    } catch (e) { setError(e.message) }
  }

  const links = row && tableLinks(window.location.origin, row)
  async function copyText(text, which) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(which)
      setTimeout(() => setCopied(null), 2000)
    } catch { /* clipboard unavailable — noop */ }
  }
  const copyLink = which => copyText(links[which], which)

  const state = row && rowToState(row)
  const rph = { eventId: rphEventId, structure: rphStructure, error: rphError }
  const send = { sending, standings: sendStandings, bracket: sendBracket, matchups: sendMatchups }

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Stream Overlay"
        description="Run a gameplay stream overlay from here. Each table is one feature match: add its overlay link as one OBS Browser Source (1920×1080) with the gameplay cam and player cams behind it (the cam areas are transparent), and open its player controller link on a tablet at the table so the players keep their own lore and game score. Break shows the next pairing full-screen between matches; a side on 2 game wins is marked the winner."
        actions={row && (
          <>
            <Button onClick={() => copyLink('notes')}>{copied === 'notes' ? 'Link copied!' : 'Copy caster notes link'}</Button>
            <Button onClick={() => copyLink('control')}>{copied === 'control' ? 'Link copied!' : 'Copy player controller link'}</Button>
            <Button variant="primary" onClick={() => copyLink('overlay')}>{copied === 'overlay' ? 'Link copied!' : 'Copy OBS overlay link'}</Button>
          </>
        )}
      />

      {error && <div className="mb-6 rounded border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {row && <ConnectedSurfaces present={present} />}

      {tables && tables.length === 0 && (
        <Card className="p-5 mb-6">
          <p className="text-sm text-gray-500 mb-3">No tables yet. Each table is one feature match with its own OBS and controller links.</p>
          <Button variant="primary" onClick={addTable}>Create your first table</Button>
        </Card>
      )}

      {tables && tables.length > 0 && (
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <Labeled label="Table">
            <Select value={row?.id ?? ''} onChange={e => setTableId(e.target.value)}>
              {tables.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Labeled>
          {row && (
            <Labeled label="Name">
              <Input value={row.name} onChange={e => setField('name', e.target.value)} />
            </Labeled>
          )}
          <Button size="sm" onClick={addTable}>New table</Button>
          {row && <Button size="sm" variant="danger" onClick={removeTable}>Delete table</Button>}
          {row && (
            <ToggleGroup label="Overlay mode" className="ml-auto flex items-center gap-2" value={row.mode} options={[['live', 'Live'], ['break', 'Break']]} onChange={v => setField('mode', v)} />
          )}
        </div>
      )}

      {row && (
      <div className="grid gap-6 lg:grid-cols-2">
        <EventCard row={row} rph={rph} send={send} setField={setField} write={save} onPickPairing={() => setPicker(true)} onError={setError} />
        <TimerCard state={state} now={now} rph={rph} write={save} />
        <BreakScreenCard row={row} setField={setField} />
        <PlayerCardCard row={row} names={state.players.map(p => p.name)} write={save} />
        <MetagameCard
          row={row} room={room} canImport={Boolean(cards?.length)} onImport={importDecklists} onForgetRoom={() => keepRoom(null)}
          bookmarkletCopied={copied === 'bookmarklet'} onCopy={copyText} playersPlaceholder={rphStructure?.startingPlayerCount ?? ''}
          setField={setField} write={save}
        />
        <MatchupsCard row={row} setField={setField} write={save} />
        <StandingsCard row={row} setField={setField} write={save} />

        <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            Hotkeys: left player <Kbd>Q</Kbd>/<Kbd>A</Kbd> lore, <Kbd>W</Kbd>/<Kbd>S</Kbd> game wins · right player <Kbd>I</Kbd>/<Kbd>K</Kbd> lore, <Kbd>O</Kbd>/<Kbd>L</Kbd> game wins · <Kbd>B</Kbd> Live / Break · <Kbd>1</Kbd>/<Kbd>2</Kbd> show that player's deck · <Kbd>3</Kbd> player card · <Kbd>4</Kbd> metagame · <Kbd>5</Kbd> matchups · <Kbd>6</Kbd> standings · <Kbd>N</Kbd> next game (lore to 0) · <Kbd>X</Kbd> takes the featured cards off. Click outside any field first.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => resetLore(row.id, row.controller_key).then(() => setSaved(true)).catch(failure(setError, row.id, 'next_game_failed'))}>Next game: lore to 0</Button>
            <Button size="sm" onClick={() => save(swapSidesPatch(row))}>Swap sides</Button>
            <Button size="sm" variant="danger" onClick={() => { if (window.confirm('Clear both players, their decklists and the player card? The event, logos, theme, timer, linked event, round and note stay.')) save(clearTablePatch()) }}>Clear table</Button>
          </div>
        </div>

        {state.players.map((player, i) => (
          <PlayerEditor key={i + 1} row={row} player={player} side={i + 1} cardIndex={cardIndex} now={now} write={save} adjust={(field, delta) => adjust(i + 1, field, delta)} />
        ))}
      </div>
      )}

      {picker && row && rphStructure && (
        <StreamPairingPicker tableId={row.id} eventId={rphEventId} structure={rphStructure} onStream={[row.p1_name, row.p2_name]} onSend={sendPairing} onClose={() => setPicker(false)} />
      )}

      {links && (
        <div className="mt-6 text-sm text-gray-500 space-y-1">
          <p>Overlay link: <code className="text-xs break-all">{links.overlay}</code></p>
          <p>Player controller link: <code className="text-xs break-all">{links.control}</code></p>
          <p>Caster notes link: <code className="text-xs break-all">{links.notes}</code></p>
        </div>
      )}
    </div>
  )
}
