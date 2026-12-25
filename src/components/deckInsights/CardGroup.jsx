import { drawOddsAtLeast } from '../../lib/drawOddsMath'
import { TURN_COLS, gameDraws, groupCardEntries, groupOdds } from '../../lib/targetedOdds'
import { MulliganRangeRow, TurnOddsRow } from './OddsRows'

const SMALL_NUMBER = 'w-10 border border-gray-200 rounded px-1.5 py-1 text-xs text-center focus:outline-none focus:border-gray-900'

// One card group: its name, target ("need N by turn T"), cards, and the odds of hitting it.
// `onUpdate(patch)` merges fields into the group; `settings` is { deckSize, goingFirst,
// additionalDraws }.
export function CardGroup({ group, cards, results, settings, onUpdate, onRemove }) {
  const { entries, hasMissing, kTotal } = groupCardEntries(group, cards)
  const available = cards.filter(c => !group.cardNames.includes(c.name))
  const { targetTurn } = group
  const { mulliganRange, opening, turns } = groupOdds(group, results)
  const { deckSize, goingFirst, additionalDraws } = settings
  const twoPlus = kTotal >= 2
    ? [0, ...TURN_COLS.map(T => gameDraws(T, goingFirst, additionalDraws))].map(draws => drawOddsAtLeast(deckSize, kTotal, 7 + draws, 2))
    : null

  return (
    <div className={`border rounded-lg p-4 ${hasMissing ? 'border-orange-200' : 'border-gray-200'}`}>
      <div className="flex items-center gap-2 justify-between mb-3">
        <input
          type="text"
          value={group.name}
          onChange={e => onUpdate({ name: e.target.value })}
          className="text-sm font-semibold text-gray-900 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-gray-900 focus:outline-none min-w-0 flex-1"
        />
        <div className="flex items-center gap-2 shrink-0">
          {targetTurn != null && (
            <button
              onClick={() => onUpdate({ keepInMulligan: !group.keepInMulligan })}
              title="Always keep in mulligan. These cards won't be sent back when mulliganing"
              className={`text-xs px-2 py-1 rounded border transition-colors ${group.keepInMulligan ? 'border-green-400 bg-green-50 text-green-700' : 'border-gray-200 text-gray-400 hover:border-gray-400'}`}
            >
              Always keep
            </button>
          )}
          <div className="flex items-center gap-1">
            <label className="text-xs text-gray-400 whitespace-nowrap">Need</label>
            <input
              type="number"
              min="1"
              max="4"
              value={group.need ?? 1}
              onChange={e => {
                const v = parseInt(e.target.value)
                onUpdate({ need: isNaN(v) ? 1 : Math.max(1, Math.min(4, v)) })
              }}
              className={SMALL_NUMBER}
            />
          </div>
          <div className="flex items-center gap-1">
            <label className="text-xs text-gray-400 whitespace-nowrap">By T</label>
            <input
              type="number"
              min="1"
              max="10"
              placeholder="—"
              value={targetTurn ?? ''}
              onChange={e => {
                const v = parseInt(e.target.value)
                onUpdate({ targetTurn: isNaN(v) ? null : Math.max(1, Math.min(10, v)) })
              }}
              className={SMALL_NUMBER}
            />
          </div>
          <button
            onClick={onRemove}
            className="text-xs text-gray-400 hover:text-red-500 transition-colors"
          >
            Delete
          </button>
        </div>
      </div>

      {hasMissing && (
        <p className="text-xs text-orange-500 mb-2">
          Some cards below are no longer in the deck list and are excluded from the odds.
        </p>
      )}

      <div className="flex flex-wrap gap-1.5 mb-3">
        {entries.map(({ name, count, missing }) => (
          <span
            key={name}
            className={`inline-flex items-center gap-1 text-xs rounded px-2 py-1 ${missing ? 'bg-orange-50 text-orange-600 line-through' : 'bg-gray-100'}`}
          >
            {name}
            {missing
              ? <span className="text-orange-400 no-underline" style={{ textDecoration: 'none' }}>(missing)</span>
              : <span className="text-gray-400">({count})</span>
            }
            <button
              onClick={() => onUpdate({ cardNames: group.cardNames.filter(n => n !== name) })}
              className="text-gray-400 hover:text-gray-700 leading-none ml-0.5"
              style={{ textDecoration: 'none' }}
            >
              ×
            </button>
          </span>
        ))}
        {available.length > 0 && (
          <select
            value=""
            onChange={e => { if (e.target.value) onUpdate({ cardNames: [...group.cardNames, e.target.value] }) }}
            className="text-xs border border-dashed border-gray-300 rounded px-2 py-1 bg-white text-gray-500 hover:border-gray-500 focus:outline-none focus:border-gray-900 cursor-pointer"
          >
            <option value="">+ Add card</option>
            {available.map(c => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
        )}
      </div>

      {group.cardNames.length === 0 ? (
        <p className="text-xs text-gray-400">Add cards above to see combined odds.</p>
      ) : mulliganRange != null ? (
        <div className="border-t border-gray-100 pt-3">
          <div className="text-xs text-gray-400 mb-2">
            By Turn {targetTurn} · need {group.need ?? 1}+ of {kTotal}{group.keepInMulligan ? ' · always keep' : ''}{' '}
            <span className="text-gray-300">· simulated</span>
          </div>
          <MulliganRangeRow range={mulliganRange} />
        </div>
      ) : (
        <div className="border-t border-gray-100 pt-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs text-gray-400">{kTotal} cop{kTotal === 1 ? 'y' : 'ies'} total</span>
            {group.keepInMulligan && <span className="text-xs text-green-600 bg-green-50 px-1.5 py-0.5 rounded">always keep</span>}
          </div>
          <TurnOddsRow opening={opening} turns={turns} twoPlus={twoPlus} />
          <p className="text-xs text-gray-400 mt-2">
            Assumes no mulligan. Set a target turn to see simulated odds across mulligan counts.
          </p>
        </div>
      )}
    </div>
  )
}
