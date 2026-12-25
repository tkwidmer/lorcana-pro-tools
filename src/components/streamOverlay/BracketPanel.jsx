import { bracketLayout } from '../../lib/streamView'
import { BreakHeading } from './ViewChrome'

// Bracket snapshot on the break screen: one column per round, boxes sized
// so the biggest round fits the frame (bracketLayout); the winner of each
// match in accent.
export function BracketPanel({ bracket, note }) {
  const { rounds, boxH, size } = bracketLayout(bracket)
  return (
    <>
      <BreakHeading title={bracket.phase} note={note} />
      <div className="flex gap-10 items-stretch" style={{ height: 620 }}>
        {rounds.map((round, ri) => (
          <div key={ri} className="flex flex-col w-[320px]">
            <div className="text-base uppercase tracking-[0.3em] text-(--on-fill)/60 text-center mb-3">{round.label}</div>
            <div className="flex-1 flex flex-col justify-around gap-2">
              {round.matches.map((m, mi) => (
                <div key={mi} style={{ flexGrow: 2 ** ri }} className="flex items-center">
                  <div className={`w-full border-2 border-(--accent)/60 rounded overflow-hidden ${size} uppercase tracking-wide`} style={{ height: boxH }}>
                    {[m.p1, m.p2].map((name, side) => (
                      <div key={side} className={`h-1/2 px-3 flex items-center justify-between gap-2 ${m.winner === side ? 'bg-(--accent) text-(--fill)' : side === 0 ? 'border-b border-(--on-fill)/15' : ''}`}>
                        <span className="truncate">{name ?? (m.bye ? 'Bye' : '—')}</span>
                        {m.winner === side && m.score && <span className="tabular-nums shrink-0">{m.score}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
