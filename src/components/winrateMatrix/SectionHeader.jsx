// A collapsible section title with a one-line explanation of what the
// section is for, shown whether or not the section is open.
export function SectionHeader({ title, description, open, onToggle }) {
  return (
    <>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-3 border-b-2 border-gray-900 hover:border-forge transition-colors group"
      >
        <span className="font-display text-xl font-medium uppercase tracking-wide text-gray-900">{title}</span>
        <svg className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <p className="mt-2 text-sm text-gray-500">{description}</p>
    </>
  )
}
