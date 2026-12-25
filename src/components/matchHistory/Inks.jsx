import { InkIcons } from '../InkIcons'

// A deck's inks at Match History's size, a dash when there are none.
export function Inks({ colors }) {
  return <InkIcons colors={colors} size="w-5 h-5" emptyFallback={<span className="text-gray-400">—</span>} />
}
