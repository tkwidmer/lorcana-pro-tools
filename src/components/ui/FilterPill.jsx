// A filter choice: ink-black when it is the current one, gray otherwise.
// `size` is the vertical padding: 'sm' for toggles beside a table, 'md' for
// a page's main filters.
const SIZES = { sm: 'py-1.5', md: 'py-2' }

export function FilterPill({ active = false, size = 'sm', className = '', ...props }) {
  if (!SIZES[size]) throw new Error(`Unknown FilterPill size: ${size}`)
  return (
    <button
      className={`px-3 ${SIZES[size]} rounded-lg text-sm font-medium transition-colors ${
        active ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      } ${className}`.trimEnd()}
      {...props}
    />
  )
}

// One FilterPill per `{ id, label }` option; the one whose id is `value` is active.
export function FilterPills({ options, value, onChange, size }) {
  return options.map(opt => (
    <FilterPill key={opt.id} size={size} active={value === opt.id} onClick={() => onChange(opt.id)}>
      {opt.label}
    </FilterPill>
  ))
}
