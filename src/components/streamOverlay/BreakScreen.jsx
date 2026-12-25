import { InkIcon } from '../InkIcons'
import { OVERLAY_WIDTH, OVERLAY_HEIGHT, timerRemainingMs, breakHeadline, nameSizeClass } from '../../lib/streamOverlay'
import { metaSlices } from '../../lib/streamMeta'
import { themeVars } from '../../lib/streamView'
import { Clock, WinnerRibbon, BrandLockup, BreakHeading } from './ViewChrome'
import { StandingsPanel } from './StandingsPanel'
import { BracketPanel } from './BracketPanel'
import { MetaPanel } from './MetaPanel'
import { MatchupsPanel } from './MatchupsPanel'

const BREAK_NAME_SIZES = [['text-6xl', 16], ['text-5xl', 21], ['text-4xl', 28]]

// Between matches: opaque, the event up top, then whatever the table holds —
// the result of the match that just ended until the next pairing is published
// on RPH and sent over, then the next match (breakHeadline decides). A feature
// match often ends early, so while the round clock has time left it counts
// down here too, so viewers know roughly when the next round starts.
export function BreakScreen({ state, now }) {
  const headline = breakHeadline(state.players)
  const remaining = timerRemainingMs(state, now)
  return (
    <div
      className="relative overflow-hidden bg-(--fill) font-display text-(--on-fill) select-none flex flex-col items-center justify-center gap-10"
      style={{ width: OVERLAY_WIDTH, height: OVERLAY_HEIGHT, ...themeVars(state.theme) }}
    >
      <div className="flex items-center gap-10">
        {state.eventLogoUrl
          ? <img src={state.eventLogoUrl} alt={state.eventName} className="h-48 object-contain" />
          : <div className="text-7xl uppercase tracking-wide">{state.eventName || '\u00A0'}</div>}
        {state.sponsorLogoUrl && <img src={state.sponsorLogoUrl} alt="" className="h-36 object-contain" />}
        {state.sponsor2LogoUrl && <img src={state.sponsor2LogoUrl} alt="" className="h-36 object-contain" />}
      </div>

      {state.breakPanel === 'standings' && state.standings ? (
        <StandingsPanel standings={state.standings} note={state.note} />
      ) : state.breakPanel === 'bracket' && state.bracket ? (
        <BracketPanel bracket={state.bracket} note={state.note} />
      ) : state.breakPanel === 'meta' && metaSlices(state.metaText, state.metaPlayers) ? (
        <MetaPanel state={state} note={state.note} />
      ) : state.breakPanel === 'matchups' && state.matchups ? (
        <MatchupsPanel matchups={state.matchups} note={state.note} />
      ) : (
        <>
          <BreakHeading title={headline.label} sub={state.round} note={state.note} />

          <div className="flex items-center gap-16">
            <BreakPlayer player={state.players[0]} isWinner={headline.winner === 0} />
            <div className={`text-5xl tabular-nums ${headline.score ? 'text-(--on-fill)' : 'text-(--on-fill)/40'}`}>{headline.score ?? 'vs'}</div>
            <BreakPlayer player={state.players[1]} isWinner={headline.winner === 1} />
          </div>
        </>
      )}

      {remaining > 0 && (
        <div className="text-center">
          <div className="text-2xl uppercase tracking-[0.4em] text-(--on-fill)/60">Time left in round</div>
          <div className="text-7xl leading-tight"><Clock ms={remaining} /></div>
        </div>
      )}

      <div className="absolute bottom-6 right-8 flex items-center gap-2">
        <BrandLockup />
      </div>
    </div>
  )
}

function BreakPlayer({ player, isWinner }) {
  return (
    <div className="w-[560px] text-center">
      {/* Fixed-height slot above the name, so nothing moves and both sides stay
          aligned whether or not there's a winner. */}
      <div className="mb-2 h-10 flex items-center justify-center">
        {isWinner && <WinnerRibbon />}
      </div>
      <div className={`h-16 flex items-center justify-center uppercase tracking-wide leading-tight ${nameSizeClass(player.name, BREAK_NAME_SIZES)} ${isWinner ? 'text-(--accent)' : ''}`}>
        <span className="truncate">{player.name || '\u00A0'}</span>
      </div>
      <div className="mt-2 text-3xl text-(--on-fill)/70 tracking-widest">{player.record || '\u00A0'}</div>
      <div className="mt-5 flex justify-center gap-4">
        {player.inks.map(ink => <InkIcon key={ink} color={ink} size={72} />)}
      </div>
    </div>
  )
}
