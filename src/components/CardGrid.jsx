import { Link } from 'react-router-dom'
import { cardPath } from '../lib/cardPrintings'

// A deck's cards as images (deckCardEntries() rows), cheapest first, each
// with its copy count and a link to its card page; a name LorcanaJSON doesn't
// know is a plain tile. `small` packs a whole deck into a row or two;
// `className` replaces the grid's classes.
export function CardGrid({ entries, small = false, className }) {
  const sorted = [...entries].sort((a, b) => (a.card?.cost ?? 99) - (b.card?.cost ?? 99) || a.name.localeCompare(b.name))
  return (
    <ul className={className ?? (small ? 'grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-1.5' : 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-3')}>
      {sorted.map((e) => (
        <li key={e.key} className="relative">
          {e.card ? (
            <Link to={cardPath(e.card)} className="block">
              <img src={e.card.images.thumbnail} alt={e.name} loading="lazy" className="w-full rounded-lg border border-gray-200 hover:border-gray-900" />
            </Link>
          ) : (
            <div className="aspect-[5/7] rounded-lg border border-gray-200 bg-gray-50 p-2 text-xs text-gray-600">{e.name}</div>
          )}
          <span className={`absolute rounded bg-gray-900/85 font-display text-white ${small ? 'top-0.5 right-0.5 px-1 text-xs' : 'top-1.5 right-1.5 px-1.5 py-0.5 text-sm'}`}>×{e.count}</span>
        </li>
      ))}
    </ul>
  )
}
