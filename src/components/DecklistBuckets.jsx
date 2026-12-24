import { BUCKET_ORDER, BUCKET_LABEL, countCopies } from '../lib/decklistShared'
import { CardBar } from './DecklistCardBar'

// A decklist's cards under their type headings, as the Decklist Inspector and
// its OBS overlay show them. `buckets` is buildBuckets(); with `onToggle` each
// bar is a button, ringed while its key is in `selectedKeys`.
export function DecklistBuckets({ buckets, selectedKeys, onToggle }) {
  return BUCKET_ORDER.map(type => (
    buckets[type].length > 0 && (
      <div key={type}>
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1">
          {BUCKET_LABEL[type]} ({countCopies(buckets[type])})
        </h3>
        <div className="space-y-0.5">
          {buckets[type].map(entry => (
            <CardBar
              key={entry.key}
              entry={entry}
              selected={selectedKeys?.includes(entry.key)}
              onToggle={onToggle}
            />
          ))}
        </div>
      </div>
    )
  ))
}
