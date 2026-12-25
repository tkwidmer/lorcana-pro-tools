import { InkIcon as BaseInkIcon } from '../InkIcons'
import { INK_LABELS } from '../../lib/coconutFormat'

export function InkIcon({ ink, size = 20 }) {
  return <BaseInkIcon color={ink} size={size} label={INK_LABELS[ink] ?? ink} />
}
