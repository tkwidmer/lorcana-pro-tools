import { CardLink } from '../CardLink'
import { cardPath } from '../../lib/cardPrintings'
import { setLabel } from '../../lib/cardAnalysis'
import { coreLegalSets } from '../../lib/cardLegality'
import { legalitySummary } from '../../lib/deckInsights'

const BADGE = 'px-2 py-0.5 rounded text-xs font-semibold'

// "2026-07-17" → "July 17, 2026".
const longDate = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const rotationNote = iso => `Rotates out of Core on ${longDate(iso)}`

// status: true (legal), false (not legal), 'banned', or null for a card that wasn't found.
// rotatesOn: the date a legal card's set leaves the format, when one is announced.
function LegalityBadge({ status, rotatesOn }) {
  if (status === null) {
    return <span className={`inline-block ${BADGE} bg-gray-100 text-gray-400`}>—</span>
  }
  if (status === 'banned') {
    return <span className={`inline-block ${BADGE} bg-orange-50 text-orange-700 border border-orange-200`}>Banned</span>
  }
  if (status) {
    return (
      <span className={`inline-flex items-center gap-1 ${BADGE} border ${
        rotatesOn
          ? 'bg-yellow-50 text-yellow-800 border-yellow-200'
          : 'bg-green-50 text-green-700 border-green-200'
      }`}>
        Legal
        {rotatesOn && <span title={rotationNote(rotatesOn)}>⚠</span>}
      </span>
    )
  }
  return <span className={`inline-block ${BADGE} bg-red-50 text-red-700 border border-red-200`}>Not legal</span>
}

function FormatSummary({ format, legal, illegalNames, totalNames, footnote, children }) {
  const names = `card name${totalNames !== 1 ? 's' : ''}`
  return (
    <div className={`rounded-lg border px-4 py-3 ${legal ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-xs font-bold uppercase tracking-wide text-gray-500">{format}</span>
        <span className={`text-xs font-semibold ${legal ? 'text-green-700' : 'text-red-700'}`}>
          {legal ? 'Legal' : 'Not legal'}
        </span>
      </div>
      <p className="text-xs text-gray-500">
        {illegalNames > 0 ? `${illegalNames} of ${totalNames} ${names} not legal` : `All ${totalNames} ${names} legal`}
      </p>
      {children}
      <p className="text-xs text-gray-400 mt-1">{footnote}</p>
    </div>
  )
}

function LegalityRow({ result, sets }) {
  const { entry, cardData, legality } = result
  const rowBg = (!legality.core || !legality.infinity)
    ? 'bg-red-50/20'
    : legality.rotatesOn
    ? 'bg-yellow-50/30'
    : ''
  return (
    <tr className={`border-b border-gray-100 last:border-0 ${rowBg}`}>
      <td className="py-2.5 pl-4 pr-2 text-sm font-medium text-gray-500 text-right">
        {entry.count}×
      </td>
      <td className="py-2.5 pr-4 text-sm text-gray-900">
        <CardLink name={entry.name} href={cardData ? cardPath(cardData) : null} />
        {!cardData && (
          <span className="ml-2 text-xs text-gray-400 italic">not found</span>
        )}
        {cardData && cardData.fullName !== entry.name && (
          <span className="ml-1.5 text-xs text-gray-400">→ {cardData.fullName}</span>
        )}
      </td>
      <td className="py-2.5 pr-4 text-xs text-gray-400 hidden sm:table-cell">
        {cardData ? setLabel(cardData.setCode, sets) : '—'}
      </td>
      <td className="py-2.5 pr-4 text-center">
        {!cardData ? (
          <LegalityBadge status={null} />
        ) : (
          <LegalityBadge status={legality.core} rotatesOn={legality.rotatesOn} />
        )}
      </td>
      <td className="py-2.5 pr-4 text-center">
        {!cardData ? (
          <LegalityBadge status={null} />
        ) : legality.banned ? (
          <LegalityBadge status="banned" />
        ) : (
          <LegalityBadge status={legality.infinity} />
        )}
      </td>
    </tr>
  )
}

// Core and Infinity legality of the deck: a verdict per format, then every card name of the list.
// results: legalityResults() rows; sets: LorcanaJSON's set data, which says what Core allows
// (empty until the card data has loaded).
export function LegalityPanel({ results, sets }) {
  const { totalNames, coreIllegalNames, infIllegalNames, rotationRiskNames, rotationDate, notFoundNames, coreLegal, infLegal } = legalitySummary(results)
  const coreSets = coreLegalSets(sets)
  return (
    <div className="mt-6 space-y-6">
      <div className="grid grid-cols-2 gap-3">
        <FormatSummary format="Core" legal={coreLegal} illegalNames={coreIllegalNames} totalNames={totalNames} footnote={coreSets.length > 0 && `Sets ${coreSets[0]}–${coreSets.at(-1)} currently legal`}>
          {rotationRiskNames > 0 && (
            <p className="text-xs text-yellow-700 mt-0.5">
              ⚠ {rotationRiskNames} name{rotationRiskNames !== 1 ? 's rotate' : ' rotates'} out of Core on {longDate(rotationDate)}
            </p>
          )}
        </FormatSummary>
        <FormatSummary format="Infinity" legal={infLegal} illegalNames={infIllegalNames} totalNames={totalNames} footnote="All sets · banned cards excluded" />
      </div>

      {notFoundNames > 0 && (
        <p className="text-xs text-gray-400">
          {notFoundNames} card name{notFoundNames !== 1 ? 's' : ''} not recognized. Check the spelling or subtitle.
        </p>
      )}

      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="py-2 pl-4 pr-2 text-left text-xs font-semibold text-gray-500 w-10">Qty</th>
              <th className="py-2 pr-4 text-left text-xs font-semibold text-gray-500">Card</th>
              <th className="py-2 pr-4 text-left text-xs font-semibold text-gray-500 hidden sm:table-cell">Set</th>
              <th className="py-2 pr-4 text-center text-xs font-semibold text-gray-500 w-24">Core</th>
              <th className="py-2 pr-4 text-center text-xs font-semibold text-gray-500 w-24">Infinity</th>
            </tr>
          </thead>
          <tbody>
            {results.map((result, i) => <LegalityRow key={i} result={result} sets={sets} />)}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-gray-400">
        {rotationDate && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block px-1.5 py-0.5 rounded bg-yellow-50 text-yellow-800 border border-yellow-200 font-semibold text-xs">Legal ⚠</span>
            {rotationNote(rotationDate)}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="inline-block px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 font-semibold text-xs">Banned</span>
          Banned in Infinity
        </span>
        <span>
          Legality data sourced from{' '}
          <a href="https://lorcanajson.org" target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
            lorcanajson.org
          </a>
        </span>
      </div>
    </div>
  )
}
