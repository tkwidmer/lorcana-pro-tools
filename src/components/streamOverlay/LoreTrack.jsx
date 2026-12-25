import { WINNING_LORE } from '../../lib/streamOverlay'
import { SIDE_WIDTH, TRACK_WIDTH, TRACK_ROW_H } from '../../lib/streamView'

// The alternate lore display: a full-height strip against the column's inner
// edge, WIN at the top, 20 down to START, with the accent marker climbing to
// the player's lore (held at 20 beyond it, pulsing there as the cue to tap the
// game win, as the big number does).
export function LoreTrack({ lore, side }) {
  const at = Math.min(lore, WINNING_LORE)
  const rows = Array.from({ length: WINNING_LORE + 1 }, (_, i) => WINNING_LORE - i)
  return (
    <div
      className={`absolute top-0 bottom-0 bg-(--fill) border-(--accent) ${side === 'left' ? 'border-r-4' : 'border-l-4'}`}
      style={{ width: TRACK_WIDTH, [side]: SIDE_WIDTH }}
      aria-label={`${lore} lore`}
    >
      <div
        className={`absolute left-1/2 -translate-x-1/2 rounded-full bg-(--accent) transition-[top] duration-300 ${lore >= WINNING_LORE ? 'animate-pulse' : ''}`}
        style={{ width: TRACK_ROW_H - 4, height: TRACK_ROW_H - 4, top: (WINNING_LORE - at + 1) * TRACK_ROW_H + 2 }}
      />
      <div className="relative flex items-center justify-center text-xl uppercase tracking-[0.2em] text-(--accent)" style={{ height: TRACK_ROW_H }}>Win</div>
      {rows.map(n => (
        <div
          key={n}
          className={`relative flex items-center justify-center tabular-nums leading-none ${n === 0 ? 'text-sm uppercase tracking-[0.1em]' : 'text-3xl'} ${n === at ? 'text-(--fill)' : 'text-(--on-fill)/60'}`}
          style={{ height: TRACK_ROW_H }}
        >
          {n === 0 ? 'Start' : n}
        </div>
      ))}
    </div>
  )
}
