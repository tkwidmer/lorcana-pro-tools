import { InkIcon } from '../InkIcons'
import { inkFill } from '../../lib/decklistShared'
import { metaSlices } from '../../lib/streamMeta'
import { metaRowLayout } from '../../lib/streamView'
import { CamPanel, CamPanelHeading, BreakHeading } from './ViewChrome'

// The tournament's metagame (metaSlices over the panel's text): one bar per
// ink pair, largest first, in its two colors (inkFill, as the Inspector paints
// a deck), the share and the deck count beside it. Framed over the gameplay
// cam or bare on the break screen. Type and row height step down as the list
// grows (metaRowLayout).
export function MetaPanel({ state, note, framed, edge }) {
  const meta = metaSlices(state.metaText, state.metaPlayers)
  if (!meta) return null
  const n = meta.slices.length
  const { size, rowH, barH, icon } = metaRowLayout(n)
  const max = Math.max(...meta.slices.map(sl => sl.share))
  const players = meta.players && <>{meta.players} players</>
  const body = (
    <div className="flex flex-col justify-center w-full h-full px-14">
      {meta.slices.map(sl => (
        <div key={sl.name} className="flex items-center gap-5" style={{ height: rowH }}>
          <span className="flex gap-1 w-[72px] shrink-0">{sl.inks.map(ink => <InkIcon key={ink} color={ink} size={icon} />)}</span>
          <span className={`${size} uppercase tracking-wide leading-none truncate w-[340px] shrink-0`}>{sl.name}</span>
          <div className="flex-1 bg-(--on-fill)/10 overflow-hidden" style={{ height: barH }}>
            <div className="h-full" style={{ width: `${(sl.share / max) * 100}%`, ...inkFill(sl.inks) }} />
          </div>
          <span className={`${size} tabular-nums text-(--accent) w-[90px] text-right`}>{Math.round(sl.share * 100)}%</span>
          <span className="text-xl tabular-nums text-(--on-fill)/60 w-[56px] text-right">{sl.count ?? ''}</span>
        </div>
      ))}
    </div>
  )
  if (framed) {
    return (
      <CamPanel edge={edge}>
        <CamPanelHeading title="Metagame" sub={players} />
        <div className="flex-1 min-h-0">{body}</div>
      </CamPanel>
    )
  }
  return (
    <>
      <BreakHeading title="Metagame" sub={players} note={note} />
      <div style={{ width: 1500, height: n * rowH }}>{body}</div>
    </>
  )
}
