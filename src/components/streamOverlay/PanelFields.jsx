import { Button } from '../ui/Button'

// Small form pieces the Stream Overlay control panel's cards share.

export const FILE_INPUT = 'text-xs text-gray-600 file:mr-2 file:rounded file:border file:border-gray-900 file:bg-transparent file:px-3 file:py-1.5 file:font-display file:uppercase file:tracking-wider file:text-xs file:text-gray-900 disabled:opacity-40'

export function Labeled({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{label}</span>
      {children}
    </label>
  )
}

export function Kbd({ children }) {
  return <kbd className="rounded border border-gray-300 bg-gray-50 px-1 font-mono text-xs text-gray-700">{children}</kbd>
}

// One choice out of a few as a row of buttons, the current one in forge.
// `options` is [value, label] pairs.
export function ToggleGroup({ label, value, options, onChange, className = 'flex items-center gap-2' }) {
  return (
    <div className={className} role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <Button key={String(option)} size="sm" variant={value === option ? 'primary' : 'secondary'} aria-pressed={value === option} onClick={() => onChange(option)}>{text}</Button>
      ))}
    </div>
  )
}

// Puts something in the slot over the gameplay cam, or takes it off.
export function ShowOnStreamButton({ shown, disabled, onClick }) {
  return (
    <Button size="sm" variant={shown ? 'primary' : 'secondary'} aria-pressed={shown} disabled={disabled} onClick={onClick}>
      {shown ? 'Hide from stream' : 'Show on stream'}
    </Button>
  )
}

// Makes `panel` the break screen's content, or goes back to the pairing.
export function BreakScreenButton({ row, panel, disabled, setField }) {
  const on = row.break_panel === panel
  return (
    <Button size="sm" variant={on ? 'primary' : 'secondary'} aria-pressed={on} disabled={disabled} onClick={() => setField('break_panel', on ? '' : panel)}>
      {on ? 'On the break screen' : 'Put on break screen'}
    </Button>
  )
}

export function Counter({ label, value, onChange }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{label}</div>
      <div className="flex items-stretch border border-gray-300 rounded overflow-hidden">
        <button type="button" onClick={() => onChange(-1)} className="w-14 py-3 text-2xl font-display hover:bg-gray-100" aria-label={`${label} minus one`}>−</button>
        <div className="flex-1 grid place-items-center font-display text-4xl tabular-nums text-gray-900">{value}</div>
        <button type="button" onClick={() => onChange(1)} className="w-14 py-3 text-2xl font-display hover:bg-gray-100" aria-label={`${label} plus one`}>+</button>
      </div>
    </div>
  )
}
