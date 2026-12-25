import { Chevron } from './Chevron'

// A top-level collapsible section of the Analytics page. The page holds the
// open state, so a section hidden by a filter comes back as it was left.
// `actions` sit beside the arrow and must stop their own click from toggling.
export function PageSection({ title, open, onToggle, actions, children }) {
  return (
    <div className="mb-4">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between py-3 border-b-2 border-gray-900 hover:border-forge transition-colors group"
      >
        <span className="font-display text-xl font-medium uppercase tracking-wide text-gray-900">{title}</span>
        {actions ? (
          <div className="flex items-center gap-2 flex-shrink-0">
            {actions}
            <Chevron open={open} />
          </div>
        ) : <Chevron open={open} />}
      </button>
      {open && <div className="mt-6">{children}</div>}
    </div>
  )
}
