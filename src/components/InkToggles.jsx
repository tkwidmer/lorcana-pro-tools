import { InkIcon } from './InkIcons'
import { VALID_INKS } from '../lib/inkColors'

// One toggle per ink; `inks` is the selection, deep-linked as ?ink=.
export function InkToggles({ inks, onChange }) {
  return (
    <div className="flex gap-1">
      {VALID_INKS.map((ink) => (
        <button
          key={ink}
          type="button"
          aria-pressed={inks.includes(ink)}
          onClick={() => onChange(inks.includes(ink) ? inks.filter((i) => i !== ink) : [...inks, ink])}
          className={`p-1 rounded border-2 transition-opacity ${inks.includes(ink) ? 'border-forge bg-forge-soft' : 'border-transparent opacity-40 hover:opacity-80'}`}
        >
          <InkIcon color={ink} size={24} label={ink.charAt(0).toUpperCase() + ink.slice(1)} />
        </button>
      ))}
    </div>
  )
}
