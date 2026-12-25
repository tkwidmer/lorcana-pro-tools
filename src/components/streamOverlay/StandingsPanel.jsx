import { standingsColumns } from '../../lib/streamView'
import { CamPanel, CamPanelHeading, BreakHeading } from './ViewChrome'

// Standings snapshot: the top of the field in two columns, rank / name /
// record / points. Framed over the gameplay cam like the metagame, or bare
// on the break screen.
export function StandingsPanel({ standings, note, framed, edge }) {
  const columns = standingsColumns(standings)
  const caption = <>After {standings.round} · {standings.players} players</>
  if (framed) {
    return (
      <CamPanel edge={edge}>
        <CamPanelHeading title="Standings" sub={caption} />
        <div className="flex-1 min-h-0 flex items-center gap-12 px-12">
          {columns.map((rows, c) => (
            <div key={c} className="flex-1 min-w-0 space-y-8">
              {rows.map(r => <StandingsRow key={r.rank} r={r} />)}
            </div>
          ))}
        </div>
      </CamPanel>
    )
  }
  return (
    <>
      <BreakHeading title="Standings" sub={caption} note={note} />
      <div className="flex gap-16">
        {columns.map((rows, c) => (
          <div key={c} className="w-[620px] space-y-1.5">
            {rows.map(r => <StandingsRow key={r.rank} r={r} />)}
          </div>
        ))}
      </div>
    </>
  )
}

function StandingsRow({ r }) {
  return (
    <div className="flex items-baseline gap-4 border-b border-(--on-fill)/10 pb-1">
      <span className="w-12 text-3xl text-(--accent) tabular-nums text-right">{r.rank}</span>
      <span className="flex-1 min-w-0 text-3xl uppercase tracking-wide truncate">{r.name}</span>
      <span className="text-2xl text-(--on-fill)/70 tabular-nums tracking-widest">{r.record}</span>
      <span className="w-14 text-2xl tabular-nums text-right">{r.points ?? ''}</span>
    </div>
  )
}
