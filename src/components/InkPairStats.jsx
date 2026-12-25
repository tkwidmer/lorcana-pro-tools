import { Fragment, useEffect, useMemo, useState } from 'react'
import { renderMetaShareImage, renderMatchupShareImage, renderBestOfShareImage, renderConversionShareImage, shareFilename } from '../lib/tournamentLookupShareImage'
import { ShareDownloadLink } from './ShareDownloadLink'
import { InkIcons } from './InkIcons'
import { inkPairMeta, ratingAdjustedPairs, inkPairMatrix, winRate, bestOfRows, bestRankByPair, playerInks, cutQualifiers, conversionFunnel } from '../lib/tournamentInks'
import { fetchAllStandings } from '../lib/tournamentApi'
import { ordinal } from '../lib/resultsArchive'
import { winrateCellColor, winrateTextColor } from '../lib/statColors'

const pct = (v) => (v == null ? '—' : `${v.toFixed(1)}%`)
const record = ({ wins, losses, draws }) => `${wins}-${losses}${draws ? `-${draws}` : ''}`
// Lift: a pair's conversion over the field's (1.25× = 25% better).
const liftText = (lift) => (lift == null ? '—' : `${lift.toFixed(2)}×`)
const liftColor = (lift) => (lift == null ? 'text-gray-400' : lift >= 1.1 ? 'text-green-700 font-semibold' : lift <= 0.9 ? 'text-red-600' : 'text-gray-700')

// Conversion through each of the event's cuts that has been decided (a DLC's
// Day 2 at 18 points, then its Top 8), from the standings of the round that
// decided it.
// The event's decided cuts, each as { label, ids } (the players who made it),
// from the standings of the round that decided it. Fetched once per set of
// deciding rounds, so live refreshes don't refetch. `stages` is null while
// loading or before any cut is decided. Optional cuts (Top 32) only with
// `withOptional`.
function useCutStages(structure, withOptional = false) {
  const cuts = useMemo(() => structure?.cuts.filter((c) => c.fromRoundId && (withOptional || !c.optional)) ?? [], [structure, withOptional])
  const roundIds = cuts.map((c) => c.fromRoundId).join(',')
  const eventId = structure?.eventId
  const [loaded, setLoaded] = useState({ roundIds: null, lists: null, error: null })
  useEffect(() => {
    if (!roundIds) return
    let cancelled = false
    // A DLC's Top 32 and Top 8 share a deciding round: fetch it once.
    const unique = [...new Set(roundIds.split(','))]
    Promise.all(unique.map((id) => fetchAllStandings(id, eventId)))
      .then((fetched) => {
        const byId = new Map(unique.map((id, i) => [id, fetched[i]]))
        if (!cancelled) setLoaded({ roundIds, lists: roundIds.split(',').map((id) => byId.get(id)), error: null })
      })
      .catch((err) => { if (!cancelled) setLoaded({ roundIds, lists: null, error: err.message }) })
    return () => { cancelled = true }
  }, [roundIds, eventId])
  const current = loaded.roundIds === roundIds
  const stages = useMemo(
    () => (current && loaded.lists ? cuts.map((c, i) => ({ label: c.label, ids: cutQualifiers(loaded.lists[i], c.cutoff) })) : null),
    [current, loaded, cuts],
  )
  return { cuts, stages, error: current ? loaded.error : null }
}

// Conversion through each of the event's cuts that has been decided (a DLC's
// Day 2 at 18 points, then its Top 8), from the standings of the round that
// decided it.
export function ConversionTab({ allMatches, structure }) {
  const [showTop32, setShowTop32] = useState(false)
  const { cuts, stages, error } = useCutStages(structure, showTop32)
  const top32Toggle = structure.cuts.some((c) => c.optional && c.fromRoundId) && <Top32Toggle checked={showTop32} onChange={setShowTop32} />
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!stages) return <div className="space-y-2">{top32Toggle}<p className="text-sm text-gray-500">Loading the standings that decided each cut…</p></div>
  const cutoffText = (c) => (c.cutoff.type === 'rank' ? `the top ${c.cutoff.value}${c.cutoff.ties ? ' and anyone tied on its match points' : ''}` : `${c.cutoff.value}+ match points`)
  return (
    <div className="space-y-2">
      {top32Toggle}
      <ConversionTable
        allMatches={allMatches}
        structure={structure}
        stages={stages}
        cutNote={`${cuts.map((c) => `${c.label} is ${cutoffText(c)}`).join('; ')}, read from the standings that decided it.`}
      />
    </div>
  )
}

export function Top32Toggle({ checked, onChange }) {
  return (
    <label className="flex items-center gap-2 text-sm text-gray-500">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Show Top 32 (Nationals qualification at a DLC)
    </label>
  )
}

