import { coconutCardsByInk, coconutCardImageUrl } from '../../lib/coconutCards'
import { INK_LABELS } from '../../lib/coconutFormat'
import { VALID_INKS } from '../../lib/inkColors'
import { CoconutArtCredit } from '../CoconutArtCredit'
import { InkIcon } from './InkIcon'

const GROUPS = coconutCardsByInk()

// Step 1 of a new deck: the Coconut card it is built around.
export function PickCoconutCardView({ onPick, onCancel }) {
  return (
    <div className="w-full px-6 py-8">
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-medium leading-tight text-gray-900">Choose your Coconut card</h1>
          <p className="text-sm text-gray-500 mt-1">
            Your deck is built around this card's alternate ability, so you can run up to 4 copies of it.
          </p>
          <CoconutArtCredit className="mt-1" />
        </div>
        <button onClick={onCancel} className="text-sm text-gray-400 hover:text-gray-700 underline whitespace-nowrap">
          Cancel
        </button>
      </div>

      <div className="space-y-8">
        {VALID_INKS.map(ink => (
          <div key={ink}>
            <div className="flex items-center gap-2 mb-3">
              <InkIcon ink={ink} />
              <h2 className="text-sm font-semibold text-gray-800">{INK_LABELS[ink]}</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(GROUPS[ink] ?? []).map(cc => (
                <button
                  key={cc.id}
                  onClick={() => onPick(cc.id)}
                  className="text-left border border-gray-200 rounded-lg p-4 hover:border-gray-900 transition-colors flex gap-3"
                >
                  <img src={coconutCardImageUrl(cc.id)} alt="" className="w-16 aspect-[2.5/3.5] object-cover rounded flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-bold text-gray-900">{cc.name}</h3>
                      {cc.inks.map(i => <InkIcon key={i} ink={i} size={14} />)}
                    </div>
                    {cc.version && <p className="text-xs text-gray-500 italic mb-2">"{cc.version}"</p>}
                    <p className="text-xs text-gray-600 whitespace-pre-line">{cc.ability}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
