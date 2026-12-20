import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './ui/Button'
import { Input } from './ui/Field'
import { InkIcons } from './InkIcons'
import { InkToggles } from './InkToggles'
import { DeckListCard, DeckActions } from './DeckListCard'
import { CardGrid } from './CardGrid'
import { toSimpleName } from '../lib/cardAnalysis'
import { resolveColors } from '../lib/inkColors'
import { deckStats, CURVE_LABELS, cardUsage, deckField, archetypeField, deckEntries, hasInks } from '../lib/worldsHub'

// The decklist views of the Worlds and DLC hubs, over deckSummary() decks.

const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(0)}%` : '—')

function CostCurve({ curve }) {
  const max = Math.max(...curve, 1)
  return (
    <div className="flex items-end gap-2 h-28">
      {curve.map((n, i) => (
        <div key={CURVE_LABELS[i]} className="flex-1 flex flex-col items-center justify-end h-full">
          <span className="text-xs font-mono text-gray-700">{n || ''}</span>
          <div className="w-full max-w-12 bg-forge rounded-t" style={{ height: `${(n / max) * 70}%`, minHeight: 2 }} />
          <span className="text-xs text-gray-500 mt-1">{CURVE_LABELS[i]}</span>
        </div>
      ))}
    </div>
  )
}

export function DeckView({ deck, cardIndex }) {
  const [view, setView] = useState('cards')
  const entries = deckEntries(deck, cardIndex)
  const stats = deckStats(entries)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-500">
        <span><b className="text-gray-900">{stats.cards}</b> cards</span>
        <span><b className="text-gray-900">{stats.inkable}</b> inkable</span>
        {stats.avgCost != null && <span>avg cost <b className="text-gray-900">{stats.avgCost.toFixed(2)}</b></span>}
        {Object.entries(stats.kinds).filter(([, n]) => n).map(([k, n]) => <span key={k}>{k} <b className="text-gray-900">{n}</b></span>)}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant={view === 'cards' ? 'primary' : 'secondary'} onClick={() => setView('cards')}>Cards</Button>
        <Button size="sm" variant={view === 'list' ? 'primary' : 'secondary'} onClick={() => setView('list')}>List</Button>
        {view === 'cards' && <DeckActions entries={entries} />}
      </div>
      <CostCurve curve={stats.curve} />
      {view === 'cards' ? <CardGrid entries={entries} /> : <div className="max-w-md"><DeckListCard title="Decklist" entries={entries} /></div>}
    </div>
  )
}

// Ink pairs / Archetypes, on Metagame and Decklists; deep-linked as ?by=archetype.
export function GroupBySwitch({ value, onChange, className = '' }) {
  return (
    <div className={`flex gap-1 ${className}`}>
      <Button size="sm" variant={value === 'inks' ? 'primary' : 'secondary'} onClick={() => onChange('inks')}>Ink pairs</Button>
      <Button size="sm" variant={value === 'archetype' ? 'primary' : 'secondary'} onClick={() => onChange('archetype')}>Archetypes</Button>
    </div>
  )
}

// Every card in the format, by how many decks run it; with a Top 8, how many
// of the Top 8's decks do.
export function TopCardsTab({ decks, top8Decks, cardIndex, search, onSearchChange, inks, onInksChange }) {
  const rows = useMemo(() => cardUsage(decks).map((r) => ({ ...r, inks: resolveColors([cardIndex.get(toSimpleName(r.name))?.color]) })), [decks, cardIndex])
  const top8 = useMemo(() => top8Decks && new Map(cardUsage(top8Decks).map((r) => [r.name, r.decks])), [top8Decks])
  const term = search.trim().toLowerCase()
  const shown = rows.filter((r) => (!term || r.name.toLowerCase().includes(term)) && (!inks.length || r.inks.some((i) => inks.includes(i))))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search cards" className="max-w-xs" />
        <InkToggles inks={inks} onChange={onInksChange} />
      </div>
      <div className="border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left px-4 py-2">Card</th>
              <th className="text-right px-4 py-2">Decks</th>
              <th className="text-right px-4 py-2">Share</th>
              <th className="text-right px-4 py-2" title="Average copies in the decks that run it">Avg copies</th>
              {top8 && <th className="text-right px-4 py-2">Top 8 decks</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.name} className="border-t border-gray-100">
                <td className="px-4 py-2 text-gray-900"><span className="inline-flex items-center gap-2"><InkIcons colors={r.inks} size={16} />{r.name}</span></td>
                <td className="px-4 py-2 text-right font-mono text-gray-900">{r.decks}</td>
                <td className="px-4 py-2 text-right font-mono text-gray-600">{pct(r.decks, decks.length)}</td>
                <td className="px-4 py-2 text-right font-mono text-gray-600">{(r.copies / r.decks).toFixed(1)}</td>
                {top8 && <td className="px-4 py-2 text-right font-mono text-gray-900">{top8.get(r.name) ?? 0}</td>}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={top8 ? 5 : 4} className="px-4 py-6 text-center text-gray-500">No card in this format matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// One format's decklists, grouped by inks, most-played combination first
// (`decks` in the order to show them; `limit` caps how many are drawn).
// Grouped by inks, or with `groupBy` 'archetype' (Core and Infinity, once the
// archetypes are matched) by archetype, unmatched decks by their inks.
export function DecklistsTab({ hasArchetypes, playerHref, limit, decks: allDecks, names, cardIndex, archetypes, groupBy, onGroupByChange, search, onSearchChange, inks, onInksChange }) {
  const term = search.trim().toLowerCase()
  const matching = [...allDecks].filter(([id, d]) => (!term || names.get(id)?.toLowerCase().includes(term)) && hasInks(d, inks))
  const decks = new Map(limit ? matching.slice(0, limit) : matching)
  const byArchetype = groupBy === 'archetype' && !!archetypes
  const groupOf = (id, d) => (byArchetype ? archetypes.get(id) ?? `other:${d.inks.join('/')}` : d.inks.join('/'))
  const groups = byArchetype ? archetypeField(decks, archetypes, []) : deckField([...decks.values()])
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        {hasArchetypes && <GroupBySwitch value={groupBy} onChange={onGroupByChange} />}
        <Input type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search players" className="max-w-xs" />
        <InkToggles inks={inks} onChange={onInksChange} />
      </div>
      {hasArchetypes && groupBy === 'archetype' && !archetypes && <p className="text-sm text-gray-500">Matching decks to duels.ink archetypes…</p>}
      {matching.length > decks.size && <p className="text-sm text-gray-500">Showing the first {decks.size} of {matching.length} decks. Search or pick inks to narrow it.</p>}
      {!groups.length && <p className="text-sm text-gray-500">No deck matches.</p>}
      {groups.map((g) => (
        <details key={g.key} open className="group">
          <summary className="cursor-pointer list-none">
            <h2 className="inline-flex items-center gap-2 font-display uppercase tracking-wide text-gray-900 hover:text-forge-ink">
              <span className="text-gray-400 text-sm w-3 transition-transform group-open:rotate-90">▶</span>
              <InkIcons colors={g.inks} size={20} /> <span>{byArchetype ? g.name ?? `${g.inks.join(' / ')} · no archetype` : g.inks.join(' / ')}</span>
              <span className="text-gray-400 font-mono text-sm">{g.players}</span>
            </h2>
          </summary>
          <div className="grid gap-6 xl:grid-cols-2 mt-3">
            {[...decks].filter(([id, d]) => groupOf(id, d) === g.key).map(([id, d]) => (
              <div key={id}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div>
                    <Link to={playerHref(id)} className="font-medium text-gray-900 hover:text-forge-ink">{names.get(id)}</Link>
                    {!byArchetype && archetypes?.get(id) && <div className="text-xs text-gray-500">{archetypes.get(id)}</div>}
                  </div>
                  <DeckActions entries={deckEntries(d, cardIndex)} />
                </div>
                <CardGrid entries={deckEntries(d, cardIndex)} small />
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  )
}
