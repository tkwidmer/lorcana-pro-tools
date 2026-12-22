import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchArchiveEvent, fetchArchiveEventMatches, uploadEventInkPairs, setEventBestOfPrizing, setStandingDisqualified, SHOW_DISQUALIFICATIONS } from '../lib/tournamentHistoryApi'
import { useSupporter } from '../hooks/useSupporter'
import { toBracketMatch, formatEventDate, archiveInkData } from '../lib/resultsArchive'
import { EliminationBracket } from '../components/EliminationBracket'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Field'
import { Tabs, Tab } from '../components/ui/Tabs'
import { TeamLogo } from '../components/TeamLogo'
import { ordinal } from '../lib/resultsArchive'
import { InkIcons } from '../components/InkIcons'
import { InkMetaTab, InkMatrixTab, BestOfTab, ConversionTable, Top32Toggle } from '../components/InkPairStats'
import { ArchiveFootnote, ArchiveLoading, ArchiveError } from '../components/ResultsArchive'

// Team Tracker teams with a member in this event (who was on the team that
// day), by best placing member. A row opens to its members.
function TeamsTab({ teams }) {
  const [open, setOpen] = useState(null)
  return (
    <Card className="p-4">
      <p className="text-sm text-gray-500 mb-3">
        <Link to="/teams" className="text-forge-ink hover:underline">Team Tracker</Link> teams with a player in this event, by their
        best finish. Tap a team to see its players.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm max-sm:[&_:is(th,td)]:pr-2">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
              <th className="py-2 pr-4 w-10">#</th>
              <th className="py-2 pr-4">Team</th>
              <th className="py-2 pr-4">Best finish</th>
              <th className="py-2 pr-4 text-right">Record</th>
              <th className="py-2 text-right">Players</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((t, i) => (
              <Fragment key={t.slug}>
                <tr
                  onClick={() => setOpen(open === t.slug ? null : t.slug)}
                  className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                >
                  <td className="py-1.5 pr-4 text-gray-500 tabular-nums">{i + 1}</td>
                  <td className="py-1.5 pr-4">
                    <span className="inline-flex items-center gap-2 font-medium text-gray-900">
                      <TeamLogo name={t.name} logoUrl={t.logoUrl} size="h-6 w-6" className="text-xs" />
                      {t.name}
                    </span>
                  </td>
                  <td className="py-1.5 pr-4">
                    {t.bestRank != null ? (
                      <>
                        <span className="tabular-nums font-medium">{ordinal(t.bestRank)}</span>
                        <span className="text-gray-500"> · {t.bestPlayer.playerName}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">{t.wins}-{t.losses}-{t.draws}</td>
                  <td className="py-1.5 text-right tabular-nums">{t.members.length}</td>
                </tr>
                {open === t.slug && (
                  <tr className="border-b border-gray-100 bg-gray-50">
                    <td />
                    <td colSpan={4} className="py-2 pr-4">
                      <table className="w-full text-sm max-sm:[&_:is(th,td)]:pr-2">
                        <tbody>
                          {t.members.map((m) => (
                            <tr key={m.playerId}>
                              <td className="py-1 pr-4 w-14 text-right tabular-nums text-gray-500">{m.rank ?? '—'}</td>
                              <td className="py-1 pr-4">
                                <Link to={`/results/players/${m.playerId}`} className="hover:underline">{m.playerName}</Link>
                              </td>
                              <td className="py-1 pr-4 tabular-nums">{m.record ?? '—'}</td>
                              <td className="py-1">{m.madeTopCut && <Badge>Top cut</Badge>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <Link to={`/teams/${t.slug}`} className="inline-block mt-2 text-xs text-forge-ink hover:underline">Team page →</Link>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function eventSummaryLine(event) {
  return [
    event.eventDate && formatEventDate(event.eventDate),
    event.storeName,
    event.gameplayFormat,
    event.startingPlayerCount != null && `${event.startingPlayerCount} players`,
    event.totalSwissRounds > 0 && `${event.totalSwissRounds} Swiss rounds`,
    event.topCutSize && `Top ${event.topCutSize}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// Admin only: upload an inkdecks.com decklist export (JSON array of decks
// with author and inks) to set this event's ink pairs. The server matches
// authors to players by exact name and reports the ones it could not place.
function InkPairUpload({ eventId, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const decks = JSON.parse(await file.text())
      if (!Array.isArray(decks)) throw new Error('Expected a JSON array of decks')
      const r = await uploadEventInkPairs(eventId, decks)
      setResult(r)
      onSaved(r.updates)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const skipped = result && [
    ['Not in standings', result.unmatched],
    ['Name on several players, or decks disagree', result.ambiguous],
    ['No author or valid ink pair', result.invalid],
  ].filter(([, names]) => names.length > 0)

  return (
    <Card title="Ink pairs (admin)" className="p-4 mt-6">
      <p className="text-sm text-gray-500 mb-3">
        Upload an inkdecks.com decklist export (JSON). Each deck's author is matched to a player by exact name.
      </p>
      <input
        type="file"
        accept=".json,application/json"
        onChange={handleFile}
        disabled={busy}
        aria-label="Decklist export JSON"
        className="text-sm"
      />
      {busy && <p className="text-sm text-gray-500 mt-3">Saving…</p>}
      {error && <p className="text-sm text-red-700 mt-3">{error}</p>}
      {result && (
        <div className="text-sm mt-3 space-y-1">
          <p className="font-medium text-gray-900">
            Set {result.updates.length} {result.updates.length === 1 ? 'ink pair' : 'ink pairs'}.
          </p>
          {skipped.map(([label, names]) => (
            <p key={label} className="text-gray-600">
              <span className="font-medium">{label} ({names.length}):</span> {names.join(', ')}
            </p>
          ))}
        </div>
      )}
    </Card>
  )
}

function BestOfPrizingToggle({ eventId, on, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function toggle(e) {
    setBusy(true)
    setError(null)
    try {
      onSaved((await setEventBestOfPrizing(eventId, e.target.checked)).bestOfPrizing)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Best Of prizing (admin)" className="p-4 mt-6">
      <label className="inline-flex items-center gap-2 text-sm text-gray-900">
        <input type="checkbox" checked={on} onChange={toggle} disabled={busy} />
        This event paid Best Of prizing
      </label>
      <p className="text-sm text-gray-500 mt-2">
        The best-ranked player on each two-ink pair is credited with a Best Of on their player page.
      </p>
      {error && <p className="text-sm text-red-700 mt-3">{error}</p>}
    </Card>
  )
}

const INK_TABS = [['meta', 'Metagame'], ['matrix', 'Matchups'], ['conversion', 'Conversion'], ['bestof', 'Best Of']]

// Tournament Lookup's ink-pair tabs over the archive. `matches` is null while
// the event's matches load, an Error if they failed.
function InkTabs({ tab, event, standings, matches, bracket }) {
  const ink = useMemo(
    () => Array.isArray(matches) && archiveInkData({ event, standings, matches, eliminationPhaseNames: [...new Set(bracket.map((m) => m.phaseName))] }),
    [event, standings, matches, bracket],
  )
  const [showTop32, setShowTop32] = useState(false)
  if (matches instanceof Error) return <p className="text-sm text-red-700">Could not load this event's matches.</p>
  if (!ink) return <ArchiveLoading label="Loading matches…" />
  const cuts = ink.stages.filter((s) => !s.optional)
  if (tab === 'conversion') {
    const hasTop32 = ink.stages.some((s) => s.optional)
    return (
      <div className="space-y-2">
        {hasTop32 && <Top32Toggle checked={showTop32} onChange={setShowTop32} />}
        <ConversionTable
          allMatches={ink.allMatches}
          structure={ink.structure}
          stages={showTop32 ? ink.stages : cuts}
          cutNote={`Day 2 is the players who played in the second Swiss phase;${hasTop32 && showTop32 ?  ` Top 32 is the top 32${event.tiedLine === 32 ? ' and anyone tied on its match points' : ''} after the last Swiss round;` : ''} the top cut is the players who made the bracket.`}
        />
      </div>
    )
  }
  if (tab === 'meta') return <InkMetaTab allMatches={ink.allMatches} structure={ink.structure} standings={ink.standings} stages={cuts.length ? cuts : null} />
  if (tab === 'matrix') return <InkMatrixTab allMatches={ink.allMatches} structure={ink.structure} standings={ink.standings} />
  return <BestOfTab standings={ink.standings} inksById={ink.inksById} allMatches={ink.allMatches} structure={ink.structure} standingsLabel="Final standings" />
}

// Keyed on the id so navigating between events starts from fresh state.
export function ResultsEventPage() {
  const { eventId } = useParams()
  return <EventView key={eventId} eventId={eventId} />
}

function EventView({ eventId }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('standings')
  const [filter, setFilter] = useState('')
  const { isAdmin } = useSupporter()
  const [dqError, setDqError] = useState(null)
  // Every match of the event, loaded once, the first time an ink tab opens.
  const [matches, setMatches] = useState(null)
  const inkTab = INK_TABS.some(([key]) => key === tab)
  useEffect(() => {
    if (!inkTab || matches) return
    fetchArchiveEventMatches(eventId).then((r) => setMatches(r.matches)).catch(setMatches)
  }, [inkTab, matches, eventId])

  useEffect(() => {
    fetchArchiveEvent(eventId).then(setData).catch(setError)
  }, [eventId])

  const standings = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const rows = data?.standings ?? []
    return q ? rows.filter((s) => (s.playerName ?? '').toLowerCase().includes(q)) : rows
  }, [data, filter])

  if (error) return <ArchiveError error={error} notFoundLabel="Event not found" failedLabel="Could not load this event" />
  if (!data) {
    return (
      <div className="w-full px-6 py-8">
        <ArchiveLoading />
      </div>
    )
  }

  const { event, bracket } = data
  // The event read is edge-cached, so show saved pairs from the upload's own response.
  const applyInks = (updates) => {
    const byId = new Map(updates.map((u) => [u.playerId, u.inks]))
    setData((d) => ({ ...d, standings: d.standings.map((s) => (byId.has(s.playerId) ? { ...s, inks: byId.get(s.playerId) } : s)) }))
  }
  // Admin: mark or unmark a disqualification; shown from the save's own response, like inks.
  const toggleDisqualified = async (s) => {
    setDqError(null)
    try {
      const { disqualified } = await setStandingDisqualified(eventId, s.playerId, !s.disqualified)
      setData((d) => ({ ...d, standings: d.standings.map((row) => (row.playerId === s.playerId ? { ...row, disqualified } : row)) }))
    } catch (err) {
      setDqError(err.message)
    }
  }
  const hasBracket = bracket.length > 0
  // Inks are unknown (null) until a source fills them; hide the column until one does.
  const hasInks = data.standings.some((s) => s.inks)
  const hasCut = data.standings.some((s) => s.madeDayTwo || s.madeTopCut)
  const teams = data.teams ?? []

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title={event.eventName}
        description={eventSummaryLine(event)}
        actions={
          event.eventUrl && (
            <Button variant="quiet" href={event.eventUrl} target="_blank" rel="noopener noreferrer">
              View on Play Hub
            </Button>
          )
        }
      />
      <Link to="/results" className="text-sm text-gray-500 hover:underline">← All results</Link>

      <Tabs className="mt-4 mb-4">
        <Tab active={tab === 'standings'} onClick={() => setTab('standings')}>Standings</Tab>
        {hasBracket && <Tab active={tab === 'bracket'} onClick={() => setTab('bracket')}>Bracket</Tab>}
        {hasInks && INK_TABS.filter(([key]) => key !== 'conversion' || hasCut).map(([key, label]) => (
          <Tab key={key} active={tab === key} onClick={() => setTab(key)}>{label}</Tab>
        ))}
        {teams.length > 0 && (
          <Tab active={tab === 'teams'} onClick={() => setTab('teams')}>
            Teams <span className="text-xs text-gray-400 font-sans normal-case tracking-normal">({teams.length})</span>
          </Tab>
        )}
      </Tabs>

      {tab === 'bracket' && hasBracket ? (
        <Card className="p-4">
          <EliminationBracket allMatches={bracket.map(toBracketMatch)} phaseNames={[...new Set(bracket.map((m) => m.phaseName))]} />
        </Card>
      ) : hasInks && inkTab ? (
        <InkTabs tab={tab} event={event} standings={data.standings} matches={matches} bracket={bracket} />
      ) : tab === 'teams' && teams.length > 0 ? (
        <TeamsTab teams={teams} />
      ) : (
        <Card className="p-4">
          <div className="max-w-xs mb-4">
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by name…"
              aria-label="Filter standings by name"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm max-sm:[&_:is(th,td)]:pr-2">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 text-right">Rank</th>
                  <th className="py-2 pr-4">Player</th>
                  {hasInks && <th className="py-2 pr-4">Inks</th>}
                  <th className="py-2 pr-4">Record</th>
                  <th className="py-2 pr-4 text-right">Points</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {standings.map((s) => (
                  <tr key={s.playerId} className="border-b border-gray-100">
                    <td className="py-1.5 pr-4 text-right tabular-nums text-gray-500">{s.rank ?? '—'}</td>
                    <td className="py-1.5 pr-4 wrap-anywhere">
                      <Link to={`/results/players/${s.playerId}`} className="font-medium text-gray-900 hover:underline">
                        {s.playerName}
                      </Link>
                    </td>
                    {hasInks && (
                      <td className="py-1.5 pr-4">
                        <InkIcons colors={s.inks ?? []} size={16} emptyFallback={<span className="text-gray-400">—</span>} />
                      </td>
                    )}
                    <td className="py-1.5 pr-4 tabular-nums whitespace-nowrap">{s.record ?? '—'}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{s.matchPoints ?? '—'}</td>
                    <td className="py-1.5 space-x-1 whitespace-nowrap">
                      {s.madeTopCut && <Badge>Top cut</Badge>}
                      {SHOW_DISQUALIFICATIONS && s.disqualified && <Badge tone="alert">Disqualified</Badge>}
                      {isAdmin && (
                        <button type="button" onClick={() => toggleDisqualified(s)} className="text-xs text-gray-400 hover:text-gray-900 hover:underline">
                          {s.disqualified ? 'Clear DQ' : 'Mark DQ'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {dqError && <p className="text-sm text-red-700 py-2">{dqError}</p>}
          {standings.length === 0 && <p className="text-sm text-gray-500 py-4">No players match.</p>}
        </Card>
      )}
      {isAdmin && (
        <BestOfPrizingToggle
          eventId={eventId}
          on={event.bestOfPrizing}
          onSaved={(on) => setData((d) => ({ ...d, event: { ...d.event, bestOfPrizing: on } }))}
        />
      )}
      {isAdmin && <InkPairUpload eventId={eventId} onSaved={applyInks} />}
      <ArchiveFootnote />
    </div>
  )
}
