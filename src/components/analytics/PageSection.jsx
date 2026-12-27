import { Chevron } from './Chevron'

// A top-level collapsible section of the Analytics page. The page holds the
// open state, so a section hidden by a filter comes back as it was left.
// The title is the toggle button and its click area is stretched over the whole
// header row; `actions` are buttons of their own beside it, raised above that
// area, never inside the toggle (a button cannot hold a button).
export function PageSection({ title, open, onToggle, actions, children }) {
  return (
    <div className="mb-4">
      <div className="relative flex items-center gap-2 py-3 border-b-2 border-gray-900 hover:border-forge transition-colors">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex-1 text-left font-display text-xl font-medium uppercase tracking-wide text-gray-900 after:absolute after:inset-0"
        >
          {title}
        </button>
        {actions && <div className="relative flex items-center gap-2 flex-shrink-0">{actions}</div>}
        <Chevron open={open} className="flex-shrink-0" />
      </div>
      {open && <div className="mt-6">{children}</div>}
    </div>
  )
}
