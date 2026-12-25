import { winrateTextColor } from '../../lib/statColors'

function Stat({ label, value, hint, valueClass = 'text-gray-900' }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">{label}</div>
      <div className={`text-2xl font-bold ${valueClass}`}>{value}</div>
      <div className="text-xs text-gray-500 mt-0.5">{hint}</div>
    </div>
  )
}

function RecordChart({ recordProbs, rounds }) {
  const maxP = Math.max(...recordProbs.map(x => x.prob))
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-gray-500 mb-2">Record probability distribution</div>
      <div className="flex items-end gap-1 h-20">
        {recordProbs.map(rp => (
          <div key={rp.w} className="flex-1 flex flex-col items-center" title={`${rp.w}-${rp.l}: ${(rp.prob * 100).toFixed(1)}%`}>
            <div className="text-xs text-gray-500">{(rp.prob * 100).toFixed(0)}%</div>
            <div
              className={`w-full ${rp.w >= rounds - 2 ? 'bg-green-400' : 'bg-gray-300'} rounded-t`}
              style={{ height: `${maxP > 0 ? (rp.prob / maxP) * 100 : 0}%`, minHeight: '2px' }}
            />
            <div className="text-xs text-gray-600 mt-1">{rp.w}-{rp.l}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// The simulated tournament: expected match win rate, the chance of each
// record, how much of the meta the player has games against, and what
// practice could add. `outlook` is practiceSim's tournamentOutlook().
export function TournamentOutlook({ outlook, rounds, onRounds, format, onFormat }) {
  return (
    <div className="mb-6 border border-gray-200 rounded-lg p-5 bg-white">
      <div className="flex items-baseline justify-between mb-4 flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Tournament outlook</h2>
          <p className="text-xs text-gray-500">Monte Carlo: {outlook.sims.toLocaleString()} simulated tournaments, BO{format === 'bo3' ? '3' : '1'} with play/draw modeled per matchup</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="inline-flex rounded border border-gray-200 overflow-hidden">
            {['bo1', 'bo3'].map(fmt => (
              <button
                key={fmt}
                onClick={() => onFormat(fmt)}
                className={`px-3 py-1 text-xs ${format === fmt ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          <label className="text-gray-600">Rounds:</label>
          <input
            type="number" min="3" max="12"
            value={rounds}
            onChange={e => onRounds(Math.max(3, Math.min(12, Number(e.target.value) || 7)))}
            className="w-14 border border-gray-200 rounded px-2 py-1 text-sm text-right"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
        <Stat
          label="Expected match WR"
          value={`${outlook.expectedWR.toFixed(1)}%`}
          valueClass={winrateTextColor(outlook.expectedWR)}
          hint={`vs ceiling ${outlook.upliftedWR.toFixed(1)}%`}
        />
        <Stat label="P(X-1 or better)" value={`${outlook.cut51.toFixed(0)}%`} hint={`${rounds - 1}-1 record`} />
        <Stat label="P(X-2 or better)" value={`${outlook.cut62.toFixed(0)}%`} hint="typical top-cut line" />
        <Stat label="P(undefeated)" value={`${outlook.xMinus0.toFixed(1)}%`} hint={`${rounds}-0`} />
      </div>

      <RecordChart recordProbs={outlook.recordProbs} rounds={rounds} />

      <div className="mt-5 pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
        <div>
          <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">Data coverage</div>
          <div className="text-gray-800">
            You have ≥5 games against <span className="font-semibold">{outlook.coveredMeta.toFixed(0)}%</span> of the expected meta.
          </div>
          {outlook.blindMeta > 0 && (
            <div className="text-xs text-amber-700 mt-2">
              Blind spots ({outlook.blindMeta.toFixed(0)}% of meta):{' '}
              {outlook.blindMatchups.map(r => r.colors.join('/')).join(', ')}
            </div>
          )}
        </div>
        <div>
          <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">Practice ceiling</div>
          <div className="text-gray-800">
            Closing every matchup to its public-WR ceiling would lift your event WR by{' '}
            <span className="font-semibold">+{outlook.maxLiftPP.toFixed(1)} pp</span>.
          </div>
        </div>
      </div>
    </div>
  )
}
