import { Link } from 'react-router-dom'
import { LEAK_TYPES } from '../../lib/leakDetection'
import { winrateTextColor } from '../../lib/statColors'
import { InkIcons } from '../InkIcons'

function LeakRow({ leak, skills }) {
  const meta = LEAK_TYPES[leak.type] ?? { label: leak.type }
  const wr = leak.winRateWhenPresent
  const drag = wr != null && wr < skills.overallWinRate
  return (
    <div className="text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-gray-800">{meta.label}</span>
        <span className="text-xs text-gray-400">{leak.gamesAffected}/{skills.analyzed} games</span>
        {wr != null && (
          <span className={`text-xs ${drag ? 'text-red-600' : 'text-gray-500'}`}>
            {Math.round(wr * 100)}% WR when present{drag ? ` (−${Math.round((skills.overallWinRate - wr) * 100)}pp)` : ''}
          </span>
        )}
      </div>
      {meta.tip && <p className="text-xs text-gray-500 mt-0.5">{meta.tip}</p>}
    </div>
  )
}

function WeakMatchup({ row }) {
  const topLeaks = row.leakSummary.ranked.slice(0, 3)
  return (
    <div className="flex items-start gap-3 text-sm">
      <div className="w-40 flex items-center gap-2 flex-shrink-0 pt-0.5">
        <InkIcons colors={row.colors} size={18} />
        <span className="text-gray-700 truncate">{row.colors.join('/')}</span>
      </div>
      <div className="flex-shrink-0 w-24 pt-0.5">
        <span className={winrateTextColor(row.effectiveWR)}>{row.effectiveWR.toFixed(0)}%</span>
        <span className="text-xs text-gray-400 ml-1">{row.gameCount}g</span>
      </div>
      <div className="flex-1 text-xs text-gray-600">
        {topLeaks.length
          ? topLeaks.map(l => `${(LEAK_TYPES[l.type] ?? {}).label ?? l.type} (×${l.totalCount})`).join(' · ')
          : 'no leaks flagged'}
      </div>
    </div>
  )
}

// Recurring leaks in the deck's imported gamelogs: `skills` is
// summarizeLeaks() over them (null without any), `weakMatchups` is
// practicePlan's weakMatchupDrills().
export function SkillsToDrill({ colors, skills, weakMatchups }) {
  return (
    <div className="mb-6 border border-gray-200 rounded-lg p-5 bg-white">
      <h2 className="text-lg font-semibold text-gray-900 mb-1">Skills to drill</h2>
      <p className="text-xs text-gray-500 mb-4">
        Recurring leaks detected in your saved gamelogs on this deck. The matchup table tells you <em>where</em> to practice; this tells you <em>what</em> to fix.{' '}
        <Link to="/analytics" className="text-forge-ink font-medium hover:underline">Import more games</Link> for sharper signal.
      </p>

      {!skills || skills.analyzed === 0 ? (
        <p className="text-sm text-gray-400">
          No gamelogs imported for {colors.join('/')} yet. Import games in the{' '}
          <Link to="/analytics" className="text-forge-ink font-medium hover:underline">Analytics</Link> to unlock skill drills.
        </p>
      ) : (
        <>
          <div className="text-xs uppercase tracking-wide text-gray-500 mb-2">
            Top leaks across {skills.analyzed} game{skills.analyzed !== 1 ? 's' : ''} · {Math.round(skills.overallWinRate * 100)}% WR
          </div>
          <div className="space-y-2.5 mb-5">
            {skills.ranked.slice(0, 4).map(leak => <LeakRow key={leak.type} leak={leak} skills={skills} />)}
          </div>

          {weakMatchups.length > 0 && (
            <div className="pt-4 border-t border-gray-100">
              <div className="text-xs uppercase tracking-wide text-gray-500 mb-2">Weak matchups: what's going wrong</div>
              <div className="space-y-2">
                {weakMatchups.map(row => <WeakMatchup key={row.key} row={row} />)}
              </div>
              <p className="text-xs text-gray-400 mt-3">Leaks are inferred from log data: patterns to review, not certain mistakes.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
