import { useState } from 'react'
import { CardLink } from '../CardLink'
import { Chevron } from './Chevron'
import { cardStatLists, effectRows, impactRows, impactTags } from '../../lib/cardStatTables'

// The collapsible section shared by the personal analysis blocks, and the Card Stats tables.

export function Section({ title, subtitle, children, collapsible, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  if (!collapsible) {
    return (
      <div className="mb-8">
        <div className="mb-3">
          <h2 className="text-base font-bold text-gray-900">{title}</h2>
          {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        {children}
      </div>
    )
  }
  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between py-3 border-b-2 border-gray-900 hover:border-forge transition-colors group"
      >
        <div className="text-left">
          <span className="font-display text-base font-medium uppercase tracking-wide text-gray-900">{title}</span>
          {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        <Chevron open={open} className="flex-shrink-0 ml-4" />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  )
}

export function StatTable({ rows, valueKey, emptyText, cardHref }) {
  if (!rows.length) return <p className="text-sm text-gray-400">{emptyText}</p>
  return (
    <div className="font-mono text-sm space-y-0.5">
      {rows.map(c => (
        <div key={c.fullName} className="flex items-center gap-2 py-1 border-b border-gray-100 last:border-0">
          <span className="font-bold text-gray-900 w-8 text-right flex-shrink-0">{c[valueKey]}</span>
          <CardLink name={c.fullName} href={cardHref?.(c.fullName)} className="flex-1 text-gray-700 truncate" />
        </div>
      ))}
    </div>
  )
}

export function MulliganTable({ rows, emptyText, metric = 'sentBack', cardHref }) {
  if (!rows.length) return <p className="text-sm text-gray-400">{emptyText}</p>
  const valueKey = metric === 'kept' ? 'keptCount' : 'sentBackCount'
  return (
    <div className="font-mono text-sm space-y-0.5">
      {rows.map(c => {
        const value = c[valueKey]
        const pct = c.openingHandCount > 0 ? Math.round((value / c.openingHandCount) * 100) : 100
        return (
          <div key={c.fullName} className="flex items-center gap-2 py-1 border-b border-gray-100 last:border-0">
            <span className="font-bold text-gray-900 w-8 text-right flex-shrink-0">{value}</span>
            <CardLink name={c.fullName} href={cardHref?.(c.fullName)} className="flex-1 text-gray-700 truncate" />
            <span className="text-xs text-gray-400 flex-shrink-0">{pct}%</span>
          </div>
        )
      })}
    </div>
  )
}

function MultiCopyBucketCell({ count, wins, colorClass }) {
  if (count === 0) return <span className="text-center text-gray-300">—</span>
  const winPct = Math.round((wins / count) * 100)
  return (
    <span className="text-center">
      <span className={`font-semibold ${colorClass}`}>{count}</span>
      <span className="text-xs text-gray-400"> ({winPct}% W)</span>
    </span>
  )
}

export function MultiCopyMulliganTable({ rows, emptyText, cardHref }) {
  if (!rows.length) return <p className="text-sm text-gray-400">{emptyText}</p>
  return (
    <div className="text-sm">
      <div className="grid grid-cols-4 sm:grid-cols-[1fr_5rem_6rem_6rem_6rem] text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1 gap-2">
        <span className="max-sm:hidden">Card</span>
        <span className="text-center">2+ Copies</span>
        <span className="text-center text-emerald-500">Kept Both</span>
        <span className="text-center text-amber-500">Split</span>
        <span className="text-center text-red-500">Sent Both</span>
      </div>
      {rows.map(c => (
        <div key={c.fullName} className="grid grid-cols-4 sm:grid-cols-[1fr_5rem_6rem_6rem_6rem] items-center gap-2 py-1.5 border-b border-gray-100 last:border-0">
          <CardLink name={c.fullName} href={cardHref?.(c.fullName)} className="text-gray-700 truncate max-sm:col-span-full" />
          <span className="text-center font-bold text-gray-900">{c.games}</span>
          <MultiCopyBucketCell count={c.keptAll} wins={c.keptAllWins} colorClass="text-emerald-600" />
          <MultiCopyBucketCell count={c.split} wins={c.splitWins} colorClass="text-amber-600" />
          <MultiCopyBucketCell count={c.sentAll} wins={c.sentAllWins} colorClass="text-red-500" />
        </div>
      ))}
    </div>
  )
}

export function DrawEffectsTable({ games, cardHref }) {
  const rows = effectRows(games)

  if (!rows.length) return <p className="text-sm text-gray-400">No effect data in these gamelogs.</p>

  return (
    <div className="text-sm">
      <div className="grid grid-cols-7 max-sm:text-[10px] max-sm:tracking-normal sm:grid-cols-[1fr_repeat(7,3rem)] text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1 gap-2">
        <span className="max-sm:hidden">Card</span>
        <span className="text-center text-blue-500">Draw</span>
        <span className="text-center text-purple-500">Discard</span>
        <span className="text-center text-amber-500">+Ink</span>
        <span className="text-center text-red-500">Remove</span>
        <span className="text-center text-orange-500">Exert</span>
        <span className="text-center text-teal-500">Recover</span>
        <span className="text-center text-pink-500">±Stat</span>
      </div>
      {rows.map(c => (
        <div key={c.fullName} className="grid grid-cols-7 sm:grid-cols-[1fr_repeat(7,3rem)] items-center gap-2 py-1.5 border-b border-gray-100 last:border-0">
          <CardLink name={c.fullName} href={cardHref?.(c.fullName)} className="text-gray-700 truncate max-sm:col-span-full" />
          <span className="text-center font-semibold text-blue-500">{c.effectDraws || '—'}</span>
          <span className="text-center font-semibold text-purple-500">{c.oppForcedDiscards || '—'}</span>
          <span className="text-center font-semibold text-amber-500">{c.extraInks || '—'}</span>
          <span className="text-center font-semibold text-red-500">{c.effectRemovals || '—'}</span>
          <span className="text-center font-semibold text-orange-500">{c.exerts || '—'}</span>
          <span className="text-center font-semibold text-teal-500">{c.cardsRecovered || '—'}</span>
          <span className="text-center font-semibold text-pink-500">{c.statModifiers || '—'}</span>
        </div>
      ))}
      <p className="text-xs text-gray-400 mt-1.5">Draw = effect draws · Discard = forced opp discards · +Ink = extra ink · Remove = banished/inkwelled · Exert = opp exerted · Recover = from discard · ±Stat = stat buffs/debuffs</p>
    </div>
  )
}

export function ImpactTable({ games, order, cardHref }) {
  const rows = impactRows(games, order)

  if (!rows.length) return <p className="text-sm text-gray-400">Not enough data (need 3+ plays per card).</p>

  return (
    <div className="font-mono text-sm space-y-0.5">
      {rows.map(c => {
        const tags = impactTags(c)
        return (
          <div key={c.fullName} className="flex max-sm:flex-wrap items-center gap-2 py-1 border-b border-gray-100 last:border-0">
            <span className="font-bold text-gray-900 w-8 text-right flex-shrink-0">{c.playedCount}</span>
            <CardLink name={c.fullName} href={cardHref?.(c.fullName)} className="flex-1 text-gray-700 truncate" />
            <span className="text-xs text-gray-400 flex-shrink-0 text-right whitespace-nowrap max-sm:basis-full max-sm:whitespace-normal max-sm:text-left max-sm:pl-10">
              {tags.length ? tags.join(' · ') : 'no impact tracked'}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function DeckStats({ filteredGames, subtitle, cardHref }) {
  const { topPlayed, topInked, topLore, topSentBack, topKept, multiCopyMulligan } = cardStatLists(filteredGames)

  return (
    <Section collapsible defaultOpen title="Card Stats" subtitle={subtitle}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-1">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Most Played</h3>
          <StatTable cardHref={cardHref} rows={topPlayed} valueKey="playedCount" emptyText="No plays recorded." />
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Most Inked</h3>
          <StatTable cardHref={cardHref} rows={topInked} valueKey="inkedCount" emptyText="No inks recorded." />
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Most Mulliganed</h3>
          <p className="text-xs text-gray-400 mb-1.5">Games fully mulliganed · % of games card was in opening hand</p>
          <MulliganTable cardHref={cardHref} rows={topSentBack} emptyText="No mulligan data." metric="sentBack" />
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Most Kept</h3>
          <p className="text-xs text-gray-400 mb-1.5">Games at least one copy kept · % of games card was in opening hand</p>
          <MulliganTable cardHref={cardHref} rows={topKept} emptyText="No mulligan data." metric="kept" />
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Most Lore Gained</h3>
          <StatTable cardHref={cardHref} rows={topLore} valueKey="loreGained" emptyText="No quest data in these gamelogs." />
        </div>
      </div>
      {multiCopyMulligan.length > 0 && (
        <div className="mt-6 pt-5 border-t border-gray-100">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">Multi-Copy Mulligan</h3>
          <p className="text-xs text-gray-400 mb-2">Games where 2+ copies were in your opening hand: kept both, split (one kept, one sent) or sent both back, with the win rate for each</p>
          <MultiCopyMulliganTable cardHref={cardHref} rows={multiCopyMulligan} emptyText="No multi-copy mulligan data." />
        </div>
      )}
      {filteredGames.length > 1 && (
        <div className="mt-6 pt-5 border-t border-gray-100">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Card Effects</h3>
          <DrawEffectsTable cardHref={cardHref} games={filteredGames} />
        </div>
      )}
      {filteredGames.length > 1 && (
        <div className="mt-6 pt-5 border-t border-gray-100">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">Most Impactful Cards</h3>
              <p className="text-xs text-gray-400 mb-2">Plays · score: lore + draws + kills + removal + sings</p>
              <ImpactTable cardHref={cardHref} games={filteredGames} order="desc" />
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">Least Impactful Cards</h3>
              <p className="text-xs text-gray-400 mb-2">Plays · score: lore + draws + kills + removal + sings</p>
              <ImpactTable cardHref={cardHref} games={filteredGames} order="asc" />
            </div>
          </div>
        </div>
      )}
    </Section>
  )
}
