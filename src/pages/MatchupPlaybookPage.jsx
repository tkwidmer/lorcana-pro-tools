import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { getToken, subscribeTokens, fetchAllMatchHistory, fetchStats, fetchPersonalStats } from '../lib/duelsApi'
import { getAllGamelogs } from '../lib/gamelogHistory'
import { useCards } from '../hooks/useCards'
import { buildCardIdToCard } from '../lib/cardIdResolver'
import { cardLinkIndex } from '../lib/cardPrintings'
import { deckFingerprint } from '../lib/deckFingerprint'
import {
  constructedDecks, countsFromDecklist, assignArchetype, archetypeVsColorPairs, colorPairField, defaultQueueFor, pairLabel,
} from '../lib/deckDoctor'
import { buildPlaybook, noteKey, NOTE_MAX } from '../lib/matchupPlaybook'
import { loadNotes, saveNote } from '../lib/matchupPlaybookStore'
import { useAuth } from '../hooks/useAuth'
import { matchupKey } from '../lib/inkColors'
import { winrateTextColor } from '../lib/statColors'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Select, Textarea } from '../components/ui/Field'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { InkIcons } from '../components/InkIcons'
import { CardLink } from '../components/CardLink'
import { useToolUsed } from '../hooks/useToolUsed'

const QUEUES = [
  { id: 'core-bo1', name: 'Core BO1' }, { id: 'core-bo3', name: 'Core BO3' },
  { id: 'infinity-bo1', name: 'Infinity BO1' }, { id: 'infinity-bo3', name: 'Infinity BO3' },
]
// { deckKey }: the deck last looked at. Notes live in Supabase.
const STORE_KEY = 'lorcana_matchup_playbook'
const DECK_NAMES_KEY = 'lorcana_deck_names'

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}

const pct = (n) => `${Math.round(n)}%`
const wl = (r) => `${r.wins}-${r.games - r.wins}`
const keptSent = (r) => (r.wins + r.losses > 0 ? `${r.wins}-${r.losses}` : '—')

function Stat({ label, children }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-gray-500">{label}</div>
      {children}
    </div>
  )
}

function Heading({ children }) {
  return <h3 className="font-display uppercase tracking-wide text-sm text-gray-900 mb-1">{children}</h3>
}

function KeyCardRows({ title, rows, cardHref }) {
  if (rows.length === 0) return null
  return (
    <>
      <tr><td colSpan={4} className="pt-2 text-xs uppercase tracking-wider text-gray-500">{title}</td></tr>
      {rows.map((c) => (
        <tr key={c.name} className={c.lowSample ? 'text-gray-400' : 'text-gray-900'}>
          <td className="py-0.5 pr-3"><CardLink name={c.name} href={cardHref(c.name)} /></td>
          <td className="py-0.5 pr-3 text-right tabular-nums">{c.war > 0 ? '+' : ''}{c.war.toFixed(1)}</td>
          <td className="py-0.5 pr-3 text-right tabular-nums">{keptSent(c.kept)}</td>
          <td className="py-0.5 text-right tabular-nums">{keptSent(c.sent)}</td>
        </tr>
      ))}
    </>
  )
}

