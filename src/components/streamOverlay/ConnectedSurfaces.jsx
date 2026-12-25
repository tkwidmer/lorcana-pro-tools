const SURFACE_LABELS = [['view', 'OBS overlay'], ['control', 'Player controller'], ['notes', 'Caster notes']]

// Who is on this table's channel right now, from realtime presence: the OBS
// view in red when none is connected, so a dropped Browser Source shows here
// before it shows on stream.
export function ConnectedSurfaces({ present }) {
  return (
    <p className="mb-6 flex flex-wrap gap-x-6 gap-y-1 text-xs font-semibold uppercase tracking-widest">
      {SURFACE_LABELS.map(([surface, label]) => {
        const n = present.filter(p => p === surface).length
        const color = n > 0 ? 'text-emerald-600' : surface === 'view' ? 'text-red-600' : 'text-gray-500'
        return <span key={surface} className={color}>{label}: {n > 0 ? `connected${n > 1 ? ` ×${n}` : ''}` : 'not connected'}</span>
      })}
    </p>
  )
}
