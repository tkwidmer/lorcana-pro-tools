import { useMemo, useState } from 'react'
import { computeCardImpact, computeCardImpactTrend } from '../../lib/cardImpact'
import { mulliganRatesByCard } from '../../lib/analyticsAggregation'
import { paddedRange, linePath, CHART_H as H, CHART_PAD as PAD } from '../../lib/analyticsTrends'
import { useChartWidth } from '../../hooks/useChartWidth'
import { GridLine, AxisLabels } from './chartParts'

const MULLIGAN_MIN_SAMPLE = 2

const plural = (n, word) => `${n} ${word}${n !== 1 ? 's' : ''}`
const signColor = (n, zero) => (n > 0 ? 'text-emerald-600' : n < 0 ? 'text-red-500' : zero)

function Notice({ children }) {
  return <div className="mb-4 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">{children}</div>
}

function MulliganCell({ mull }) {
  if (!mull) {
    return (
      <td className="py-1.5 pl-3 text-right" title="No mulligan data recorded for this card">
        <span className="text-gray-300">—</span>
      </td>
    )
  }
  const { keptPct, sentPct, keptTotal, sentTotal } = mull
  const delta = keptPct != null && sentPct != null ? keptPct - sentPct : null
  const lowSample = keptTotal < MULLIGAN_MIN_SAMPLE || sentTotal < MULLIGAN_MIN_SAMPLE
  const side = (pct, total, never) => (pct != null ? `${pct}% (${plural(total, 'game')})` : never)
  return (
    <td
      className={`py-1.5 pl-3 text-right ${lowSample ? 'opacity-50' : ''}`}
      title={`Kept: ${side(keptPct, keptTotal, 'never kept')} · Sent: ${side(sentPct, sentTotal, 'never sent')}. A game where you kept one copy and sent another copy of the same card counts once toward each side.`}
    >
      <span className="text-gray-600">
        {keptPct != null ? `${keptPct}%` : '—'}
        <span className="text-xs text-gray-400">({keptTotal})</span>
        {' / '}
        {sentPct != null ? `${sentPct}%` : '—'}
        <span className="text-xs text-gray-400">({sentTotal})</span>
      </span>
      {delta != null && (
        <> <span className={`font-semibold ${signColor(delta, 'text-gray-400')}`}>
          ({delta > 0 ? '+' : ''}{delta})
        </span></>
      )}
    </td>
  )
}