function Sheet({ sheet, mirror, note, noteReady, onNote, onNoteDone, cardHref }) {
  const { record, cards } = sheet
  const label = pairLabel(sheet.oppColors)
  return (
    <Card className="p-4 break-inside-avoid">
      <div className="flex items-center gap-3 mb-4">
        <InkIcons colors={sheet.oppColors} pair size={36} />
        <div className="min-w-0">
          <h2 className="font-display text-lg uppercase tracking-wide text-gray-900 leading-tight">vs {label}</h2>
          <p className="text-xs text-gray-500">{sheet.share.toFixed(1)}% of the field</p>
        </div>
        {record && sheet.thin && <Badge tone="neutral" className="ml-auto">Small sample</Badge>}
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <Stat label="Field">
          {sheet.publicWinRate == null ? <div className="text-sm text-gray-400">{mirror ? 'Mirror' : 'No data'}</div> : (
            <>
              <div className={`text-2xl tabular-nums ${winrateTextColor(sheet.publicWinRate)}`}>{pct(sheet.publicWinRate)}</div>
              <div className="text-xs text-gray-500">{sheet.publicGames?.toLocaleString()} games</div>
            </>
          )}
        </Stat>
        <Stat label="You">
          {!record ? <div className="text-sm text-gray-400">No games yet</div> : (
            <>
              <div className={`text-2xl tabular-nums ${sheet.thin ? 'text-gray-400' : winrateTextColor(sheet.estimate)}`}>{pct(sheet.estimate)}</div>
              <div className="text-xs text-gray-500">{wl(record)} · range {pct(sheet.range[0])}–{pct(sheet.range[1])}</div>
            </>
          )}
        </Stat>
        <Stat label="Play / draw">
          {!record ? <div className="text-sm text-gray-400">—</div> : (
            <div className="text-sm text-gray-900 tabular-nums leading-snug mt-1">
              <div>Play {record.play.games ? wl(record.play) : '—'}</div>
              <div>Draw {record.draw.games ? wl(record.draw) : '—'}</div>
            </div>
          )}
        </Stat>
      </div>

      <div className="mb-4">
        <Heading>Their threats</Heading>
        {sheet.archetypes.length === 0 && <p className="text-sm text-gray-500">duels.ink lists no {label} archetype in this queue.</p>}
        {sheet.archetypes.map((a) => (
          <p key={a.key} className="text-sm text-gray-700 mb-1">
            <span className="text-gray-900 font-semibold">{a.name}</span>
            <span className="text-gray-500"> · {a.share.toFixed(1)}% of the field</span>
            {a.threats.length > 0 && <br />}
            {a.threats.map((t, i) => (
              <span key={t.cardId}>{i > 0 && ', '}<CardLink name={t.name} href={cardHref(t.name)} /></span>
            ))}
          </p>
        ))}
      </div>

      <div className="mb-4">
        <Heading>Your key cards</Heading>
        {cards.best.length + cards.worst.length === 0 ? (
          <p className="text-sm text-gray-500 no-print">
            {cards.games === 0
              ? <>No imported games against {label}. Import this deck's gamelogs in <Link to="/analytics" className="underline">Analytics</Link>.</>
              : `${cards.games} imported ${cards.games === 1 ? 'game' : 'games'} against ${label}: not enough with and without each card to compare yet.`}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-gray-500 border-b border-gray-200">
                <th className="py-1 pr-3 text-left font-semibold">{cards.games} imported {cards.games === 1 ? 'game' : 'games'}</th>
                <th className="py-1 pr-3 text-right font-semibold">WAR</th>
                <th className="py-1 pr-3 text-right font-semibold">Kept</th>
                <th className="py-1 text-right font-semibold">Sent</th>
              </tr>
            </thead>
            <tbody>
              <KeyCardRows title="Winning with" rows={cards.best} cardHref={cardHref} />
              <KeyCardRows title="Losing with" rows={cards.worst} cardHref={cardHref} />
            </tbody>
          </table>
        )}
      </div>

      <label className="block">
        <Heading>Your game plan</Heading>
        <Textarea
          rows={3}
          className="w-full"
          placeholder="Race or fight? What to hold removal for, what to mulligan for."
          maxLength={NOTE_MAX}
          disabled={!noteReady}
          value={note}
          onChange={(e) => onNote(e.target.value)}
          onBlur={(e) => onNoteDone(e.target.value)}
        />
      </label>
    </Card>
  )
}

