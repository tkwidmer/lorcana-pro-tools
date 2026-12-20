import { useState } from 'react'
import { Link } from 'react-router-dom'
import { VALID_INKS } from '../lib/inkColors'
import { InkIcons } from './InkIcons'

// A player's scouted inks, for an event Play Hub shows none for: a "+" until
// someone scouts them, then the pair in a dashed ring (never Play Hub's
// solid icons). Tapping opens the six inks; each change saves through
// `onSave(inks)` (sorted; empty clears). `by` is who scouted the pair shown.
export function ScoutInks({ inks, by, signedIn, onSave, className = '' }) {
  const [open, setOpen] = useState(false)
  const selected = inks ?? []
  const toggle = (ink) => onSave((selected.includes(ink) ? selected.filter((i) => i !== ink)
    : selected.length >= 2 ? [selected[1], ink] : [...selected, ink]).sort())
  return (
    <span className={`relative inline-flex ${className}`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        title={selected.length ? `Scouted by ${by}. Tap to change.` : 'Scout this player\'s inks'}
        className="inline-flex items-center rounded-full border border-dashed border-gray-400 px-1 py-0.5 text-xs leading-none text-gray-500 hover:border-gray-900 hover:text-gray-900">
        {selected.length ? <InkIcons colors={selected} size={14} /> : '+'}
      </button>
      {open && (
        <span className="absolute left-0 top-full z-10 mt-1 flex items-center gap-1 whitespace-nowrap rounded-lg border border-gray-200 bg-white p-1.5 font-normal shadow-lg">
          {signedIn ? VALID_INKS.map((ink) => (
            <button key={ink} type="button" aria-pressed={selected.includes(ink)} title={ink.charAt(0).toUpperCase() + ink.slice(1)} onClick={() => toggle(ink)}
              className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${selected.includes(ink) ? 'border-gray-900 bg-gray-50' : 'border-transparent opacity-40 hover:opacity-80'}`}>
              <img src={`/ink/${ink}.png`} alt={ink} className="h-5 w-5" />
            </button>
          )) : <Link to="/login" className="px-1 text-xs text-forge-ink hover:underline">Log in to scout inks</Link>}
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="px-1 text-gray-400 hover:text-gray-900">×</button>
        </span>
      )}
    </span>
  )
}
