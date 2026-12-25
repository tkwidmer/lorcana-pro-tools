// The down arrow of a collapsible header; rotates when its section is open.
export function Chevron({ open, className = '' }) {
  return (
    <svg className={`w-4 h-4 text-gray-400 transition-transform ${className} ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  )
}