// The funnel table and its share image. `stages` is [{ label, ids }];
// `cutNote` says how each cut was decided.
export function ConversionTable({ allMatches, structure, stages, cutNote }) {
  const funnel = useMemo(() => conversionFunnel(allMatches, stages), [stages, allMatches])
  const labels = stages.map((s) => s.label)
  return (
    <div className="space-y-2">
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 sm:min-w-[560px]">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 pt-2" colSpan={2} />
                {labels.map((label) => (
                  <th key={label} colSpan={3} className="px-4 pt-2 text-center text-gray-700 border-l border-gray-200">{label}</th>
                ))}
              </tr>
              <tr>
                <th className="text-left px-4 py-2">Ink pair</th>
                <th className="text-right px-4 py-2">Day 1</th>
                {labels.map((label) => (
                  <Fragment key={label}>
                    <th className="text-right px-4 py-2 border-l border-gray-200">Players</th>
                    <th className="text-right px-4 py-2" title="Players who made this cut / the pair's players at the stage before">Conv.</th>
                    <th className="text-right px-4 py-2" title="The pair's conversion over the whole field's">vs field</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {funnel.rows.map((r) => (
                <tr key={r.key} className="border-t border-gray-100">
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <InkIcons colors={r.inks} size={26} pair />
                      <span className="max-sm:hidden capitalize text-gray-900 font-medium">{r.inks.join(' / ')}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-gray-900">{r.players}</td>
                  {r.stages.map((st, k) => (
                    <Fragment key={labels[k]}>
                      <td className="px-4 py-2.5 text-right font-mono text-gray-900 border-l border-gray-100">{st.count}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-gray-600">{pct(st.conversion)}</td>
                      <td className={`px-4 py-2.5 text-right font-mono ${liftColor(st.lift)}`}>{liftText(st.lift)}</td>
                    </Fragment>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-gray-50 border-t border-gray-200 font-semibold">
              <tr>
                <td className="px-4 py-2 text-gray-700">Field</td>
                <td className="px-4 py-2 text-right font-mono text-gray-900">{funnel.field.players}</td>
                {funnel.field.stages.map((st, k) => (
                  <Fragment key={labels[k]}>
                    <td className="px-4 py-2 text-right font-mono text-gray-900 border-l border-gray-100">{st.count}</td>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">{pct(st.conversion)}</td>
                    <td className="px-4 py-2 text-right font-mono text-gray-700">1.00×</td>
                  </Fragment>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
          {cutNote} Conv. is the share of a pair's players at the stage before who made the cut; vs field is that over the field's rate, so 1.25× converted 25% better. Players with no submitted deck are left out. Small pairs swing hard: a pair of 10 moves 10 points per player.
        </p>
      </div>
      <ShareDownloadLink render={(video) => renderConversionShareImage({ funnel, labels, structure, video })} filename={shareFilename(structure, 'conversion')} />
    </div>
  )
}

function AdjustedCell({ stats }) {
  if (!stats) return <td className="px-4 py-2.5 text-right font-mono text-gray-400">—</td>
  return (
    <td className={`px-4 py-2.5 text-right font-mono whitespace-nowrap ${winrateTextColor(stats.adjusted)}`}
      title={`${stats.matches} matches between rated players: won ${pct(stats.actual)}, ratings predicted ${pct(stats.expected)}`}>
      {pct(stats.adjusted)} <span className="text-xs font-normal text-gray-500">({stats.matches})</span>
    </td>
  )
}

// The field by ink pair, from the players' submitted decks on Play Hub.
// `stages` overrides the cuts read live from Play Hub (the results archive
// passes the ones it recorded at import). `ratings` (the DLC hub: players'
// archive ratings from before the event) adds the rating-adjusted win rate.
export function InkMetaTab({ allMatches, structure, standings, stages: givenStages, ratings }) {
  const rows = useMemo(() => inkPairMeta(allMatches), [allMatches])
  const bestRank = useMemo(() => bestRankByPair(standings, playerInks(allMatches)), [standings, allMatches])
  const adjusted = useMemo(() => (ratings ? ratingAdjustedPairs(allMatches, ratings) : null), [allMatches, ratings])
  const players = rows.reduce((sum, r) => sum + r.players, 0)
  // The first decided cut (a DLC's Day 2): each pair's conversion, colored by
  // its lift over the field. The Conversion tab has the full funnel.
  const liveStages = useCutStages(structure).stages
  const stages = givenStages ?? liveStages
  const firstCut = useMemo(() => {
    if (!stages) return null
    const { rows: funnelRows, field } = conversionFunnel(allMatches, stages.slice(0, 1))
    return { label: stages[0].label, field: field.stages[0].conversion, byKey: new Map(funnelRows.map((r) => [r.key, r.stages[0]])) }
  }, [stages, allMatches])
  return (
    <div className="space-y-2">
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 sm:min-w-[480px]">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2">Ink pair</th>
                <th className="text-right px-4 py-2">Players</th>
                <th className="text-left px-4 py-2 sm:w-1/3">Share</th>
                <th className="text-right px-4 py-2" title="Matches against other pairs; mirrors excluded">Record</th>
                <th className="text-right px-4 py-2">Win %</th>
                {adjusted && <th className="text-right px-4 py-2" title="Win % with the players' own strength taken out; in brackets, the matches it rests on">Adj. win %</th>}
                {firstCut && <th className="text-right px-4 py-2" title={`Share of the pair's players who made ${firstCut.label}; the field converted ${pct(firstCut.field)}`}>{firstCut.label} %</th>}
                {standings && <th className="text-right px-4 py-2">Best rank</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-gray-100">
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <InkIcons colors={r.inks} size={26} pair />
                      <span className="max-sm:hidden capitalize text-gray-900 font-medium">{r.inks.join(' / ')}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-gray-900">{r.players}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="max-sm:hidden flex-1 h-2 bg-gray-100 rounded">
                        <div className="h-2 bg-forge rounded" style={{ width: `${r.share}%` }} />
                      </div>
                      <span className="text-xs font-mono text-gray-600 sm:w-12 text-right">{pct(r.share)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-gray-600 whitespace-nowrap">{record(r)}</td>
                  <td className={`px-4 py-2.5 text-right font-mono ${winrateTextColor(r.winRate)}`}>{pct(r.winRate)}</td>
                  {adjusted && <AdjustedCell stats={adjusted.get(r.key)} />}
                  {firstCut && (
                    <td className={`px-4 py-2.5 text-right font-mono ${liftColor(firstCut.byKey.get(r.key)?.lift)}`} title={`${firstCut.byKey.get(r.key)?.count ?? 0} of ${r.players} made ${firstCut.label}`}>
                      {pct(firstCut.byKey.get(r.key)?.conversion)} <span className="text-xs whitespace-nowrap">({liftText(firstCut.byKey.get(r.key)?.lift)})</span>
                    </td>
                  )}
                  {standings && <td className="px-4 py-2.5 text-right font-mono text-gray-700">{bestRank.has(r.key) ? `#${bestRank.get(r.key)}` : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
          {players} players with a submitted deck. Win % counts reported matches against other pairs (draws as half), mirrors excluded.
          {adjusted && " Adj. win % takes out how strong each pair's players are: 50% plus how far they ran ahead of what their ratings from before this event predicted, so above 50% the deck did better than its pilots alone would. It counts only matches where both players have an earlier event in our archive (the number in brackets), so it can rest on far fewer matches than Win %."}
          {firstCut && ` ${firstCut.label} % is the share of a pair's players who made ${firstCut.label} (field: ${pct(firstCut.field)}); in brackets, that over the field's rate, so (1.20×) converted 20% better than the field. The Conversion tab has every cut.`}
        </p>
      </div>
      <ShareDownloadLink render={(video) => renderMetaShareImage({ matches: allMatches, structure, standings, firstCut, video })} filename={shareFilename(structure, 'metagame')} />
    </div>
  )
}

// Row pair's win rate against each column pair.
export function InkMatrixTab({ allMatches, structure, standings }) {
  const pairs = useMemo(() => inkPairMeta(allMatches), [allMatches])
  const cells = useMemo(() => inkPairMatrix(allMatches), [allMatches])
  const bestRank = useMemo(() => bestRankByPair(standings, playerInks(allMatches)), [standings, allMatches])
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-gray-200 rounded-lg">
        <table className="text-xs border-separate border-spacing-0.5">
          <thead>
            <tr>
              <th className="sticky left-0 bg-paper px-2 py-1 text-left text-gray-500 font-normal">Deck</th>
              <th className="px-2 py-1 text-right text-gray-500 font-normal">Win %</th>
              <th className="max-sm:hidden px-2 py-1 text-right text-gray-500 font-normal">Record</th>
              {standings && <th className="max-sm:hidden px-2 py-1 pr-4 text-right text-gray-500 font-normal">Best</th>}
              {pairs.map((p) => (
                <th key={p.key} className="px-1 py-1" title={p.inks.join(' / ')}>
                  <InkIcons colors={p.inks} size={24} pair className="justify-center" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pairs.map((row) => (
              <tr key={row.key}>
                <th className="sticky left-0 bg-paper px-2 py-1 text-left whitespace-nowrap" title={row.inks.join(' / ')}>
                  <span className="inline-flex items-center gap-1">
                    <InkIcons colors={row.inks} size={24} pair />
                    <span className="font-mono text-gray-400 font-normal">{row.players}</span>
                  </span>
                </th>
                <td className={`px-2 py-1 text-right font-mono font-semibold ${winrateTextColor(row.winRate)}`}>{pct(row.winRate)}</td>
                <td className="max-sm:hidden px-2 py-1 text-right font-mono text-gray-600 whitespace-nowrap">{record(row)}</td>
                {standings && <td className="max-sm:hidden px-2 py-1 pr-4 text-right font-mono text-gray-700">{bestRank.has(row.key) ? `#${bestRank.get(row.key)}` : '—'}</td>}
                {pairs.map((col) => {
                  const rec = cells.get(`${row.key}|${col.key}`)
                  const mirror = row.key === col.key
                  const wr = rec && winRate(rec)
                  const n = rec ? rec.wins + rec.losses + rec.draws : 0
                  return (
                    <td
                      key={col.key}
                      title={rec ? `${row.inks.join('/')} vs ${col.inks.join('/')}: ${record(rec)}` : undefined}
                      className={`w-14 h-10 text-center rounded ${
                        !rec ? 'bg-gray-50' : mirror ? 'bg-gray-100' : winrateCellColor(wr)
                      }`}
                    >
                      {rec && (
                        <>
                          <div className="font-mono font-semibold text-gray-900">{mirror ? '—' : `${Math.round(wr)}%`}</div>
                          <div className="text-xs text-gray-500 font-mono">{mirror ? n : record(rec)}</div>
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
        Win % and Record are each pair's matches against other pairs (mirrors left out); Best is its best standings rank. Each cell is the row pair's match win rate against the column pair, with its record below. Draws count as half; the diagonal counts mirror matches. Small samples swing hard.
      </p>
      <ShareDownloadLink render={(video) => renderMatchupShareImage({ matches: allMatches, structure, standings, video })} filename={shareFilename(structure, 'matchups')} />
    </div>
  )
}

// "Best of" promo tracker: the best-ranked player on each of the 15 ink pairs
// when the pair went out (bestOfRows()), so RPH's tiebreakers settle ties.
export function BestOfTab({ standings, inksById, allMatches, structure, standingsLabel }) {
  const rows = useMemo(
    () => bestOfRows({ standings, inksById, matches: allMatches, eliminationPhaseNames: structure.eliminationPhaseNames }),
    [standings, inksById, allMatches, structure],
  )
  const [open, setOpen] = useState(() => new Set())
  const toggle = (key) => setOpen((prev) => {
    const next = new Set(prev)
    if (!next.delete(key)) next.add(key)
    return next
  })
  return (
    <div className="space-y-2">
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 sm:min-w-[420px]">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2">Inks</th>
                <th className="text-left px-4 py-2">Player</th>
                <th className="text-right px-4 py-2">After</th>
                <th className="text-right px-4 py-2">Standing</th>
                <th className="text-right px-4 py-2">Record</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.key}>
                  <tr className="border-t border-gray-100">
                    <td className="px-4 py-2.5" title={r.inks.join(' / ')}>
                      <InkIcons colors={r.inks} size={30} pair />
                    </td>
                    <td className={`px-4 py-2.5 ${r.entry ? 'font-medium text-gray-900' : 'text-gray-400'}`}>
                      {r.entry ? r.entry.user_event_status.best_identifier : 'No player yet'}
                      {r.tied.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggle(r.key)}
                          aria-expanded={open.has(r.key)}
                          className="ml-2 text-xs font-normal text-forge-ink hover:underline"
                        >
                          {open.has(r.key) ? '▾' : '▸'} {r.tied.length} more on {r.entry.match_points} pts
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-500">{r.round ? `R${r.round}` : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-700">{r.entry ? ordinal(r.entry.rank) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-gray-900">{r.entry?.match_record ?? '—'}</td>
                  </tr>
                  {open.has(r.key) && r.tied.map((e) => (
                    <tr key={e.player.id} className="bg-gray-50 text-gray-600">
                      <td />
                      <td className="px-4 py-1.5 pl-8">{e.user_event_status.best_identifier}</td>
                      <td />
                      <td className="px-4 py-1.5 text-right font-mono">{ordinal(e.rank)}</td>
                      <td className="px-4 py-1.5 text-right font-mono">{e.match_record}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
          Each ink pair's Best Of promo goes to its highest-standing player when the pair goes out: After is the last round any of its players played, and Standing and Record are as that round ended. Players tied on points are separated by RPH's tiebreakers. {standingsLabel}.
        </p>
      </div>
      <ShareDownloadLink render={(video) => renderBestOfShareImage({ matches: allMatches, structure, standings, standingsLabel, video })} filename={shareFilename(structure, 'best-of')} />
    </div>
  )
}
