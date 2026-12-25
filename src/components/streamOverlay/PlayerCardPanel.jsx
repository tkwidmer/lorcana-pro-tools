import { InkIcon } from '../InkIcons'
import { ordinal } from '../../lib/resultsArchive'
import { headToHeadLead } from '../../lib/streamPlayerCard'
import { CamPanel } from './ViewChrome'

const TIER_LABEL = { cut: 'Top cut', day2: 'Day 2' }

// The pair's archive history over the gameplay cam while the panel has it
// shown (between games): each player's majors, top cuts, Day 2s and best
// finishes on their own side, the head-to-head at every archived event
// (side events included) between. The data is the row's `player_card`
// (buildPlayerCard), written by the panel's pairing send: the view has no
// session to query the archive itself.
export function PlayerCardPanel({ state, card, edge }) {
  const { wins, draws, matches } = card.headToHead
  const [a, b] = state.players
  return (
    <CamPanel edge={edge} row>
      <PlayerHalf player={a} history={card.players[0]} align="left" />
      <div className="w-[300px] shrink-0 border-x-4 border-(--accent) flex flex-col items-center px-5 py-8 text-center">
        <div className="text-base uppercase tracking-[0.35em] text-(--on-fill)/60">Head to head</div>
        <div className="mt-1 text-sm uppercase tracking-[0.2em] text-(--on-fill)/50">at archived events</div>
        <div className="mt-6 text-7xl leading-none tabular-nums text-(--accent)">
          {wins[0]}<span className="text-(--on-fill)/40 mx-2">–</span>{wins[1]}
        </div>
        {draws > 0 && <div className="mt-2 text-base uppercase tracking-[0.2em] text-(--on-fill)/50">{draws} draw{draws === 1 ? '' : 's'}</div>}
        <div className="mt-3 text-xl uppercase tracking-wide">{headToHeadLead(card.headToHead, [a.name, b.name])}</div>
        <div className="mt-8 w-full space-y-4">
          {matches.map((m, i) => (
            <div key={i}>
              <div className="text-lg leading-tight">{m.event} {m.year && <span className="text-(--on-fill)/50">{m.year}</span>}</div>
              <div className="text-base text-(--on-fill)/60 uppercase tracking-wide">{m.phase}</div>
              <div className="text-xl text-(--accent)">{m.winner === null ? 'Draw' : `${state.players[m.winner].name}${m.score ? ` ${m.score}` : ''}`}</div>
            </div>
          ))}
        </div>
      </div>
      <PlayerHalf player={b} history={card.players[1]} align="right" />
    </CamPanel>
  )
}

function PlayerHalf({ player, history, align }) {
  const right = align === 'right'
  return (
    <div className={`flex-1 min-w-0 flex flex-col px-8 py-7 ${right ? 'items-end text-right' : 'items-start text-left'}`}>
      <div className="text-5xl uppercase tracking-wide leading-none truncate max-w-full">{player.name}</div>
      <div className={`mt-2 flex items-center gap-3 ${right ? 'flex-row-reverse' : ''}`}>
        <span className="text-2xl text-(--on-fill)/70 tracking-widest">{player.record}</span>
        <span className="flex gap-1.5">{player.inks.map(ink => <InkIcon key={ink} color={ink} size={30} />)}</span>
      </div>
      <div className="mt-7 flex gap-6">
        <Tile
          label="Rating"
          value={history.rating == null ? '—' : history.rating.toLocaleString('en-US')}
          sub={history.rank ? `#${history.rank}` : history.rating == null ? null : 'Provisional'}
          align={align}
        />
        <Tile label="Majors" value={history.majorsPlayed} align={align} />
        <Tile label="Top cuts" value={history.topCutCount} align={align} />
        <Tile label="Day 2s" value={history.dayTwoCount} align={align} />
      </div>
      <div className="mt-7 text-base uppercase tracking-[0.35em] text-(--on-fill)/60">Best finishes</div>
      <div className="mt-2 w-full space-y-2">
        {history.finishes.map((f, i) => (
          <div key={i} className={`flex items-baseline gap-4 ${right ? 'flex-row-reverse' : ''}`}>
            <span className="text-3xl text-(--accent) tabular-nums w-16 shrink-0" style={{ textAlign: align }}>{ordinal(f.rank)}</span>
            <span className="min-w-0">
              <span className="text-2xl leading-tight block truncate">{f.event}</span>
              <span className="text-base text-(--on-fill)/60 uppercase tracking-wide block">
                {[f.year, f.players && `${f.players} players`, f.tier === 'cut' && f.topCutSize && `top ${f.topCutSize}`].filter(Boolean).join(' · ')}
              </span>
              {(f.tier || f.side) && (
                <span className={`mt-1 flex gap-2 ${right ? 'flex-row-reverse' : ''}`}>
                  {f.tier && <span className="text-xs uppercase tracking-[0.2em] px-1.5 py-0.5 bg-(--accent) text-(--fill)">{TIER_LABEL[f.tier]}</span>}
                  {f.side && <span className="text-xs uppercase tracking-[0.2em] px-1.5 py-0.5 border border-(--on-fill)/40 text-(--on-fill)/70">Side event</span>}
                </span>
              )}
            </span>
          </div>
        ))}
        {history.finishes.length === 0 && <div className="text-2xl text-(--on-fill)/50">No finishes on record</div>}
      </div>
    </div>
  )
}

function Tile({ label, value, sub, align }) {
  return (
    <div className="whitespace-nowrap" style={{ textAlign: align }}>
      <div className="text-5xl leading-none tabular-nums text-(--accent)">{value}</div>
      <div className="mt-1 text-sm uppercase tracking-[0.3em] text-(--on-fill)/60">{label}</div>
      {sub && <div className="text-sm uppercase tracking-[0.2em] text-(--on-fill)/40">{sub}</div>}
    </div>
  )
}
