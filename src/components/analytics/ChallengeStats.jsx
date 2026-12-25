import { CardLink } from '../CardLink'
import { challengerRows, defenderRows } from '../../lib/cardStatTables'
import { Section } from './StatTables'

function CrossGameChallengers({ games, cardHref }) {
  const rows = challengerRows(games)
  if (!rows.length) return null

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Challenger Stats</h3>
      <div className="text-sm">
        <div className="grid grid-cols-5 sm:grid-cols-[1fr_3rem_3rem_3rem_3rem_4rem] text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1 gap-2">
          <span className="max-sm:hidden">Character</span>
          <span className="text-center">Total</span>
          <span className="text-center text-emerald-600">Survived</span>
          <span className="text-center text-yellow-600">Traded</span>
          <span className="text-center text-red-500">No kill</span>
          <span className="text-right text-emerald-600">Surv%</span>
        </div>
        {rows.map(r => {
          const pct = Math.round((r.survived / r.challenged) * 100)
          return (
            <div key={r.name} className="grid grid-cols-5 sm:grid-cols-[1fr_3rem_3rem_3rem_3rem_4rem] items-center gap-2 py-1.5 border-b border-gray-100 last:border-0">
              <CardLink name={r.name} href={cardHref?.(r.name)} className="text-gray-800 truncate max-sm:col-span-full" />
              <span className="text-center font-bold text-gray-700">{r.challenged}</span>
              <span className="text-center font-semibold text-emerald-600">{r.survived || '—'}</span>
              <span className="text-center font-semibold text-yellow-600">{r.traded || '—'}</span>
              <span className="text-center font-semibold text-red-500">{r.banishedNoKill || '—'}</span>
              <span className={`text-xs font-bold text-right ${pct >= 75 ? 'text-emerald-600' : pct >= 50 ? 'text-gray-600' : 'text-red-500'}`}>{pct}%</span>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-gray-400 mt-1.5">Cards with 2+ challenges shown · Surv% = attacker survived</p>
    </div>
  )
}

function CrossGameDefenders({ games, cardHref }) {
  const rows = defenderRows(games)
  if (!rows.length) return null

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Your Characters as Defenders</h3>
      <div className="text-sm">
        <div className="grid grid-cols-4 sm:grid-cols-[1fr_3rem_3rem_3rem_3rem] text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1 gap-2">
          <span className="max-sm:hidden">Character</span>
          <span className="text-center">Targeted</span>
          <span className="text-center text-emerald-600">Tanked</span>
          <span className="text-center text-yellow-600">1-shot</span>
          <span className="text-center text-red-500">Multi</span>
        </div>
        {rows.map(r => (
          <div key={r.name} className="grid grid-cols-4 sm:grid-cols-[1fr_3rem_3rem_3rem_3rem] items-center gap-2 py-1.5 border-b border-gray-100 last:border-0">
            <CardLink name={r.name} href={cardHref?.(r.name)} className="text-gray-800 truncate max-sm:col-span-full" />
            <span className="text-center font-bold text-gray-700">{r.timesTargeted}</span>
            <span className="text-center font-semibold text-emerald-600">{r.tanked || '—'}</span>
            <span className="text-center font-semibold text-yellow-600">{r.killedInOne || '—'}</span>
            <span className="text-center font-semibold text-red-500">{r.killedMultiple || '—'}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-400 mt-1.5">Targeted 2+ times · Tanked = survived · 1-shot = banished in one · Multi = required 2+</p>
    </div>
  )
}

export function ChallengeStats({ filteredGames, subtitle, cardHref }) {
  const hasChallenges = filteredGames.some(g => (g.challenges ?? []).length > 0)
  if (!hasChallenges) return null
  return (
    <Section collapsible defaultOpen title="Challenge Stats" subtitle={subtitle}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-1">
        <CrossGameChallengers cardHref={cardHref} games={filteredGames} />
        <CrossGameDefenders cardHref={cardHref} games={filteredGames} />
      </div>
    </Section>
  )
}