export function MatchupPlaybookPage() {
  // Tokens load from Supabase after sign-in, possibly after first render.
  const hasToken = !!useSyncExternalStore(subscribeTokens, getToken)
  const { user } = useAuth()
  const [store, setStore] = useState(() => ({ deckKey: readJson(STORE_KEY, {}).deckKey ?? null }))
  // notes: what the fields show. saved: what Supabase holds, so a blur with no edit writes nothing.
  const [notes, setNotes] = useState({})
  const [saved, setSaved] = useState(null)
  const [notesError, setNotesError] = useState(null)
  const [queueOverride, setQueueOverride] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const [games, setGames] = useState(null)
  const [gamesError, setGamesError] = useState(null)
  const [statsState, setStatsState] = useState({ queue: null, data: null, error: null })
  const [gamelogs, setGamelogs] = useState([])
  const [deckVersionsByDeckId, setDeckVersionsByDeckId] = useState({})
  const { cards } = useCards()

  const save = (next) => {
    setStore(next)
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)) } catch { /* private mode */ }
  }

  useEffect(() => {
    if (!user) return
    loadNotes().then((loaded) => { setSaved(loaded); setNotes(loaded) }).catch((err) => setNotesError(`Could not load your game plans: ${err.message}`))
  }, [user])

  // ponytail: saved when the field loses focus; closing the tab mid-edit drops that edit. Debounce on change if that bites.
  const saveNoteFor = (deckKey, oppKey, text) => {
    const key = noteKey(deckKey, oppKey)
    if (text.trim() === (saved[key] ?? '')) return
    saveNote(user.id, deckKey, oppKey, text)
      .then(({ note }) => { setNotesError(null); setSaved((prev) => ({ ...prev, [key]: note })) })
      .catch((err) => setNotesError(`Your game plan was not saved: ${err.message}`))
  }

  useEffect(() => {
    if (!hasToken) return
    fetchAllMatchHistory().then(setGames).catch((err) => { setGames([]); setGamesError(err.message) })
    getAllGamelogs().then(setGamelogs).catch(() => {})
  }, [hasToken])

  const cardById = useMemo(() => buildCardIdToCard(cards), [cards])
  const nameOf = useMemo(() => (id) => cardById[id]?.fullName ?? cardById[id]?.name ?? id, [cardById])
  const cardHref = useMemo(() => {
    const index = cardLinkIndex(cards)
    return (name) => index.get(name) ?? null
  }, [cards])

  const decks = useMemo(() => constructedDecks(games ?? [], readJson(DECK_NAMES_KEY, {})), [games])
  const deck = decks.find((d) => d.key === store.deckKey) ?? decks[0] ?? null
  const deckGames = useMemo(
    () => (deck ? games.filter((g) => (g.your_deck_id ?? deckFingerprint(g.your_decklist)) === deck.key) : []),
    [games, deck],
  )

  const queue = queueOverride ?? defaultQueueFor(deck?.queueName)
  useEffect(() => {
    let cancelled = false
    fetchStats({ queue, period: 'all_time' })
      .then((data) => { if (!cancelled) setStatsState({ queue, data, error: null }) })
      .catch((err) => { if (!cancelled) setStatsState({ queue, data: null, error: err.message }) })
    return () => { cancelled = true }
  }, [queue])
  const stats = statsState.queue === queue ? statsState.data : null
  const statsError = statsState.queue === queue ? statsState.error : null

  const deckId = deck?.deckId ?? null
  useEffect(() => {
    if (!deckId || deckVersionsByDeckId[deckId]) return
    fetchPersonalStats({ deckId })
      .then((data) => setDeckVersionsByDeckId((prev) => ({ ...prev, [deckId]: data.deckVersions ?? [] })))
      .catch(() => setDeckVersionsByDeckId((prev) => ({ ...prev, [deckId]: [] })))
  }, [deckId, deckVersionsByDeckId])

  // The field's side of each matchup, as Deck Doctor reads it: the deck's own
  // archetype when its list matches one, else its ink pair.
  const archetype = useMemo(
    () => (deck ? assignArchetype(stats, deck.colors, countsFromDecklist(deck.latestDecklist)) : null),
    [stats, deck],
  )
  const sheets = useMemo(() => {
    if (!deck || !stats) return []
    return buildPlaybook({
      stats,
      field: archetype ? archetypeVsColorPairs(stats, archetype.key) : colorPairField(stats, deck.colors),
      deckGames,
      gamelogs: deckId ? gamelogs.filter((g) => g.deck_id === deckId) : [],
      deckVersions: deckVersionsByDeckId[deckId] ?? null,
      resolveName: nameOf,
    })
  }, [deck, stats, archetype, deckGames, gamelogs, deckId, deckVersionsByDeckId, nameOf])
  const shown = showAll ? sheets : sheets.filter((s) => s.common)
  useToolUsed('/matchup-playbook', 'deck_loaded', sheets.length > 0)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Matchup Playbook"
        description="One sheet per matchup for the two minutes before a round: the field's win rate, your own, their key cards, your cards that win and lose it, and your game plan."
      />

      {!hasToken && (
        <Card className="p-4 mb-6" title="Connect duels.ink">
          <p className="text-sm text-gray-600">
            Your decks and results come from your duels.ink match history. Add your API token in{' '}
            <Link to="/settings" className="underline">Settings</Link>.
          </p>
        </Card>
      )}
      {hasToken && games == null && <p className="text-sm text-gray-500 mb-6">Loading your match history…</p>}
      {gamesError && <p className="text-sm text-red-700 mb-6">Couldn't load match history: {gamesError}</p>}
      {notesError && <p role="alert" className="text-sm text-red-700 mb-6">{notesError}</p>}
      {hasToken && games != null && !gamesError && decks.length === 0 && (
        <p className="text-sm text-gray-600 mb-6">No ranked games with a constructed deck yet.</p>
      )}

      {deck && (
        <Card className="p-4 mb-6 no-print">
          <div className="flex flex-wrap items-end gap-4">
            <label className="text-sm text-gray-600 min-w-0 w-full sm:w-auto sm:flex-1">
              <span className="block mb-1">Deck</span>
              <Select value={deck.key} onChange={(e) => { setQueueOverride(null); save({ ...store, deckKey: e.target.value }) }} className="w-full max-w-xl">
                {decks.map((d) => (
                  <option key={d.key} value={d.key}>{`${d.name} · ${d.queueName ?? ''} · ${d.wins}-${d.losses}`}</option>
                ))}
              </Select>
            </label>
            <label className="text-sm text-gray-600">
              <span className="block mb-1">Field queue</span>
              <Select value={queue} onChange={(e) => setQueueOverride(e.target.value)}>
                {QUEUES.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
              </Select>
            </label>
            <label className="text-sm text-gray-600 flex items-center gap-2 py-2">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
              Every ink pair
            </label>
            <Button variant="quiet" onClick={() => window.print()}>Print</Button>
          </div>
        </Card>
      )}

      {deck && !stats && !statsError && <p className="text-sm text-gray-500 mb-6">Loading field data…</p>}
      {statsError && <p className="text-sm text-red-700 mb-6">Couldn't load duels.ink meta stats: {statsError}</p>}

      {deck && stats && (
        <>
          <p className="text-sm text-gray-600 mb-4">
            <span className="text-gray-900 font-semibold">{deck.name}</span>
            {' · '}field win rates are {archetype ? `${archetype.name}'s` : `${pairLabel(deck.colors)}'s`} against each ink pair
          </p>
          <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {shown.map((s) => (
              <Sheet
                key={s.oppKey}
                sheet={s}
                mirror={s.oppKey === matchupKey(deck.colors)}
                cardHref={cardHref}
                note={notes[noteKey(deck.key, s.oppKey)] ?? ''}
                onNote={(text) => setNotes((prev) => ({ ...prev, [noteKey(deck.key, s.oppKey)]: text }))}
                noteReady={saved != null}
                onNoteDone={(text) => saveNoteFor(deck.key, s.oppKey, text)}
              />
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-8">
            Field: duels.ink's public meta stats for {stats.meta?.queue?.name ?? queue}, current set. You: your record with this deck,
            pulled toward the field's rate as if it were 10 more games, with the 95% range of the record alone; under 5 games it is
            greyed. Their threats: the cards that lift each archetype's win rate most. Your key cards: wins above replacement from
            your imported gamelogs in this matchup, with your record when the card was kept in the opening hand and when it was sent
            back; greyed under 5 games with or without the card. Sheets cover ink pairs over 3% of the field or that you have played
            5 times. Game plans are saved to your account.
          </p>
        </>
      )}
    </div>
  )
}
