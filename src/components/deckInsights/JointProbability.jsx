import { groupCombos, comboKey, comboOdds, comboTurnLabel } from '../../lib/targetedOdds'
import { MulliganRangeRow, TurnOddsRow } from './OddsRows'

function ComboCard({ combo, cards, results, settings }) {
  const isFullSet = combo.length > 2
  const { mulliganRange, opening, turns } = comboOdds(combo, cards, results, settings)
  return (
    <div className={`border rounded-lg p-4 ${isFullSet ? 'border-forge bg-forge-soft/40' : 'border-gray-200'}`}>
      <p className="text-sm font-semibold text-gray-900 mb-3">
        {combo.length === 2 ? (
          <>{combo[0].name} <span className="text-gray-400 font-normal">and</span> {combo[1].name}</>
        ) : (
          combo.map(g => g.name).join(' + ')
        )}
        {combo.some(g => g.keepInMulligan) && (
          <span className="ml-2 text-xs font-normal text-green-600">always keep modeled</span>
        )}
      </p>
      {mulliganRange != null ? (
        <div>
          <div className="text-xs text-gray-400 mb-2">{comboTurnLabel(combo)} <span className="text-gray-300">· simulated</span></div>
          <MulliganRangeRow range={mulliganRange} />
        </div>
      ) : (
        <div>
          <TurnOddsRow opening={opening} turns={turns} />
          <p className="text-xs text-gray-400 mt-2">
            Assumes no mulligan (M=0). Set a target turn on {combo.length === 2 ? 'both' : 'all'} groups to see simulated odds across mulligan counts.
          </p>
        </div>
      )}
    </div>
  )
}

// Odds of hitting every group of a combination: each pair, and all of them with three or
// more groups.
export function JointProbability({ groups, cards, results, settings }) {
  return (
    <div className="mt-6">
      <div className="mb-3">
        <h2 className="text-sm font-semibold text-gray-900">Joint Probability</h2>
        <p className="text-xs text-gray-400 mt-0.5">
          Odds of drawing at least 1 card from <em>every</em> group in a combination simultaneously. Assumes groups don't share cards.
        </p>
      </div>
      <div className="space-y-3">
        {groupCombos(groups).map(combo => (
          <ComboCard key={comboKey(combo)} combo={combo} cards={cards} results={results} settings={settings} />
        ))}
      </div>
    </div>
  )
}
