import { InkIcons } from '../InkIcons'
import { ShareDownloadLink } from '../ShareDownloadLink'
import { InkPairLabel, MatrixCell } from './InkPairParts'
import { formatRecord } from '../../lib/resultsArchive'
import { winrateCellColor } from '../../lib/statColors'
import { deckField } from '../../lib/worldsHub'
import { formatShareFilename, renderArchetypeMatrixShareImage, renderArchetypeShareImage, renderDeckFieldShareImage } from '../../lib/worldsShareImage'

const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(0)}%` : '—')

// The field from the decklists alone, before the format's first round.
export function DeckFieldTable({ decks, structure }) {
  const rows = deckField(decks)
  return (
    <div className="space-y-3">
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left px-4 py-2">Inks</th>
              <th className="text-right px-4 py-2">Players</th>
              <th className="text-right px-4 py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-gray-100">
                <td className="px-4 py-2.5"><InkPairLabel inks={r.inks} /></td>
                <td className="px-4 py-2.5 text-right font-mono text-gray-900">{r.players}</td>
                <td className="px-4 py-2.5 text-right font-mono text-gray-600">{pct(r.players, decks.length)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
          From the {decks.length} submitted decklists. Records and win rates appear once this format's first round is reported.
        </p>
      </div>
      <ShareDownloadLink render={(video) => renderDeckFieldShareImage({ rows, structure, video })} filename={formatShareFilename(structure, 'field')} />
    </div>
  )
}

// The format's decks by duels.ink archetype (Deck Doctor's match: at least
// half the list shared with the archetype's average build), with each
// archetype's record against the others.
export function ArchetypeTable({ rows, total, structure, showWinRate }) {
  return (
    <div className="space-y-3">
    <div className="border border-gray-200 rounded-lg overflow-x-auto">
      <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="text-left px-4 py-2">Archetype</th>
            <th className="text-right px-4 py-2">Players</th>
            <th className="text-right px-4 py-2">Share</th>
            <th className="text-right px-4 py-2" title="Finished matches against other archetypes (mirrors left out)">Record</th>
            <th className="text-right px-4 py-2">Win %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-gray-100">
              <td className="px-4 py-2.5">
                <span className="inline-flex items-center gap-2">
                  <InkIcons colors={r.inks} size={26} pair />
                  {r.name
                    ? <span className="text-gray-900 font-medium">{r.name}</span>
                    : <span className="text-gray-500"><span className="capitalize">{r.inks.join('/')}</span>, no archetype</span>}
                </span>
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-900">{r.players}</td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-600">{pct(r.players, total)}</td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-700">{r.wins + r.losses + r.draws ? `${r.wins}-${r.losses}-${r.draws}` : '—'}</td>
              <td className="px-4 py-2.5 text-right font-mono text-gray-900">{showWinRate && r.wins + r.losses ? pct(r.wins, r.wins + r.losses) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
        Each decklist matched to duels.ink's named archetypes by overlap with the archetype's average build; under 50% overlap is no archetype.
        {!showWinRate && ' Win % shows once a round of this format is complete.'}
      </p>
    </div>
      <ShareDownloadLink render={(video) => renderArchetypeShareImage({ rows, structure, showWinRate, video })} filename={formatShareFilename(structure, 'archetypes')} />
    </div>
  )
}

// Row archetype's record against each column archetype, the column names
// rotated to run upward; win rates (draws left out) once a round is complete.
export function ArchetypeMatrix({ rows, cells, showWinRate, structure }) {
  const label = (r) => r.name ?? `${r.inks.join('/')}, no archetype`
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-gray-200 rounded-lg">
        <table className="text-xs border-separate border-spacing-0.5">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left align-bottom text-gray-500 font-normal">Archetype</th>
              <th className="px-2 py-1 text-right align-bottom text-gray-500 font-normal">Win %</th>
              <th className="px-2 py-1 pr-4 text-right align-bottom text-gray-500 font-normal">Record</th>
              {rows.map((c) => (
                <th key={c.key} className="px-1 pt-2 pb-1 align-bottom font-normal">
                  <div className="flex flex-col items-center gap-1.5">
                    {/* Rotated a quarter turn left, so the name reads upward. */}
                    <span className={`[writing-mode:vertical-rl] rotate-180 whitespace-nowrap ${c.name ? 'text-gray-900 font-medium' : 'text-gray-500'}`}>{label(c)}</span>
                    <InkIcons colors={c.inks} size={22} pair className="justify-center" />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th className="px-2 py-1 text-left font-normal whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <InkIcons colors={row.inks} size={24} pair />
                    <span className={row.name ? 'text-gray-900 font-medium' : 'text-gray-500'}>{label(row)}</span>
                    <span className="font-mono text-gray-400">{row.players}</span>
                  </span>
                </th>
                <td className="px-2 py-1 text-right font-mono font-semibold text-gray-900">{showWinRate && row.wins + row.losses ? pct(row.wins, row.wins + row.losses) : '—'}</td>
                <td className="px-2 py-1 pr-4 text-right font-mono text-gray-600 whitespace-nowrap">{formatRecord(row)}</td>
                {rows.map((col) => {
                  const rec = cells.get(`${row.key}|${col.key}`)
                  if (!rec) return <MatrixCell key={col.key} tone="bg-gray-50" />
                  const mirror = row.key === col.key
                  const decided = rec.wins + rec.losses
                  const wr = decided ? (rec.wins / decided) * 100 : null
                  const showPct = !mirror && showWinRate && wr != null
                  return (
                    <MatrixCell
                      key={col.key}
                      title={`${label(row)} vs ${label(col)}: ${formatRecord(rec)}`}
                      tone={mirror || !showWinRate || wr == null ? 'bg-gray-100' : winrateCellColor(wr)}
                      top={mirror ? '—' : showPct ? `${Math.round(wr)}%` : formatRecord(rec)}
                      bottom={showPct ? formatRecord(rec) : rec.wins + rec.losses + rec.draws}
                    />
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">
        Each cell is the row archetype's win rate against the column archetype with its record below (before win rates show, the record with the number of finished matches below); the diagonal counts mirrors. Win % and Record are each archetype's matches against the others (mirrors left out). {showWinRate ? 'Win rates leave draws out. Small samples swing hard.' : 'Win rates show once a round of this format is complete.'}
      </p>
      <ShareDownloadLink render={(video) => renderArchetypeMatrixShareImage({ rows, cells, structure, showWinRate, video })} filename={formatShareFilename(structure, 'archetype-matchups')} />
    </div>
  )
}
