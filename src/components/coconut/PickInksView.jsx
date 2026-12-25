import { useState } from 'react'
import { INK_LABELS, MAX_INKS, toggleInkSelection } from '../../lib/coconutFormat'
import { VALID_INKS } from '../../lib/inkColors'
import { Button } from '../ui/Button'
import { InkIcon } from './InkIcon'

// Step 2 of a new deck: its inks, the Coconut card's own locked in.
export function PickInksView({ coconutCard, onConfirm, onCancel }) {
  const [inks, setInks] = useState(coconutCard.inks)
  const several = coconutCard.inks.length > 1

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-medium leading-tight text-gray-900">Choose your inks</h1>
        <p className="text-sm text-gray-500 mt-1">
          Pick up to {MAX_INKS} ink types. {coconutCard.name}'s{' '}
          {several ? 'inks' : 'ink'}{' '}
          ({coconutCard.inks.map(i => INK_LABELS[i]).join(' and ')}){' '}
          {several ? 'are' : 'is'} locked in.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 mb-8">
        {VALID_INKS.map(ink => {
          const active = inks.includes(ink)
          const locked = coconutCard.inks.includes(ink)
          const disabled = !active && inks.length >= MAX_INKS
          return (
            <button
              key={ink}
              onClick={() => setInks(prev => toggleInkSelection(prev, ink, coconutCard))}
              disabled={locked || disabled}
              className={`flex items-center gap-2 border rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                active ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 text-gray-700 hover:border-gray-500'
              } ${disabled ? 'opacity-40 cursor-not-allowed' : ''} ${locked ? 'cursor-default' : ''}`}
            >
              <InkIcon ink={ink} size={18} />
              {INK_LABELS[ink]}
              {locked && <span className="text-xs opacity-70">(locked)</span>}
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-3">
        <button onClick={onCancel} className="text-sm text-gray-400 hover:text-gray-700 underline">
          ← Back
        </button>
        <Button variant="primary" className="ml-auto" onClick={() => onConfirm(inks)}>
          Continue →
        </Button>
      </div>
    </div>
  )
}