export function CardImpactView({ games, deckSelected, deckVersions, hasToken }) {
  const { results, totalGames } = computeCardImpact(games, { deckVersions })
  const scored = results.filter(r => r.war != null)
  const mulliganByCard = mulliganRatesByCard(games)

  return (
    <div>
      {!deckSelected && (
        <Notice>Pick a deck above to compare like for like. Mixing decks confuses deck strength with card strength.</Notice>
      )}
      {deckSelected && !hasToken && (
        <Notice>Add a duels.ink API token on the Settings page to pull this deck's exact version history from duels.ink. Without it, deck-cut detection falls back to the decklist recorded on each individual game (less complete).</Notice>
      )}
      <div className="text-xs text-gray-400 mb-4">
        For each card, wins in games it was drawn/played minus expected wins at the deck's baseline win rate in games without it: a rough "wins above replacement." Based on {totalGames} of your games with a recorded winner. A miss only counts toward "Games w/o" when we can confirm the card was in the 60 that game, preferably from duels.ink's own version history for this deck (each version's exact card list, matched to games by date), falling back to the decklist recorded on that individual game when version history isn't available. Misses that can't be confirmed either way, or that are confirmed as a cut card, are excluded so deck changes over time don't get held against a card (hover a "Games w/o" cell for the breakdown). Cards with fewer than 5 games on either side are low-confidence and shown faded. The "Kept % / Sent %" column shows win rate (with the game count in parens) in games this card was kept in your opening hand vs. sent back during mulligan, plus the difference in parentheses when both sides have data — a side shows "—" if you've never done that with this card. Counts are games, not copies: keeping 2 copies in one game still only counts once toward "kept," but a game where you kept one copy while sending another copy of the same card counts once toward each side, since that's genuinely mixed evidence (hover a cell for the full breakdown). A side under 2 games is low-confidence and shown faded.
      </div>
      {scored.length === 0 ? (
        <div className="text-sm text-gray-500">Not enough data yet. Play or import more games with this deck.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-gray-200">
                <th className="py-2 pr-3">Card</th>
                <th className="py-2 px-3 text-right">WAR</th>
                <th className="py-2 px-3 text-right">WR w/</th>
                <th className="py-2 px-3 text-right">WR w/o</th>
                <th className="py-2 px-3 text-right">Games w/</th>
                <th className="py-2 px-3 text-right">Games w/o</th>
                <th className="py-2 pl-3 text-right">Kept % / Sent %</th>
              </tr>
            </thead>
            <tbody>
              {scored.map(r => (
                <tr key={r.name} className={`border-b border-gray-100 ${r.lowSample ? 'opacity-40' : ''}`}>
                  <td className="py-1.5 pr-3 text-gray-800 truncate max-w-[280px]">{r.name}</td>
                  <td className={`py-1.5 px-3 text-right font-semibold ${signColor(r.war, 'text-gray-500')}`}>
                    {r.war > 0 ? '+' : ''}{r.war.toFixed(1)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-gray-600">{Math.round(r.winRateWith * 100)}%</td>
                  <td className="py-1.5 px-3 text-right text-gray-600">{Math.round(r.winRateWithout * 100)}%</td>
                  <td className="py-1.5 px-3 text-right text-gray-400">{r.gamesWith}</td>
                  <td
                    className="py-1.5 px-3 text-right text-gray-400"
                    title={`${plural(r.gamesNotInDeck, 'game')} confirmed not in deck · ${plural(r.gamesUnknown, 'game')} with no recorded decklist (both excluded)`}
                  >
                    {r.gamesWithout}
                  </td>
                  <MulliganCell mull={mulliganByCard[r.name]} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function formatMonthLabel(bucket) {
  const [year, month] = bucket.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
}

export function CardImpactTrendView({ games, deckVersions }) {
  const [selectedCard, setSelectedCard] = useState('')

  const { results } = useMemo(() => computeCardImpact(games, { deckVersions }), [games, deckVersions])
  const candidates = useMemo(
    () => results
      .filter(r => r.gamesWith + r.gamesWithout >= 3)
      .sort((a, b) => (b.gamesWith + b.gamesWithout) - (a.gamesWith + a.gamesWithout)),
    [results]
  )

  const activeCard = selectedCard || candidates[0]?.name || ''
  const { points } = useMemo(
    () => activeCard ? computeCardImpactTrend(games, { deckVersions, cardName: activeCard }) : { points: [] },
    [games, deckVersions, activeCard]
  )
  const scored = points.filter(p => p.war != null)

  if (candidates.length === 0) {
    return <div className="text-sm text-gray-500">Not enough data yet to chart card trends over time.</div>
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Card</label>
        <select
          value={activeCard}
          onChange={e => setSelectedCard(e.target.value)}
          className="text-sm border border-gray-300 rounded px-2 py-1 bg-white text-gray-800"
        >
          {candidates.map(c => (
            <option key={c.name} value={c.name}>{c.name}</option>
          ))}
        </select>
      </div>
      {scored.length < 2 ? (
        <div className="text-sm text-gray-500">Not enough months with confirmed with/without data for this card to chart a trend. Try a card played across more months.</div>
      ) : (
        <CardWarTrendChart points={scored} />
      )}
    </div>
  )
}

function CardWarTrendChart({ points }) {
  const [chartRef, W] = useChartWidth()
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const wars = points.map(p => p.war)
  const padded = paddedRange(Math.min(0, ...wars), Math.max(0, ...wars), 0.15, 1)

  const xPos = (i) => PAD.left + (points.length === 1 ? chartW / 2 : (i / (points.length - 1)) * chartW)
  const yPos = (war) => PAD.top + (1 - (war - padded.min) / padded.span) * chartH

  return (
    <div>
      <div className="text-xs text-gray-400 mb-2">WAR by month (faded points had fewer than 3 games on one side: low confidence)</div>
      <svg ref={chartRef} viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
        <GridLine y={yPos(0)} width={W} label="0" />
        <path d={linePath(wars, xPos, yPos)} fill="none" stroke="#8b5cf6" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle
            key={p.bucket}
            cx={xPos(i)} cy={yPos(p.war)}
            r={p.lowSample ? 4 : 6}
            fill={p.war >= 0 ? '#10b981' : '#ef4444'}
            opacity={p.lowSample ? 0.4 : 1}
          />
        ))}
        <AxisLabels labels={points.map((p, i) => ({ x: xPos(i), text: formatMonthLabel(p.bucket) }))} />
      </svg>
    </div>
  )
}
