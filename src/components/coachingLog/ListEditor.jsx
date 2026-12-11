import { Input } from '../ui/Field'

// An editable list of one-line entries with a blank row at the end: typing in
// the blank row adds an entry. `text` reads an item's text and `withText`
// writes it (given undefined for a new item); `lead` renders something before
// an item's input, such as its checkbox.
export function ListEditor({ items, onChange, text, withText, lead, placeholder, label }) {
  const setAt = (i, value) => onChange(i === items.length ? [...items, withText(undefined, value)] : items.map((item, j) => (j === i ? withText(item, value) : item)))

  return (
    <div className="space-y-1.5">
      {[...items, undefined].map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          {lead && (item ? lead(item, i) : <span className="w-4 shrink-0" />)}
          <Input
            aria-label={`${label} ${i + 1}`}
            value={item === undefined ? '' : text(item)}
            placeholder={item === undefined ? placeholder : undefined}
            onChange={e => setAt(i, e.target.value)}
            className="flex-1 min-w-0"
          />
          <button
            type="button"
            aria-label={`Remove ${label} ${i + 1}`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className={`w-6 shrink-0 text-lg leading-none text-gray-500 hover:text-red-600 ${item === undefined ? 'invisible' : ''}`}
          >×</button>
        </div>
      ))}
    </div>
  )
}
