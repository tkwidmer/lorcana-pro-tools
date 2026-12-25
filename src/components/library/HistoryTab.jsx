import { Link } from 'react-router-dom'
import { downloadGameIds } from '../../lib/exportGameIds'
import { computeStats } from '../../lib/gameStats'
import { summarizeGame } from '../../lib/scoutedGames'
import { formatRelativeTime } from '../../lib/scoutingLibrary'
import { InkIcons } from '../InkIcons'
import { StatCard } from '../StatCard'
import { EmptyState } from './EmptyState'

function InkBadge({ colors }) {
  return (
    <InkIcons
      colors={colors}
      size="w-4 h-4"
      className="gap-0.5"
      emptyFallback={<span className="text-xs text-gray-400">—</span>}
    />
  )
}

function StatsDashboard({ stats }) {
  if (stats.totalGames === 0) return null
  const maxInk = Math.max(...stats.avgInkByTurn.map(d => d.avg), 1)
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
      <h2 className="text-base font-bold text-gray-900 mb-4">
        Stats across {stats.totalGames} game{stats.totalGames !== 1 ? 's' : ''}
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <StatCard size="lg" label="Total" value={stats.totalGames} />
        <StatCard size="lg" label="Completed" value={stats.completedGames} />
        <StatCard size="lg" label="Avg Turns" value={stats.avgTurns ? stats.avgTurns.toFixed(1) : '—'} />
        <StatCard size="lg" label="Unique Cards" value={stats.mostPlayedCards.length} />
      </div>

      {stats.inkColorStats.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Win rates by ink</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {stats.inkColorStats.map(s => (
              <div key={s.color} className="flex items-center gap-2 bg-gray-50 rounded p-2">
                <img src={`/ink/${s.color}.png`} alt={s.color} className="w-5 h-5" />
                <div>
                  <div className="text-xs font-semibold text-gray-800 capitalize">{s.color}</div>
                  <div className="text-xs text-gray-500">{s.wins}/{s.games} ({Math.round(s.winRate * 100)}%)</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.mostPlayedCards.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Most played cards</h3>
          <div className="max-h-48 overflow-y-auto border border-gray-200 rounded">
            {stats.mostPlayedCards.map((c, i) => (
              <div key={c.name} className="flex justify-between items-center px-3 py-1.5 text-xs border-b border-gray-100 last:border-0">
                <span className="text-gray-400 w-5">{i + 1}</span>
                <span className="text-gray-800 flex-1 truncate">{c.name}</span>
                <span className="text-gray-600 font-semibold">{c.plays}×</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.avgInkByTurn.length > 0 && (
        <div>
          <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Avg ink by turn</h3>
          <div className="flex items-end gap-1 h-16">
            {stats.avgInkByTurn.map(({ turn, avg }) => (
              <div key={turn} className="flex-1 flex flex-col items-center gap-1">
                <div className="flex-1 w-full flex items-end">
                  <div className="w-full bg-amber-300 rounded-t" style={{ height: `${(avg / maxInk) * 100}%` }}
                    title={`Turn ${turn}: ${avg.toFixed(1)} ink`} />
                </div>
                <span className="text-xs text-gray-400">{turn}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// The History tab: stats across the saved games, then the games newest first.
export function HistoryTab({ records, onDelete, onClearAll }) {
  const summaries = records.map(summarizeGame)
  const stats = computeStats(records)

  if (records.length === 0) {
    return (
      <EmptyState message="No games saved yet.">
        <Link to="/game-scraper" className="text-sm text-forge-ink font-medium hover:underline">Scrape a game →</Link>
      </EmptyState>
    )
  }

  return (
    <>
      <StatsDashboard stats={stats} />
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wide">Saved games</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => downloadGameIds(records.map(r => r.uuid), [])}
            className="text-xs text-gray-400 hover:text-forge-ink underline"
          >
            Export IDs
          </button>
          <button onClick={onClearAll} className="text-xs text-gray-400 hover:text-red-600 underline">Clear all</button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2">
        {summaries.map(s => (
          <Link key={s.uuid} to={`/scouting/game/${s.uuid}`}
            className="group flex items-center gap-3 bg-white border border-gray-200 rounded-lg px-4 py-3 hover:border-gray-900 transition-colors">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="text-sm font-semibold text-gray-900 truncate">{s.p1Name}</span>
                  <InkBadge colors={s.p1InkColors} />
                </div>
                <span className="text-xs text-gray-400">vs</span>
                <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
                  <InkBadge colors={s.p2InkColors} />
                  <span className="text-sm font-semibold text-gray-900 truncate">{s.p2Name}</span>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-500">
                {s.winner != null && (
                  <span className="text-gray-900 font-medium">
                    {s.winner === 1 ? s.p1Name : s.p2Name} won
                  </span>
                )}
                {s.currentTurn != null && <span>{s.currentTurn} turns</span>}
                <span>{s.logCount} actions</span>
                <span className="ml-auto">{formatRelativeTime(s.lastUpdated)}</span>
              </div>
            </div>
            <button onClick={(e) => onDelete(s.uuid, e)}
              className="text-xs text-gray-300 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
              title="Delete">✕</button>
          </Link>
        ))}
      </div>
    </>
  )
}
