import { InkIcon } from '../InkIcons'
import { matchupCellStyle, matchupCellText } from '../../lib/streamView'
import { CamPanel, CamPanelHeading, BreakHeading } from './ViewChrome'

// The linked event's ink pairs against each other (buildMatchupsSnapshot):
// each row pair's match win rate against each column pair, colored by
// matchupCellStyle; the last column is the pair against the whole field,
// mirrors left out. Framed over the gameplay cam like the metagame, or bare
// on the break screen.
export function MatchupsPanel({ matchups, note, framed, edge }) {
  const { pairs, cells } = matchups
  const grid = (
    <table className="w-full h-full table-fixed border-separate border-spacing-1.5">
      <thead>
        <tr className="h-16">
          <th className="w-[150px]" />
          {pairs.map((p, j) => (
            <th key={j}><span className="inline-flex gap-0.5">{p.inks.map(ink => <InkIcon key={ink} color={ink} size={30} />)}</span></th>
          ))}
          <th className="text-lg uppercase tracking-widest text-(--accent) font-normal">vs field</th>
        </tr>
      </thead>
      <tbody>
        {pairs.map((p, i) => (
          <tr key={i}>
            <th className="text-left">
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex gap-0.5">{p.inks.map(ink => <InkIcon key={ink} color={ink} size={34} />)}</span>
                <span className="text-lg tabular-nums text-(--on-fill)/60 font-normal">{p.players}</span>
              </span>
            </th>
            {cells[i].map((rec, j) => (
              <td key={j} className={`text-center text-2xl tabular-nums rounded ${i === j ? 'text-(--on-fill)/40' : ''}`} style={i === j ? {} : matchupCellStyle(rec)}>
                {i === j ? 'mirror' : matchupCellText(rec)}
              </td>
            ))}
            <td className="text-center text-2xl tabular-nums text-(--accent) rounded border-2 border-(--accent)/40">{matchupCellText(p)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  if (framed) {
    return (
      <CamPanel edge={edge}>
        <CamPanelHeading title="Matchups" sub={<>Through {matchups.round}</>} />
        <div className="flex-1 min-h-0 px-8 pb-6 pt-2">{grid}</div>
      </CamPanel>
    )
  }
  return (
    <>
      <BreakHeading title="Matchups" sub={<>Match win rate through {matchups.round}</>} note={note} />
      <div style={{ width: 1500, height: 64 + pairs.length * 72 }}>{grid}</div>
    </>
  )
}
