import { InkIcons } from '../InkIcons'
import { TablePanel } from './Panel'

const NUMBER = 'px-4 py-2 text-right font-mono tabular-nums'
const LAST_NUMBER = `${NUMBER} text-gray-500 hidden sm:table-cell`

const STATS = {
  metaShare: { label: '% of Meta', value: a => a.metaShare },
  winRate: { label: 'Win Rate', value: a => a.winRate },
}

// Archetypes with their meta share, win rate and games. `lead` ('metaShare'
// | 'winRate') is the stat the list is ranked by, shown first.
export function ArchetypeTable({ title, archetypes, lead }) {
  if (archetypes.length === 0) return null
  const stats = lead === 'winRate' ? [STATS.winRate, STATS.metaShare] : [STATS.metaShare, STATS.winRate]
  return (
    <TablePanel title={title} columns={['Archetype', ...stats.map(s => s.label), 'Games']}>
      {archetypes.map(a => (
        <tr key={a.key} className="border-t border-gray-100">
          <td className="px-4 py-2">
            <div className="flex items-center gap-2">
              <InkIcons colors={a.colors} size={24} pair />
              <span>{a.name}</span>
            </div>
          </td>
          {stats.map(s => <td key={s.label} className={NUMBER}>{s.value(a).toFixed(1)}%</td>)}
          <td className={LAST_NUMBER}>{a.gamesPlayed.toLocaleString()}</td>
        </tr>
      ))}
    </TablePanel>
  )
}

// The focused deck's signature cards: win rate with the card, and the share
// of the archetype's lists that run it.
export function SignatureCardTable({ title, cards }) {
  if (cards.length === 0) return null
  return (
    <TablePanel title={title} columns={['Card', 'Win Rate With', 'Presence']}>
      {cards.map(c => (
        <tr key={c.cardId} className="border-t border-gray-100">
          <td className="px-4 py-2">{c.name}</td>
          <td className={NUMBER}>{c.winRateWith.toFixed(1)}%</td>
          <td className={LAST_NUMBER}>{(c.presence * 100).toFixed(1)}%</td>
        </tr>
      ))}
    </TablePanel>
  )
}
